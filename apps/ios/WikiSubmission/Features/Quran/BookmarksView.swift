import Supabase
import SwiftUI
import WSTokens

/// The bookmarks, the same list the site's /quran/bookmarks shows: the newest first, in sections
/// by when each was kept (Today, Yesterday, This Week, Last Week, then the month), whatever each
/// keeps, each a row to what it keeps: a verse with its own words beneath, a sura, an appendix or
/// a work of the Library by its title, its note set off by a rule and its tags as chips. A swipe
/// from the trailing edge removes one, here and on the account; from the leading edge, or the
/// context menu, writes its note and tags (`BookmarkEditor`). The toolbar's menu selects some or
/// all of them to remove at once. A guest is told where they are kept and offered Sign in, as the
/// site does.
///
/// The search field finds a bookmark by its title, a verse's words, its note or its tags, every
/// word typed somewhere among them. The toolbar's filter narrows the list to one kind, All to
/// begin with, and once any bookmark is filed under a tag, to one tag as well.
///
/// As a sheet (`bookmarksSheet`, on a bookmark just added) it closes on its own button, and a row
/// opened takes down `leave`, the sheet it was raised over, or else itself.
struct BookmarksView: View {
  var sheet = false
  var leave: (() -> Void)?
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss
  @State private var texts: [String: String] = [:]
  @State private var works: [String: String] = [:]
  /// The kind the list is narrowed to; nil is All.
  @State private var kind: LocalStore.Bookmark.Kind?
  @State private var editMode: EditMode = .inactive
  @State private var selected: Set<LocalStore.Bookmark> = []
  @State private var confirming = false
  /// The tag the list is narrowed to; nil is All.
  @State private var tag: String?
  /// The bookmark whose note and tags are being changed.
  @State private var editing: LocalStore.Bookmark?
  /// Settings pushed from the guest's footer, to sign in there.
  @State private var signingIn = false
  /// What the search field holds.
  @State private var query = ""
  private let store = LocalStore.shared
  private let catalog = Catalog.shared
  private let settings = ReaderSettings.shared

  /// The kinds the filter offers beside All, in the site's order (`BOOKMARK_KIND_NAMES`).
  private static let kinds: [(kind: LocalStore.Bookmark.Kind, title: LocalizedStringKey)] = [
    (.verse, "Verses"), (.chapter, "Suras"), (.appendix, "Appendices"), (.work, "Library"),
  ]

  private var all: [LocalStore.Bookmark] { store.contents.bookmarks }
  private var tags: [(tag: String, count: Int)] { LocalStore.tags(of: all) }
  /// The tag chosen while a bookmark still holds it, else All.
  private var chosen: String? { tag.flatMap { t in tags.contains { $0.tag == t } ? t : nil } }
  /// Every bookmark, or those filed under the tag chosen.
  private var tagged: [LocalStore.Bookmark] { chosen.map { t in all.filter { $0.tags.contains(t) } } ?? all }
  /// The kind chosen while the tag leaves some of it, else All.
  private var only: LocalStore.Bookmark.Kind? { kind.flatMap { k in tagged.contains { $0.kind == k } ? k : nil } }
  /// What the list shows, the newest first: the kind and tag chosen, then what the search finds.
  private var shown: [LocalStore.Bookmark] {
    let words = query.split(whereSeparator: \.isWhitespace).map { String($0).trimmingCharacters(in: CharacterSet(charactersIn: "#")) }
      .filter { !$0.isEmpty }
    return (only.map { k in tagged.filter { $0.kind == k } } ?? tagged)
      .filter { bookmark in words.allSatisfy { found($0, in: bookmark) } }
      .sorted { $0.createdAt > $1.createdAt }
  }

  /// Whether a word typed is somewhere in what a row shows: its title, a verse's words, its note
  /// or one of its tags, as the system's own searches match, ignoring case and marks.
  private func found(_ word: String, in bookmark: LocalStore.Bookmark) -> Bool {
    let fields = [title(bookmark), texts[bookmark.ref] ?? "", bookmark.note ?? ""] + bookmark.tags
    return fields.contains { $0.localizedStandardContains(word) }
  }

