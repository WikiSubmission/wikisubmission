import SwiftUI
import WSTokens

/// What was looked at, searched and asked lately, every kind together, on Search's home, under
/// the suras on the Quran's front and closing the book's section on Explore: its name the way to all of History, as a shelf's name leads to
/// the shelf, over the latest few, each once, as a row of low cards that swipes, each what it is
/// from its top, up to two lines, and its glyph at the foot's trailing end. A sura opens at the
/// verses read, a verse by its key, an appendix or a Library work where the reader left it, a
/// search runs again, and a chat with SubmissionAI is picked up where it was left. Nothing while
/// History is empty; paused, the chats alone, which the pause does not keep. Explore also sets the
/// way to History as a pill in the book's row (`BookRow`). A visit's or a search's card held offers to
/// forget it, as a swipe on History's row does; a chat is deleted from History, which asks first.
struct RecentShelf: View {
  /// How a card's screen is opened: at once, or by Search once its field has closed.
  var open: (@escaping () -> Void) -> Void = { $0() }
  /// Runs a search again.
  let search: (String) -> Void
  /// Opens History.
  let more: () -> Void
  @Environment(Router.self) private var router
  /// The works' titles, which history keeps by their address.
  @State private var works: [String: String] = [:]
  /// The rows as last drawn: they change to history's with an animation, rather than reorder in
  /// one jump as the reading just left is kept when the page comes back.
  @State private var rows: [Entry] = RecentShelf.latest(History.shared)
  /// The chat whose card asked to be deleted, while the question stands.
  @State private var deleting: Conversations.Row?
  private let history = History.shared
  private let catalog = Catalog.shared

  /// How many the row offers before History holds the rest.
  private static let shown = 8

  /// A thing looked at, a search, or a chat.
  enum Entry: Identifiable, Hashable {
    case visit(Visit)
    case search(SearchEntry)
    case chat(Conversations.Row)

    var id: UUID {
      switch self {
      case .visit(let visit): visit.id
      case .search(let search): search.id
      case .chat(let chat): chat.id
      }
    }

    var at: Date {
      switch self {
      case .visit(let visit): visit.lastAt
      case .search(let search): search.searchedAt
      case .chat(let chat): chat.updatedAt
      }
    }
  }

  /// The latest of every kind, each thing and each search once.
  private var entries: [Entry] { Self.latest(history) }

  static func latest(_ history: History) -> [Entry] {
    let chats = history.chats.prefix(shown).map(Entry.chat)
    guard !history.paused else { return Array(chats) }
    var seen = Set<String>()
    let visits = history.visits.filter { seen.insert("\($0.kind.rawValue) \($0.ref)").inserted }
      .prefix(shown).map(Entry.visit)
    let searches = history.searches.filter { seen.insert("search \($0.query.lowercased())").inserted }
      .prefix(shown).map(Entry.search)
    return Array((visits + searches + chats).sorted { $0.at > $1.at }.prefix(shown))
  }

  /// A chat's title as its card says it, or that it has none.
  static func title(of chat: Conversations.Row) -> String {
    let words = chat.title.trimmingCharacters(in: .whitespacesAndNewlines)
    return words.isEmpty ? String(localized: "Untitled chat") : words
  }

