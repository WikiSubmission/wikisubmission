import SwiftUI
import WSTokens

/// A signed-in person's conversations, the latest first, gathered under when they were last added
/// to (Today, Yesterday, Previous 7 days, Previous 30 days, Older), each a row: its title and how
/// long ago, each period folding under its header's accent chevron. A tap carries it on, as its
/// own screen; a swipe removes it; held, Rename asks for a new title in an alert, and Share opens
/// the chat's share sheet (`ShareChatSheet`), as the site's History does; the bar's More removes a stretch of them (the last day, week or month) or all, asking first. A guest is told
/// where conversations are kept and offered Sign in, which raises Settings.
struct HistoryView: View {
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  @Environment(Player.self) private var player
  @State private var rows: Loadable<[Conversations.Row]> = .idle
  @State private var showsSettings = false
  /// Whether the dialog of what to delete is up.
  @State private var asking = false
  @State private var removing = false
  /// The periods folded away by their headers' chevrons, as History folds its own.
  @State private var folded: Set<Period> = []
  /// The conversation whose share sheet is up.
  @State private var sharing: Conversations.Row?
  /// The conversation being renamed, and the title as typed so far.
  @State private var renaming: Conversations.Row?
  @State private var newTitle = ""
  @State private var renameFailed = false
  /// Whether the last run read was a short one, so the account keeps no more than the list holds.
  @State private var listDone = true
  @State private var fetching = false
  /// Whether a removal did not reach the account, which an alert says.
  @State private var removeFailed = false

  /// A stretch of the history to remove, back from now.
  enum Stretch: String, CaseIterable, Identifiable {
    case day, week, month, all
    var id: Self { self }

    var label: LocalizedStringKey {
      switch self {
      case .day: "Delete the last day"
      case .week: "Delete the last week"
      case .month: "Delete the last month"
      case .all: "Delete all chats"
      }
    }

    var since: Date? {
      switch self {
      case .day: Calendar.current.date(byAdding: .day, value: -1, to: .now)
      case .week: Calendar.current.date(byAdding: .day, value: -7, to: .now)
      case .month: Calendar.current.date(byAdding: .month, value: -1, to: .now)
      case .all: nil
      }
    }
  }

  /// When a conversation was last added to, as the list gathers them.
  enum Period: Int, CaseIterable {
    case today, yesterday, week, month, older

    var title: LocalizedStringKey {
      switch self {
      case .today: "Today"
      case .yesterday: "Yesterday"
      case .week: "Previous 7 days"
      case .month: "Previous 30 days"
      case .older: "Older"
      }
    }

    static func of(_ date: Date, now: Date = .now) -> Period {
      let calendar = Calendar.current
      if calendar.isDateInToday(date) { return .today }
      if calendar.isDateInYesterday(date) { return .yesterday }
      let days = calendar.dateComponents([.day], from: calendar.startOfDay(for: date), to: calendar.startOfDay(for: now)).day ?? 0
      if days <= 7 { return .week }
      if days <= 30 { return .month }
      return .older
    }
  }

