import SwiftUI
import WSTokens

/// The tones subjects' tiles take in turn by place, as the site's (`SUBJECT_TONES`), so a row or a
/// grid never sets one color twice running; until the subjects have backdrops of their own. Every
/// topic, theme and figure takes the same turn: the app makes no distinction among them.
enum SubjectTones {
  private static let tones: [Color] = [
    WSTokens.Color.tileTeal, WSTokens.Color.tileRose, WSTokens.Color.tileIndigo,
    WSTokens.Color.tileAmber, WSTokens.Color.tilePlum, WSTokens.Color.tileSage,
  ]

  /// The tone of the tile at `index` in its row or grid.
  static func tone(_ index: Int) -> Color { tones[index % tones.count] }
}

/// The subjects Explore's front shows, from one read of the directory: under the book's Explore chip
/// a draw at random, kept for the launch so coming back from a topic finds it as it was; under
/// Topics the first of the directory in its own order, until the shuffle draws from the whole.
@MainActor @Observable
final class FrontSubjects {
  static let shared = FrontSubjects()

  /// How many each shelf holds; the rest are in the directory.
  nonisolated static let count = 48

  /// Every subject, the most discussed first; nil until the first read lands.
  private(set) var directory: [LibraryAPI.Topic]?
  /// What the book's Explore chip holds.
  private(set) var explore: [LibraryAPI.Topic] = []
  /// What Topics holds.
  private(set) var topics: [LibraryAPI.Topic] = []
  /// How many times Topics has been shuffled, so each draw stands as a new row at its start.
  private(set) var draws = 0

  /// Reads the directory unless it is held.
  func load() async {
    if directory?.isEmpty ?? true { await refresh() }
  }

  /// Reads the directory again, the shelves keeping what was drawn at random.
  func refresh() async {
    guard let all = try? await LibraryAPI.topics() else {
      directory = directory ?? []
      return
    }
    directory = all
    if explore.isEmpty { explore = Array(all.shuffled().prefix(Self.count)) }
    if draws == 0 { topics = Array(all.prefix(Self.count)) }
  }

  /// A new draw for Topics, from every subject.
  func shuffle() {
    guard let directory, directory.count > 1 else { return }
    topics = Self.drawn(from: directory.shuffled(), after: topics.first)
    draws += 1
  }

  /// The first of a shuffled directory, turned round where it would open on the subject the row
  /// opens on now, so a shuffle never looks as if nothing changed.
  nonisolated static func drawn(from order: [LibraryAPI.Topic], after first: LibraryAPI.Topic?) -> [LibraryAPI.Topic] {
    let turned = order.first?.slug == first?.slug ? order.reversed() : order
    return Array(turned.prefix(count))
  }
}

/// Subjects as small tiles in three rows that swipe as one, as the site's `SubjectWall` with
/// `compact`: in order along the first row, then the second and the third, fewer rows where there
/// are too few to fill them. Each tile is its tone alone, the tone by its place in the rows, and opens its topic's
/// page (`TopicView`). With no subjects it stands as blank tiles in the quiet fill.
struct SubjectWall: View {
  let subjects: [LibraryAPI.Topic]
  @Environment(Router.self) private var router

  private nonisolated static let rows = 3
  /// The fewest a row holds before the tiles stand in another.
  private nonisolated static let leastARow = 6

  /// Where each subject stands: the columns in order, each the places in it from the top.
  nonisolated static func columns(_ count: Int) -> [[Int]] {
    let rows = max(1, min(Self.rows, count / leastARow))
    let across = (count + rows - 1) / rows
    return (0..<across).map { column in
      (0..<rows).map { $0 * across + column }.filter { $0 < count }
    }
  }