  /// When a bookmark was kept, as the sections tell it: near days by name, the weeks around this
  /// one, then the month, with the year once it is not this year's.
  private enum Period: Hashable {
    case today, yesterday, thisWeek, lastWeek, thisMonth
    case month(Date)

    init(_ date: Date, now: Date, calendar: Calendar) {
      let lastWeek = calendar.date(byAdding: .weekOfYear, value: -1, to: now) ?? now
      if calendar.isDateInToday(date) {
        self = .today
      } else if calendar.isDateInYesterday(date) {
        self = .yesterday
      } else if calendar.isDate(date, equalTo: now, toGranularity: .weekOfYear) {
        self = .thisWeek
      } else if calendar.isDate(date, equalTo: lastWeek, toGranularity: .weekOfYear) {
        self = .lastWeek
      } else if calendar.isDate(date, equalTo: now, toGranularity: .month) {
        self = .thisMonth
      } else {
        self = .month(calendar.dateInterval(of: .month, for: date)?.start ?? date)
      }
    }

    func title(now: Date, calendar: Calendar) -> String {
      switch self {
      case .today: String(localized: "Today")
      case .yesterday: String(localized: "Yesterday")
      case .thisWeek: String(localized: "This Week")
      case .lastWeek: String(localized: "Last Week")
      case .thisMonth: String(localized: "Earlier This Month")
      case .month(let start):
        calendar.isDate(start, equalTo: now, toGranularity: .year)
          ? start.formatted(.dateTime.month(.wide))
          : start.formatted(.dateTime.month(.wide).year())
      }
    }

    /// A row's own time beside its title, only what its section leaves unsaid: the hour on a
    /// named day, the weekday within the weeks, else the day of the month.
    func stamp(_ date: Date) -> String {
      switch self {
      case .today, .yesterday: Clock.time(date)
      case .thisWeek, .lastWeek: date.formatted(.dateTime.weekday(.wide))
      case .thisMonth, .month: date.formatted(.dateTime.month(.abbreviated).day())
      }
    }
  }

  /// The rows shown, in their sections. The list is newest first, so each period's rows stand
  /// together and the sections fall in order.
  private var periods: [(period: Period, title: String, rows: [LocalStore.Bookmark])] {
    let now = Date.now
    let calendar = Calendar.current
    var out: [(period: Period, title: String, rows: [LocalStore.Bookmark])] = []
    for bookmark in shown {
      let period = Period(bookmark.createdAt, now: now, calendar: calendar)
      if out.last?.period == period {
        out[out.count - 1].rows.append(bookmark)
      } else {
        out.append((period, period.title(now: now, calendar: calendar), [bookmark]))
      }
    }
    return out
  }
  private var selecting: Bool { editMode.isEditing }