  var body: some View {
    let shown = rows
    // A stack even when empty, so the change below is heard when the first entry comes.
    VStack(alignment: .leading, spacing: 0) {
    if !shown.isEmpty {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        ShelfHeader(title: String(localized: "Recent")) { open(more) }
        // Every card at the tallest one's height, a verse's words running longer than a sura's name.
        Shelf(size: .covers, even: true) {
          ForEach(shown) { entry in
            Group {
              switch entry {
              case .visit(let visit):
                ShelfCard(glyph: visit.glyph, title: visit.title(catalog, works: works)) {
                  open { router.show(visit.route(catalog)) }
                }
                .contextMenu { Button("Forget", systemImage: "trash", role: .destructive) { history.forget(visit) } }
              case .search(let search):
                ShelfCard(glyph: "magnifyingglass", title: search.query) {
                  self.search(search.query)
                }
                .contextMenu { Button("Forget", systemImage: "trash", role: .destructive) { history.forget(search) } }
              case .chat(let chat):
                ShelfCard(glyph: "bubble.left", title: Self.title(of: chat)) {
                  open { router.show(.chat(conversation: chat.id)) }
                }
                // The chat itself goes, not a mention of it, so it asks first.
                .contextMenu { Button("Delete Chat", systemImage: "trash", role: .destructive) { deleting = chat } }
              }
            }
            .transition(.opacity)
          }
        }
      }
      // The works' titles, for the cards that name them.
      .task(id: shown.map(\.id)) {
        let found = await Self.titles(of: shown, known: works)
        works.merge(found) { _, new in new }
      }
    }
    }
    .confirmationDialog(
      "Delete this chat?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }),
      titleVisibility: .visible, presenting: deleting
    ) { chat in
      Button("Delete Chat", role: .destructive) {
        history.delete(chat)
        deleting = nil
      }
    } message: { _ in
      Text("Its questions and answers are deleted on every device.")
    }
    .onAppear { rows = entries }
    // Each time the row is shown, so a chat just had leads it.
    .task { await history.refreshChats() }
    .onChange(of: entries) { _, next in
      withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { rows = next }
    }
  }

  /// The titles of the works among the entries not named yet (`known`), which history keeps by
  /// address; none where every one is named.
  static func titles(of entries: [Entry], known: [String: String]) async -> [String: String] {
    let slugs = entries.compactMap { entry -> String? in
      if case .visit(let visit) = entry, visit.kind == .work, known[visit.ref] == nil { visit.ref } else { nil }
    }
    return slugs.isEmpty ? [:] : await LibraryAPI.titles(slugs)
  }
}

/// A low card in a row of things to go back to (`RecentShelf`, `BookmarksShelf`): what it is from
/// its top, up to two lines and always room for two so the cards stand alike, and its glyph at
/// the foot's trailing end; inset a step closer than a card's own, so the row stays low.
struct ShelfCard: View {
  let glyph: String
  let title: String
  let act: () -> Void

  var body: some View {
    Button(action: act) {
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        Text(title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          .lineLimit(2, reservesSpace: true)
          .frame(maxWidth: .infinity, alignment: .leading)
        Image(systemName: glyph).foregroundStyle(WSTokens.Color.ink3).accessibilityHidden(true)
          .frame(maxWidth: .infinity, alignment: .trailing)
      }
      .padding(WSTokens.Space.sm)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .glassSurface()
      .contentShape(Rectangle())
    }
    .cardLink()
    .shelfItem(.covers)
  }
}

/// The book's ways in on Explore, one row of small glass pills, as the site's home sets it: the
/// ways (`ways`: Bookmarks, Random), then History, the way to all of it, while there is any. What
/// was read, searched and asked lately stands at the end of the book's section (`RecentShelf`), not
/// after History here.
/// Where the row runs past the screen it scrolls from the page's margin and fades out at its
/// trailing edge, as a row of choices does, rather than cut there.
struct BookRow<Ways: View>: View {
  let ways: Ways
  /// Whether History follows the ways: the book's row, not Music's, whose history is not the
  /// reading the History page holds.
  let history: Bool

  /// The ways as its trailing closure.
  init(history: Bool = true, @ViewBuilder ways: () -> Ways) {
    self.history = history
    self.ways = ways()
  }
  @Environment(Router.self) private var router
  @Environment(\.pageMargin) private var margin
  private let read = History.shared

  // An instance constant: a generic view holds no static stored property.
  private let fade = WSTokens.Space.lg

  var body: some View {
    ViewThatFits(in: .horizontal) {
      pills
        .padding(.horizontal, margin)
        .frame(maxWidth: .infinity, alignment: .leading)
      ScrollView(.horizontal) {
        pills
          .padding(.leading, margin)
          // Past the fade, so the last pill comes clear of it at the row's end.
          .padding(.trailing, fade)
          // Room for the glass's lift, which the scroll would otherwise cut at its edges.
          .padding(.vertical, WSTokens.Space.xs)
      }
      .scrollIndicators(.hidden)
      .bareScrollEdges()
      .mask {
        HStack(spacing: 0) {
          Rectangle()
          LinearGradient(colors: [.black, .clear], startPoint: .leading, endPoint: .trailing)
            .frame(width: fade)
        }
      }
      .padding(.vertical, -WSTokens.Space.xs)
    }
  }

  private var pills: some View {
    HStack(spacing: WSTokens.Space.sm) {
      ways
      if history, !RecentShelf.latest(read).isEmpty {
        Button("History", systemImage: "clock.arrow.circlepath") { router.show(.history()) }
          .glassAction(size: .small)
      }
    }
    .fixedSize(horizontal: true, vertical: false)
  }
}