  var body: some View {
    Group {
      if session.user == nil {
        EmptyState("Chats are kept with your account.") {
          Button("Sign in") { showsSettings = true }.glassAction(size: .small)
        }
        .pageMargins().padding(.top, WSTokens.Space.md)
        .frame(maxHeight: .infinity, alignment: .top)
        .sheet(isPresented: $showsSettings) {
          NavigationStack { SettingsView() }.environment(session).environment(player).environment(router)
        }
      } else {
        LoadState(state: rows, retry: load) { all in
          if all.isEmpty {
            EmptyState("No chats yet.").pageMargins().padding(.top, WSTokens.Space.md)
              .frame(maxHeight: .infinity, alignment: .top)
          } else {
            List {
              // Every row on the panel's tone, alike at every height of the sheet (`panelRows`).
              Group {
                ForEach(Period.allCases, id: \.self) { period in
                  let rows = all.filter { Period.of($0.updatedAt) == period }
                  if !rows.isEmpty {
                    Section {
                      if !folded.contains(period) {
                        ForEach(rows) { row in
                          conversation(row)
                            .contextMenu { shareActions(row) }
                            .arrives()
                        }
                        .onDelete { offsets in remove(offsets.map { rows[$0] }) }
                      }
                    } header: {
                      periodHeader(period)
                    }
                  }
                }
                if !listDone {
                  // Reached as the list nears its end: the next run of chats comes in.
                  ProgressView()
                    .frame(maxWidth: .infinity)
                    .task(id: all.count) { await loadMore() }
                }
              }
              .panelRows()
            }
            .listStyle(.insetGrouped)
            .groupedBackground()
          }
        }
        .task { await load() }
        .toolbar {
          ToolbarItem(placement: .topBarTrailing) {
            // More is a menu, as the chat's own More is, with Delete Chats an option in it rather
            // than the press itself; the dialog it raises asks how far back and confirms.
            Menu {
              Button("Delete Chats\u{2026}", systemImage: "trash", role: .destructive) { asking = true }
            } label: {
              Label("More", systemImage: "ellipsis")
            }
            .disabled(removing || (rows.value ?? []).isEmpty)
          }
        }
        // Its choices are the confirmation, each one deleting what it names.
        .confirmationDialog("Delete chats", isPresented: $asking, titleVisibility: .visible) {
          ForEach(Stretch.allCases) { stretch in
            Button(stretch.label, role: .destructive) { Task { await clear(stretch) } }
          }
        } message: {
          Text("This cannot be undone.")
        }
      }
    }
    .pageBackground()
    .sheet(item: $sharing) { row in
      NavigationStack {
        ShareChatSheet(
          sharing: .init(
            current: { row.shareId.map(Conversations.link) },
            make: { try await Conversations.share(row.id) },
            stop: { try await Conversations.unshare(row.id) },
            note: "Anyone with the link can read this chat as it is now. Answers drawn from material only the team can read are left out."
          ),
          changed: { url in mark(row.id, shared: url.flatMap { UUID(uuidString: $0.lastPathComponent) }) }
        )
      }
      .presentationDetents([.medium])
    }
    .alert("Rename chat", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } }), presenting: renaming) { row in
      TextField("Title", text: $newTitle)
      Button("Save") { rename(row) }
      Button("Cancel", role: .cancel) {}
    }
    .alert("The title was not saved. Try again.", isPresented: $renameFailed) {}
    .alert("Not every chat was deleted. Try again.", isPresented: $removeFailed) {}
    .navigationTitle("Chats")
    .navigationBarTitleDisplayMode(.inline)
  }

  /// A period's name with the accent chevron at its end, the header's own size, that folds its
  /// rows away and opens them again, as History's headers do.
  private func periodHeader(_ period: Period) -> some View {
    let open = !folded.contains(period)
    return Button {
      withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) {
        if open { folded.insert(period) } else { folded.remove(period) }
      }
    } label: {
      HStack {
        Text(period.title)
        Spacer(minLength: WSTokens.Space.sm)
        Image(systemName: "chevron.down")
          .foregroundStyle(WSTokens.Color.accent)
          .rotationEffect(.degrees(open ? 0 : -90))
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityValue(open ? String(localized: "Expanded") : String(localized: "Collapsed"))
    .accessibilityHint(open ? String(localized: "Folds this period away") : String(localized: "Shows this period"))
  }

  /// A conversation's row: its title and how long ago it was last added to, opening it.
  private func conversation(_ row: Conversations.Row) -> some View {
    Button { router.show(.chat(conversation: row.id)) } label: {
      HStack(spacing: WSTokens.Space.md) {
        VStack(alignment: .leading, spacing: 2) {
          Text(row.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1).lineLimit(2)
          Text(row.updatedAt.formatted(.relative(presentation: .named)))
            .role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
        }
        Spacer(minLength: 0)
        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(WSTokens.Color.ink3)
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
  }

  /// Rename, which asks for the new title with the old one in the field, as the site's pencil
  /// does; and Share, which opens the chat's share sheet: the link made there, copied, opened or
  /// taken back.
  @ViewBuilder private func shareActions(_ row: Conversations.Row) -> some View {
    Button("Rename", systemImage: "pencil") {
      newTitle = row.title
      renaming = row
    }
    Button("Share", systemImage: "square.and.arrow.up") { sharing = row }
  }

  /// Keeps the title as typed, tidied as the service keeps it, in the list at once; where the
  /// service refuses, the old title comes back and the alert says so. An empty or unchanged title
  /// changes nothing.
  private func rename(_ row: Conversations.Row) {
    let title = String(Conversations.tidy(newTitle).prefix(Conversations.titleLimit))
    guard !title.isEmpty, title != row.title else { return }
    retitle(row.id, title)
    Task {
      do {
        try await Conversations.rename(row.id, to: title)
      } catch {
        retitle(row.id, row.title)
        renameFailed = true
      }
    }
  }

  private func retitle(_ id: UUID, _ title: String) {
    guard var all = rows.value, let i = all.firstIndex(where: { $0.id == id }) else { return }
    all[i].title = title
    rows = .loaded(all)
  }

  private func mark(_ id: UUID, shared: UUID?) {
    guard var all = rows.value, let i = all.firstIndex(where: { $0.id == id }) else { return }
    all[i].shareId = shared
    rows = .loaded(all)
  }

  /// Removes the stretch: every conversation for all, else each last added to within it, read
  /// from the account so those past the list's page go too. Where the account was not reached
  /// for any of it, the list is read again and the alert says so.
  private func clear(_ stretch: Stretch) async {
    removing = true
    defer { removing = false }
    var failed = false
    do {
      if let since = stretch.since {
        for id in try await Conversations.ids(since: since) {
          do { try await Conversations.remove(id) } catch { failed = true }
        }
      } else {
        try await Conversations.removeAll()
      }
    } catch {
      failed = true
    }
    await load()
    if failed { removeFailed = true }
  }

  /// Reads the list again from its head, as far down as it was held, so coming back from a chat
  /// far down the list does not cut it short.
  private func load() async {
    if rows.value == nil { rows = .loading }
    let wanted = max(Conversations.page, rows.value?.count ?? 0)
    do {
      let read = try await Conversations.list(count: wanted)
      rows = .loaded(read)
      listDone = read.count < wanted
    } catch {
      rows = .failed(String(localized: "Your chats could not be loaded just now."))
    }
  }

  /// The next run of chats, after those held; the last run is a short one.
  private func loadMore() async {
    guard !listDone, !fetching, let held = rows.value else { return }
    fetching = true
    defer { fetching = false }
    guard let next = try? await Conversations.list(from: held.count) else { return }
    // The list may have changed while this was read (a chat removed), so it is added to as it
    // stands now, and a chat it already holds is not listed twice.
    guard let now = rows.value else { return }
    rows = .loaded(now + next.filter { row in !now.contains { $0.id == row.id } })
    if next.count < Conversations.page { listDone = true }
  }

  private func remove(_ gone: [Conversations.Row]) {
    guard var all = rows.value else { return }
    all.removeAll { row in gone.contains { $0.id == row.id } }
    rows = .loaded(all)
    Task {
      var failed = false
      for row in gone {
        do { try await Conversations.remove(row.id) } catch { failed = true }
      }
      // What the account still keeps comes back to the list, and the alert says so.
      if failed {
        await load()
        removeFailed = true
      }
    }
  }
}