  var body: some View {
    List(selection: $selected) {
      ForEach(periods, id: \.period) { section in
        Section {
          ForEach(section.rows, id: \.self) { bookmark in
            row(bookmark, stamp: section.period.stamp(bookmark.createdAt))
          }
          .onDelete { offsets in
            remove(offsets.map { section.rows[$0] })
          }
          // On the page's own tone, alike at every height of the sheet, where the system's rows
          // turned the raised sheet's gray once it was pulled up.
          .listRowBackground(WSTokens.Color.page)
        } header: {
          // As History names its periods: the label, the first ink, as written.
          Text(section.title)
            .role(WSTokens.Role.label)
            .foregroundStyle(WSTokens.Color.ink1)
            .textCase(nil)
        }
      }
      // Shown with rows alone: under a search that finds nothing, the empty state takes the screen.
      if session.user == nil, !shown.isEmpty {
        Section {
          VStack(alignment: .center, spacing: WSTokens.Space.sm) {
            Text("Kept on this phone. Sign in to keep them with your account.")
              .role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3).multilineTextAlignment(.center)
            // A button, not a link: in a list a link is drawn as a row with a chevron, never as the
            // glass button the other footers have.
            Button("Sign in") { signingIn = true }.tintedAction(size: .small)
          }
          .frame(maxWidth: .infinity)
          .listRowBackground(Color.clear)
          .listRowSeparator(.hidden)
        }
      }
    }
    // Plain on the page, as History is: each period's name pins under the field while its rows
    // pass beneath, as Safari's history and Music's library hold theirs. Grouped, the rows stood
    // in rounded panels that scrolled up under the field and showed through it as a dark slab.
    .listStyle(.plain)
    .pageBackground()
    .appSearchable(
      text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Verses, notes and tags"
    )
    .overlay {
      if !query.isEmpty, shown.isEmpty, !all.isEmpty { ContentUnavailableView.search(text: query) }
    }
    .environment(\.editMode, $editMode)
    .navigationDestination(isPresented: $signingIn) { SettingsView() }
    .toolbar { toolbar }
    .sheet(item: $editing) { bookmark in
      NavigationStack {
        BookmarkEditor(bookmark: bookmark, known: tags.map { $0.tag }, signedIn: session.user != nil)
      }
    }
    .confirmationDialog(
      selected.count == 1 ? "Delete this bookmark?" : "Delete \(selected.count) bookmarks?",
      isPresented: $confirming, titleVisibility: .visible
    ) {
      Button("Delete", role: .destructive) {
        remove(Array(selected))
        selected = []
        editMode = .inactive
      }
    }
    // Nothing left to select ends selecting.
    .onChange(of: all.isEmpty) { _, empty in if empty { editMode = .inactive } }
    .overlay(alignment: .top) {
      if store.contents.bookmarks.isEmpty {
        EmptyState("The bookmark on a verse, a sura, an appendix or a work keeps it here.")
          .pageMargins().padding(.top, WSTokens.Space.md)
      }
    }
    .navigationTitle("Bookmarks")
    .navigationBarTitleDisplayMode(.inline)
    // The words come again when the list or the primary language changes.
    .task(id: "\(store.contents.bookmarks.count) \(settings.primary.rawValue)") {
      texts = [:]
      await catalog.load()
      await catalog.loadDocuments()
      await loadTexts()
      await loadWorks()
    }
  }

  @ToolbarContentBuilder
  private var toolbar: some ToolbarContent {
    if sheet {
      ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
    }
    if !all.isEmpty, !selecting {
      ToolbarItem(placement: .topBarTrailing) {
        Menu {
          Picker("Show", selection: $kind) {
            Text("All").tag(LocalStore.Bookmark.Kind?.none)
            ForEach(Self.kinds.filter { k in tagged.contains { $0.kind == k.kind } }, id: \.kind) { k in
              Text(k.title).tag(Optional(k.kind))
            }
          }
          if !tags.isEmpty {
            Picker("Tag", selection: $tag) {
              Text("All Tags").tag(String?.none)
              ForEach(tags.map { $0.tag }, id: \.self) { t in
                Text(t).tag(Optional(t))
              }
            }
          }
        } label: {
          Label(
            "Filter",
            systemImage: only == nil && chosen == nil
              ? "line.3.horizontal.decrease.circle" : "line.3.horizontal.decrease.circle.fill"
          )
        }
      }
    }
    ToolbarItem(placement: .topBarTrailing) {
      if selecting {
        Button("Done") {
          selected = []
          editMode = .inactive
        }
      } else {
        Menu {
          Button("Select", systemImage: "checkmark.circle") { editMode = .active }
          Button("Select All", systemImage: "checkmark.circle.fill") {
            selected = Set(shown)
            editMode = .active
          }
        } label: {
          Label("More", systemImage: "ellipsis.circle")
        }
        .disabled(all.isEmpty)
      }
    }
    if selecting {
      ToolbarItemGroup(placement: .bottomBar) {
        let whole = !shown.isEmpty && selected.count == shown.count
        Button(whole ? "Deselect All" : "Select All") { selected = whole ? [] : Set(shown) }
        Spacer()
        Button(selected.isEmpty ? "Delete" : "Delete (\(selected.count))", role: .destructive) { confirming = true }
          .disabled(selected.isEmpty)
      }
    }
  }

  private func remove(_ bookmarks: [LocalStore.Bookmark]) {
    for bookmark in bookmarks {
      Bookmarks.remove(bookmark.kind, bookmark.ref, signedIn: session.user != nil)
    }
  }

  /// A row: a button to what it keeps, or while selecting, the row the selection marks. Its note
  /// and tags are a leading swipe away, the way Mail flags from that edge, and in its context menu.
  @ViewBuilder
  private func row(_ bookmark: LocalStore.Bookmark, stamp: String) -> some View {
    let annotated = !(bookmark.note ?? "").isEmpty || !bookmark.tags.isEmpty
    if selecting {
      label(bookmark, stamp: stamp)
    } else {
      Button { open(bookmark) } label: { label(bookmark, stamp: stamp) }
        .buttonStyle(.plain)
        .swipeActions(edge: .leading) {
          Button(annotated ? "Edit Note" : "Add Note", systemImage: "square.and.pencil") { editing = bookmark }
            .tint(WSTokens.Color.accent)
        }
        .contextMenu {
          Button(annotated ? "Edit Note and Tags" : "Add Note or Tags", systemImage: "square.and.pencil") {
            editing = bookmark
          }
          Button("Delete", systemImage: "trash", role: .destructive) { remove([bookmark]) }
        }
    }
  }

  private func label(_ bookmark: LocalStore.Bookmark, stamp: String) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
        Text(title(bookmark)).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        Spacer(minLength: 0)
        Text(stamp).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink2)
      }
      // A verse whole, as it reads in the sura.
      if bookmark.kind == .verse, let text = texts[bookmark.ref] {
        Text(text).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
          .fixedSize(horizontal: false, vertical: true)
      }
      if let note = bookmark.note, !note.isEmpty {
        // The reader's own words, set off by a rule as a quotation is, in the first ink: they are
        // what the reader came back for, more than the verse they already know.
        HStack(alignment: .top, spacing: WSTokens.Space.sm) {
          Capsule().fill(WSTokens.Color.ink3).frame(width: 3)
          Text(note).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink1)
            .lineLimit(6)
            .fixedSize(horizontal: false, vertical: true)
        }
        .fixedSize(horizontal: false, vertical: true)
        .padding(.top, 2)
      }
      if !bookmark.tags.isEmpty {
        FlowLayout(spacing: WSTokens.Space.xs, lineSpacing: WSTokens.Space.xs) {
          ForEach(bookmark.tags, id: \.self) { tag in
            Text(tag)
              .role(WSTokens.Role.caption, weight: .medium)
              .foregroundStyle(chosen == tag ? WSTokens.Color.accentInk : WSTokens.Color.ink1)
              .padding(.horizontal, WSTokens.Space.sm)
              .padding(.vertical, 3)
              .background(chosen == tag ? WSTokens.Color.accent : WSTokens.Color.inset, in: Capsule())
          }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("Tags: \(bookmark.tags.joined(separator: ", "))"))
        .padding(.top, 2)
      }
    }
    .padding(.vertical, 2)
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(Rectangle())
  }

  private func open(_ bookmark: LocalStore.Bookmark) {
    if sheet { (leave ?? { dismiss() })() }
    if let route = bookmark.route { router.show(route) }
  }

  /// The words of every verse kept, in the primary language, without their marks.
  private func loadTexts() async {
    let keys = store.contents.bookmarks.filter { $0.kind == .verse && texts[$0.ref] == nil }.map(\.ref)
    guard !keys.isEmpty else { return }
    texts.merge(await QuranAPI.texts(keys, in: settings.primary)) { _, new in new }
  }

  /// The titles of the works kept, as the Library lists them.
  private func loadWorks() async {
    let slugs = store.contents.bookmarks.filter { $0.kind == .work && works[$0.ref] == nil }.map(\.ref)
    guard !slugs.isEmpty else { return }
    works.merge(await LibraryAPI.titles(slugs)) { _, new in new }
  }

  private func title(_ bookmark: LocalStore.Bookmark) -> String { bookmark.title(catalog, works: works) }
}