  var body: some View {
    Shelf(size: .compactTiles) {
      if subjects.isEmpty {
        ForEach(0..<6, id: \.self) { _ in
          VStack(spacing: WSTokens.Space.sm) {
            ForEach(0..<Self.rows, id: \.self) { _ in
              RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
                .fill(WSTokens.Color.fill)
                .aspectRatio(WSTokens.Aspect.tile, contentMode: .fit)
            }
          }
          .shelfItem(.compactTiles)
          .accessibilityHidden(true)
        }
      }
      ForEach(Array(Self.columns(subjects.count).enumerated()), id: \.offset) { column, places in
        VStack(spacing: WSTokens.Space.sm) {
          ForEach(Array(places.enumerated()), id: \.element) { row, place in
            let topic = subjects[place]
            Button { router.show(.topic(topic.slug)) } label: {
              // One step along a row and two down a column, so no two neighbors share a tone.
              TopicTile(title: topic.title, tone: SubjectTones.tone(column + 2 * row))
            }
            .cardLink()
          }
        }
        .shelfItem(.compactTiles)
        .arrives()
      }
    }
  }
}

/// What the book teaches by subject as Explore's book row holds it: four dozen tiles, every topic,
/// theme and figure together in an order of chance (`FrontSubjects`), set as Topics sets its own
/// (`SubjectWall`); then View all, every subject as cards in their sheet. The Quran tab and Search
/// hold the grid instead (`ExploreGrid`).
/// Until the subjects come it stands as blank tiles, which they simply replace, with no motion, so
/// nothing beneath it moves; it folds away if they never come.
struct TopicShelves: View {
  @Environment(Router.self) private var router
  private let subjects = FrontSubjects.shared
  /// Every subject as cards in a sheet, from View all.
  @State private var sheet: BookSheet.Opening?

  var body: some View {
    let ready = !subjects.explore.isEmpty
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      if ready || subjects.directory == nil {
        SubjectWall(subjects: subjects.explore)
        // A small glass button with its chevron, as See all ends a row (`BookSheet`).
        Button { sheet = .init(shelf: .subjects) } label: {
          HStack(spacing: WSTokens.Space.xs) {
            Text("View all")
            Image(systemName: "chevron.right").imageScale(.small)
          }
        }
        .glassAction(size: .small)
        .disabled(!ready)
        .pageMargins()
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .sheet(item: $sheet) { BookSheet(shelf: $0.shelf, listed: $0.listed).environment(router) }
  }
}

/// What the book teaches by subject as one grid to wander, on Search before a search and on the
/// Quran tab: under Explore, whose chevron opens every subject as cards in a sheet and whose list
/// button opens them as rows, both found by name (`BookSheet`, `.subjects`), as Chapters and
/// Appendices head theirs; every topic, theme and figure together, two dozen at random in an
/// order of chance drawn once a launch and kept (the
/// shuffle button at the heading draws again), two to a row on a phone held upright and four on a
/// wide screen (`screenWidth`), each opening its topic's page, and Explore all at its foot, the
/// directory (`TopicsView`). Until the subjects come it stands as blank tiles in
/// the quiet fill; it folds away if they never come.
struct ExploreGrid: View {
  @Environment(Router.self) private var router
  @Environment(\.screenWidth) private var width
  /// Every subject, as read once; the grid draws its own from them each time it shows.
  @State private var all: [LibraryAPI.Topic] = []
  @State private var tiles: [Tile] = []
  @State private var loading = true
  /// Every subject opened in a sheet from the heading, as cards, or as rows from its list button.
  @State private var sheet: BookSheet.Opening?

  /// A subject in the grid.
  struct Tile: Identifiable {
    let topic: LibraryAPI.Topic
    var id: String { topic.slug }
  }

  /// How many the grid holds; the rest are a chevron away.
  private static let count = 24

