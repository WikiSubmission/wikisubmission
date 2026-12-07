import SwiftUI
import WSTokens

/// The person's own permissions, as the site's Profile holds them, a page away from Settings and
/// where a notification about one opens (`Route.access`), grouped by what each lets them do, under
/// the words the site's pills use: Manages, the communities they keep, each opening its page; Edits,
/// what else they may change ("Communities", "Music"); Requested, each open request with its note,
/// Withdraw on a swipe or a long press. Stop editing is on a grant's swipe or long press. What stands
/// now and nothing of how it came to: the record of each step is the site's to show. Settings' row
/// says how many (`Contribute.summary`); the role is on the account. Read as it appears, and again
/// after each change.
struct EditAccessView: View {
  /// What a community's row does first: Settings, a sheet, lowers onto the room the community
  /// opens in, as its Chats row does. Nil where the screen already stands on a room's stack.
  var leaving: (() -> Void)?
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  @State private var access: Loadable<Access> = .idle
  @State private var stopping: Contribute.Grant?
  @State private var busy = false
  @State private var refused: (title: String, message: String)?

  struct Access {
    var grants: [Contribute.Grant]
    var open: [Contribute.Request]
  }

  var body: some View {
    LoadState(state: access, retry: load) { access in
      List {
        // Every row on the panel's tone, alike at every height of the sheet (`panelRows`).
        Group {
          if access.grants.isEmpty, access.open.isEmpty {
            // A developer and above hold no permission of their own: the role edits everything.
            if let held = session.profile?.role, held >= .developer {
              EmptyState("Edits everything.").emptyRow()
            } else {
              EmptyState("No permissions yet.").emptyRow()
            }
          } else {
            let managed = access.grants.filter { $0.community != nil }
            let edited = access.grants.filter { $0.community == nil }
            if !managed.isEmpty {
              Section("Manages") { ForEach(managed) { grant in stoppable(grant) } }
            }
            if !edited.isEmpty {
              Section("Edits") { ForEach(edited) { grant in stoppable(grant) } }
            }
            if !access.open.isEmpty {
              Section("Requested") {
                ForEach(access.open) { request in
                  VStack(alignment: .leading, spacing: 2) {
                    Text(request.title).foregroundStyle(WSTokens.Color.ink1)
                    if !request.note.isEmpty {
                      Text(request.note).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
                    }
                  }
                  .accessibilityElement(children: .combine)
                  .swipeActions {
                    Button("Withdraw") { withdraw(request) }.tint(WSTokens.Color.danger)
                  }
                  .contextMenu {
                    Button("Withdraw", systemImage: "arrow.uturn.backward", role: .destructive) { withdraw(request) }
                  }
                }
              }
            }
          }
        }
        .panelRows()
      }
      .listStyle(.insetGrouped)
      .disabled(busy)
    }
    .groupedBackground()
    .navigationTitle("Permissions")
    .navigationBarTitleDisplayMode(.inline)
    .task { await load() }
    .refreshable { await load() }
    .confirmationDialog(
      stopping.map { String(localized: "Stop editing \($0.title)?") } ?? "",
      isPresented: Binding(get: { stopping != nil }, set: { if !$0 { stopping = nil } }),
      titleVisibility: .visible,
      presenting: stopping
    ) { grant in
      Button("Stop editing", role: .destructive) { leave(grant) }
      Button("Cancel", role: .cancel) {}
    } message: { _ in
      Text("To edit it again, ask.")
    }
    .alert(refused?.title ?? "", isPresented: Binding(get: { refused != nil }, set: { if !$0 { refused = nil } })) {
      Button("OK", role: .cancel) {}
    } message: {
      Text(refused?.message ?? "")
    }
  }

  /// A grant's row, with Stop editing on a swipe or a long press.
  private func stoppable(_ grant: Contribute.Grant) -> some View {
    grantRow(grant)
      .swipeActions {
        Button("Stop editing") { stopping = grant }.tint(WSTokens.Color.danger)
      }
      .contextMenu {
        Button("Stop editing", systemImage: "xmark.circle", role: .destructive) { stopping = grant }
      }
  }

  /// A grant: a community's opens its page, as a row that opens somewhere does; any other is its
  /// title alone.
  @ViewBuilder
  private func grantRow(_ grant: Contribute.Grant) -> some View {
    if let community = grant.community {
      SettingRow(title: "\(grant.title)", value: "") {
        leaving?()
        router.show(.community(community))
      }
    } else {
      Text(grant.title).foregroundStyle(WSTokens.Color.ink1)
    }
  }

  private func load() async {
    if access.value == nil { access = .loading }
    do {
      async let grants = Contribute.access()
      async let requests = Contribute.requests()
      access = .loaded(Access(
        grants: try await grants,
        open: try await requests.filter(\.isOpen)
      ))
    } catch {
      if access.value == nil { access = .failed(error.loadMessage) }
    }
  }

  private func withdraw(_ request: Contribute.Request) {
    run(String(localized: "Not withdrawn")) { try await Contribute.withdraw(request.id) }
  }

  private func leave(_ grant: Contribute.Grant) {
    run(String(localized: "Not stopped")) { try await Contribute.leave(concern: grant.concern, scope: grant.scope) }
  }

  /// A change, then the screen read again whether or not it was taken.
  private func run(_ title: String, _ change: @escaping () async throws -> Void) {
    busy = true
    Task {
      do { try await change() } catch { refused = (title, error.localizedDescription) }
      await load()
      busy = false
    }
  }
}