extension LocalStore.Bookmark {
  /// As the site names a bookmark: "2:255", "Sura 36" and its name, "Appendix 19" and its title,
  /// or a work's title (from `works`, by its slug), so one says its kind in a list of every kind.
  @MainActor func title(_ catalog: Catalog, works: [String: String]) -> String {
    switch kind {
    case .verse:
      return ref
    case .chapter:
      let name = chapter.flatMap { catalog.chapter($0)?.title }
      return name.map { "Sura \(ref), \($0)" } ?? "Sura \(ref)"
    case .appendix:
      let named = catalog.appendices.first { "\($0.appendixNumber ?? 0)" == ref }?.title
      return named.map { "Appendix \(ref), \($0)" } ?? "Appendix \(ref)"
    case .work:
      return works[ref] ?? ref
    }
  }

  /// Where it opens: a verse in its sura, a sura, an appendix, a work.
  var route: Route? {
    switch kind {
    case .verse: VerseKey(ref).map { .sura($0.chapter, verse: $0.verse) }
    case .chapter: Int(ref).map { .sura($0) }
    case .appendix: Int(ref).map { .appendix($0) }
    case .work: .work(ref)
    }
  }

  /// Its glyph, History's for the same kind.
  var glyph: String {
    switch kind {
    case .chapter: "book"
    case .verse: "text.quote"
    case .appendix: "doc.text"
    case .work: "books.vertical"
    }
  }
}