  var body: some View {
    let columns = Array(repeating: GridItem(.flexible(), spacing: WSTokens.Space.sm), count: width == .narrow ? 2 : 4)
    if loading || !tiles.isEmpty {
      VStack(alignment: .leading, spacing: WSTokens.Space.md) {
        // As Chapters and Appendices head theirs, at their size: the title every subject as cards,
        // the list button the same as rows, both found by name; Explore all at the foot is the
        // directory.
        SectionHeader(
          title: "Explore",
          more: { sheet = .init(shelf: .subjects) },
          list: { sheet = .init(shelf: .subjects, listed: true) },
          shuffle: { reshuffle() }
        )
        .disabled(tiles.isEmpty)
        LazyVGrid(columns: columns, spacing: WSTokens.Space.sm) {
          if tiles.isEmpty {
            ForEach(0..<4, id: \.self) { _ in
              RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
                .fill(WSTokens.Color.fill)
                .aspectRatio(WSTokens.Aspect.tile, contentMode: .fit)
                .accessibilityHidden(true)
            }
          }
          // Tones by place in the grid, in the turn of six: two or four to a row, no two side by
          // side or one above another share one.
          ForEach(Array(tiles.enumerated()), id: \.element.id) { place, tile in
            Button { router.show(.topic(tile.topic.slug)) } label: {
              TopicTile(title: tile.topic.title, tone: SubjectTones.tone(place))
            }
            .cardLink()
          }
        }
        .pageMargins()
        // Every subject with its filters, as the heading's chevron opens them, at the grid's foot.
        Button("Explore all", systemImage: "square.grid.2x2") { router.show(.topics) }
          .glassAction(size: .small)
          .disabled(tiles.isEmpty)
          .pageMargins()
          .padding(.top, WSTokens.Space.xs)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .sheet(item: $sheet) { BookSheet(shelf: $0.shelf, listed: $0.listed).environment(router) }
      // Drawn once a launch and kept: drawn afresh each time it showed, coming back from a topic
      // dealt a new grid under the reader, whose place in it was gone.
      .task {
        guard all.isEmpty else { return }
        all = (try? await LibraryAPI.topics()) ?? []
        if Self.kept.isEmpty { Self.kept = Self.drawn(all) }
        tiles = Self.kept
        loading = false
      }
    }
  }

  /// A new draw, kept as this launch's, the tiles easing to their new places.
  private func reshuffle() {
    guard !all.isEmpty else { return }
    Self.kept = Self.drawn(all)
    withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.turn)) { tiles = Self.kept }
  }

  /// The grid as drawn this launch, which every showing keeps, on Search and the Quran tab alike,
  /// until the shuffle button at its heading draws again.
  @MainActor private static var kept: [Tile] = []

  /// Two dozen at random, in an order of chance.
  private static func drawn(_ all: [LibraryAPI.Topic]) -> [Tile] {
    all.shuffled().prefix(count).map { Tile(topic: $0) }
  }
}

/// A topic as a row: its name, the opening of its account beneath in two lines where the list has
/// it (`LibraryAPI.topicLines`), so a reader can tell what it holds before opening it, and how
/// many statements the Library makes on it in the third ink, with the chevron that says it opens.
struct TopicRow: View {
  let topic: LibraryAPI.Topic
  var line: String? = nil
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      HStack(spacing: WSTokens.Space.sm) {
        VStack(alignment: .leading, spacing: 2) {
          Text(topic.title).role(WSTokens.Role.body).foregroundStyle(WSTokens.Color.ink1)
          if let line, !line.isEmpty {
            Text(line)
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink2)
              .lineLimit(2)
              .truncationMode(.tail)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        if topic.positions > 0 {
          Text("\(topic.positions)").role(WSTokens.Role.subhead).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
        }
        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(WSTokens.Color.ink3)
      }
      .padding(.horizontal, WSTokens.Space.md)
      .padding(.vertical, line?.isEmpty == false ? WSTokens.Space.sm : 0)
      .frame(minHeight: WSTokens.Space.hit)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel(topic.positions > 0 ? Text("\(topic.title), \(topic.positions) statements") : Text(topic.title))
    .accessibilityHint(line.map { Text($0) } ?? Text(""))
  }
}

/// A subject as a tile: its name at the top of its tone alone, with no geometry, as the site's
/// subject cards are. A word wider than the tile breaks at a syllable, as the site's does.
struct TopicTile: View {
  let title: String
  let tone: Color
  @ScaledMetric(relativeTo: WSTokens.Role.heading.textStyle) private var size = WSTokens.Role.heading.size

  var body: some View {
    GeometryTile(tone: tone, pattern: .plain) {
      GeometryReader { room in
        Text(title.hyphenated(within: room.size.width, font: .systemFont(ofSize: size, weight: .semibold)))
          .role(WSTokens.Role.heading)
          .lineLimit(3)
          // Three lines stand a hair taller than a small tile's padding leaves, so the foot gives
          // a little of its own.
          .frame(width: room.size.width, height: room.size.height + WSTokens.Space.sm, alignment: .topLeading)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(title))
    .accessibilityAddTraits(.isButton)
  }
}

/// How every topic is shown, as the site's directory offers it: tiles, or rows. Kept on the phone.
enum TopicLayout: String, CaseIterable {
  case grid, list

  var title: String { self == .grid ? String(localized: "Grid") : String(localized: "List") }
  var symbol: String { self == .grid ? "square.grid.2x2" : "list.bullet" }
}

/// Every topic of the Library, as the site's `/topics` shows them: the most discussed first, as the
/// tiles Explore draws, two to a row on a phone held upright and four on a wide screen
/// (`screenWidth`), or from the bar's picker as rows, each over the opening of its account and with
/// how many statements stand on it. The bar's search finds one by name in a field that stays as the
/// list scrolls (`barSearch`); words that name none are offered to SubmissionAI (`NoTopic`). A tap
/// opens a topic's page. Themes and figures are among them, as topics of their own, with no
/// distinction made.
struct TopicsView: View {
  @Environment(Router.self) private var router
  @Environment(\.screenWidth) private var width
  @AppStorage(Preferences.Key.topicLayout) private var layout: TopicLayout = .grid
  @State private var topics: Loadable<[LibraryAPI.Topic]> = .idle
  /// Each subject's opening, by slug, beneath its name; read beside the list, never holding it up.
  @State private var lines: [String: String] = [:]
  @State private var query = ""
  @State private var searching = false

  var body: some View {
    LoadState(state: topics, retry: load) { all in
      let typed = query.trimmingCharacters(in: .whitespaces)
      let shown = typed.isEmpty ? all : all.filter { $0.title.localizedStandardContains(typed) }
      if shown.isEmpty, !typed.isEmpty {
        ScrollView {
          NoTopic(query: typed) { router.show(.chat(draft: $0)) }
            .pageMargins()
            .padding(.vertical, WSTokens.Space.md)
        }
        .pageBackground()
      } else {
        // A new set for each change of the words, so it opens at its head.
        Group {
          if layout == .grid { tiles(shown) } else { rows(shown) }
        }
        .id(typed)
      }
    }
    .barSearch(text: $query, isOpen: $searching, prompt: "Find a topic")
    .navigationTitle("Topics")
    .toolbar {
      TopicLayoutItem(layout: $layout)
      if !searching {
        ToolbarItem(placement: .topBarTrailing) {
          Button("Find a topic", systemImage: "magnifyingglass") {
            withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { searching = true }
          }
        }
      }
    }
    .task { if topics.value == nil { await load() } }
    .task { if lines.isEmpty { lines = await LibraryAPI.topicLines() } }
  }

  private func tiles(_ shown: [LibraryAPI.Topic]) -> some View {
    ScrollView {
      LazyVGrid(
        columns: Array(repeating: GridItem(.flexible(), spacing: WSTokens.Space.sm), count: width == .narrow ? 2 : 4),
        spacing: WSTokens.Space.sm
      ) {
        ForEach(Array(shown.enumerated()), id: \.element.id) { place, topic in
          Button { router.show(.topic(topic.slug)) } label: {
            TopicTile(title: topic.title, tone: SubjectTones.tone(place))
          }
          .cardLink()
        }
      }
      .pageMargins()
      .padding(.vertical, WSTokens.Space.md)
    }
    .pageBackground()
  }