/// The latest bookmarks on Search's home, after Recent and set as it is (`RecentShelf`): the name,
/// with its chevron the way to every bookmark (`BookmarksView`), over the newest few as a row of
/// low cards, each what it is and its kind's glyph, opening where it was kept. Nothing while there
/// are none.
struct BookmarksShelf: View {
  /// How a card's screen is opened: at once, or by Search once its field has closed.
  var open: (@escaping () -> Void) -> Void = { $0() }
  @Environment(Router.self) private var router
  /// The works' titles, which a bookmark keeps by slug.
  @State private var works: [String: String] = [:]
  private let store = LocalStore.shared
  private let catalog = Catalog.shared

  /// How many the row offers before the list holds the rest.
  private static let shown = 8

  /// The newest few.
  @MainActor static func latest(_ store: LocalStore) -> [LocalStore.Bookmark] {
    Array(store.contents.bookmarks.sorted { $0.createdAt > $1.createdAt }.prefix(shown))
  }

  var body: some View {
    let shown = Self.latest(store)
    if !shown.isEmpty {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        ShelfHeader(title: String(localized: "Bookmarks")) { open { router.show(.bookmarks) } }
        // Every card at the tallest one's height, as Recent's are.
        Shelf(size: .covers, even: true) {
          ForEach(shown, id: \.self) { bookmark in
            ShelfCard(glyph: bookmark.glyph, title: bookmark.title(catalog, works: works)) {
              if let route = bookmark.route { open { router.show(route) } }
            }
          }
        }
      }
      // The works' titles, for the cards that name them.
      .task(id: shown.map(\.ref)) {
        let slugs = shown.filter { $0.kind == .work && works[$0.ref] == nil }.map(\.ref)
        guard !slugs.isEmpty else { return }
        works.merge(await LibraryAPI.titles(slugs)) { _, new in new }
      }
    }
  }
}

extension View {
  /// The bookmarks in a sheet, raised when one is added so the reader sees where it went. `leave`
  /// is the sheet this one stands over, closed with it when a row is opened.
  func bookmarksSheet(isPresented: Binding<Bool>, leave: (() -> Void)? = nil) -> some View {
    modifier(BookmarksSheet(isPresented: isPresented, leave: leave))
  }
}

private struct BookmarksSheet: ViewModifier {
  @Binding var isPresented: Bool
  let leave: (() -> Void)?
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  @Environment(Player.self) private var player

  func body(content: Content) -> some View {
    content.sheet(isPresented: $isPresented) {
      NavigationStack { BookmarksView(sheet: true, leave: leave) }
        .environment(player).environment(router).environment(session)
        .presentationDetents([.medium, .large])
    }
  }
}