  private func rows(_ shown: [LibraryAPI.Topic]) -> some View {
    List(shown) { topic in
      TopicRow(topic: topic, line: lines[topic.slug]) { router.show(.topic(topic.slug)) }
        .listRowInsets(EdgeInsets())
        .listRowBackground(WSTokens.Color.page)
    }
    .listStyle(.plain)
    .pageBackground()
  }

  private func load() async {
    topics = .loading
    do {
      topics = .loaded(try await LibraryAPI.topics())
    } catch {
      topics = .failed(error.loadMessage)
    }
  }
}

/// Tiles or rows, in the bar: the two as glyphs in the site's track (`Segmented`), which is its own
/// glass, so the bar lays none of its own behind it.
private struct TopicLayoutItem: ToolbarContent {
  @Binding var layout: TopicLayout

  var body: some ToolbarContent {
    if #available(iOS 26, *) {
      ToolbarItem(placement: .topBarTrailing) { picker }
        .sharedBackgroundVisibility(.hidden)
    } else {
      ToolbarItem(placement: .topBarTrailing) { picker }
    }
  }

  private var picker: some View {
    Segmented(
      choices: TopicLayout.allCases.map { RowChoice(id: $0, title: $0.title, systemImage: $0.symbol) },
      chosen: layout, glyphs: true
    ) { layout = $0 }
    .accessibilityElement(children: .contain)
    .accessibilityLabel("How the topics are shown")
  }
}

/// No topic goes by the words typed: said so, with the words offered to SubmissionAI as a question,
/// as the site's directory offers them, set in the chat's field for the reader to send. Wherever a
/// topic is found by name.
struct NoTopic: View {
  let query: String
  let ask: (String) -> Void

  var body: some View {
    EmptyState("No topic matches.") {
      Button { ask(SearchQuery.askTopic(query)) } label: { Label("Ask SubmissionAI", systemImage: "sparkles") }
        .primaryAction(size: .small)
    }
  }
}

/// Every subject as a card, as the suras' and the appendices' grids set
/// theirs: two to a row on a phone held upright and four on a wide screen (`screenWidth`), at a poster's
/// shape, each its name on a tone of its own over the tiles' geometry, the most discussed first,
/// those `query` finds, or the way to ask SubmissionAI where it finds none (`NoTopic`). A tap opens
/// the topic's page (`TopicView`).
struct TopicGrid: View {
  /// Words that narrow it to the subjects whose name holds them.
  var query = ""
  let open: (String) -> Void
  let ask: (String) -> Void
  @Environment(\.screenWidth) private var width
  @State private var topics: Loadable<[LibraryAPI.Topic]> = .idle

  private var columns: [GridItem] {
    Array(repeating: GridItem(.flexible(), spacing: WSTokens.Space.sm), count: width == .narrow ? 2 : 4)
  }

  var body: some View {
    LoadState(state: topics, retry: load) { all in
      let found = held(all)
      if found.isEmpty, !query.isEmpty {
        NoTopic(query: query, ask: ask)
      }
      LazyVGrid(columns: columns, spacing: WSTokens.Space.sm) {
        ForEach(Array(found.enumerated()), id: \.element.id) { index, topic in
          Button { open(topic.slug) } label: {
            GeometryTile(
              tone: SubjectTones.tone(index),
              pattern: .plain,
              aspect: WSTokens.Aspect.cover
            ) {
              Text(topic.title)
                .role(WSTokens.Role.heading)
                .lineLimit(3)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(topic.title))
            .accessibilityAddTraits(.isButton)
          }
          .cardLink()
        }
      }
    }
    .task { if topics.value == nil { await load() } }
  }

  /// The subjects it holds, those the words typed find.
  private func held(_ all: [LibraryAPI.Topic]) -> [LibraryAPI.Topic] {
    let typed = query.trimmingCharacters(in: .whitespaces)
    return typed.isEmpty ? all : all.filter { $0.title.localizedStandardContains(typed) }
  }

  private func load() async {
    topics = .loading
    do {
      topics = .loaded(try await LibraryAPI.topics())
    } catch {
      topics = .failed(error.loadMessage)
    }
  }
}
