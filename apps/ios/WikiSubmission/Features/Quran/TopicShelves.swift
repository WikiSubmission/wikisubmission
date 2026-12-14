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

/// What the book teaches by subject as Explore's book row holds it: four dozen tiles, every topic,
/// theme and figure together in an order of chance, in three rows that swipe as one; then View
/// all, every subject as cards in their sheet. Each tile opens its topic's page (`TopicView`). The
/// Quran tab and Search hold the grid instead (`ExploreGrid`).
/// Until the topics come it stands as its placeholder, quiet blank tiles in the rows, which the
/// topics simply replace, with no motion, so nothing beneath it moves; it folds away if they never
/// come.
struct TopicShelves: View {
  @Environment(Router.self) private var router
  @State private var topics: [LibraryAPI.Topic] = []
  @State private var loading = true
  /// Every subject as cards in a sheet, from View all.
  @State private var sheet: BookSheet.Opening?

  /// How many the row holds, three rows of sixteen.
  private static let wall = 48
  private static let rows = 3

  var body: some View {
    let ready = !topics.isEmpty
    VStack(alignment: .leading, spacing: 0) {
      if loading || ready { shelves(ready: ready) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .task {
      guard topics.isEmpty else { return }
      // In an order of chance once a launch, so the row shows others another day, and kept, so
      // coming back from a topic finds the row as it was left; the sheet and the list keep every
      // one, most discussed first.
      if Self.kept.isEmpty { Self.kept = ((try? await LibraryAPI.topics()) ?? []).shuffled() }
      topics = Self.kept
      loading = false
    }
  }

  /// The subjects in the order drawn this launch.
  @MainActor private static var kept: [LibraryAPI.Topic] = []

  /// The rows, then View all, a small glass button with its chevron as See all ends a row, every
  /// subject as cards in their sheet (`BookSheet`).
  private func shelves(ready: Bool) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      row(ready: ready)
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
    .sheet(item: $sheet) { BookSheet(shelf: $0.shelf, listed: $0.listed).environment(router) }
  }

  /// The tiles in columns of three, read down then across, the rows swiping together as one; each
  /// tile its tone alone, with no geometry, the tone its place in the row.
  private func row(ready: Bool) -> some View {
    let items = Array(topics.prefix(Self.wall).enumerated())
    let columns = stride(from: 0, to: items.count, by: Self.rows).map { start in
      Array(items[start..<min(start + Self.rows, items.count)])
    }
    return Shelf(size: .tiles) {
      if !ready {
        ForEach(0..<4, id: \.self) { _ in
          VStack(spacing: WSTokens.Space.sm) {
            ForEach(0..<Self.rows, id: \.self) { _ in
              RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
                .fill(WSTokens.Color.fill)
                .aspectRatio(WSTokens.Aspect.tile, contentMode: .fit)
            }
          }
          .shelfItem(.tiles)
          .accessibilityHidden(true)
        }
      }
      ForEach(columns, id: \.first!.element.id) { column in
        VStack(spacing: WSTokens.Space.sm) {
          ForEach(column, id: \.element.id) { item in
            let topic = item.element
            Button { router.show(.topic(topic.slug)) } label: {
              TopicTile(title: topic.title, note: "", tone: SubjectTones.tone(item.offset))
            }
            .cardLink()
          }
        }
        .shelfItem(.tiles)
      }
    }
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
              TopicTile(title: tile.topic.title, note: "", tone: SubjectTones.tone(place))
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

/// A theme or a figure as a tile: its name at the top, the line that says what it holds at the foot.
struct TopicTile: View {
  let title: String
  let note: String
  let tone: Color

  var body: some View {
    // Its tone alone, with no geometry, as the site's subject cards are.
    GeometryTile(tone: tone, pattern: .plain) {
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        Text(title).role(WSTokens.Role.heading).lineLimit(3)
        Spacer(minLength: 0)
        if !note.isEmpty {
          Text(note).role(WSTokens.Role.subhead).lineLimit(2)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(note.isEmpty ? Text(title) : Text("\(title), \(note)"))
    .accessibilityAddTraits(.isButton)
  }
}

/// Every topic of the Library, as the site's `/quran/topics` lists them: the most discussed first,
/// each over the opening of its account and with how many statements stand on it, found by name;
/// a tap opens its page. Themes and figures are among them, as topics of their own, with no
/// distinction made.
struct TopicsView: View {
  @Environment(Router.self) private var router
  @Environment(\.pageMargin) private var margin
  @State private var topics: Loadable<[LibraryAPI.Topic]> = .idle
  /// Each subject's opening, by slug, beneath its name; read beside the list, never holding it up.
  @State private var lines: [String: String] = [:]
  @State private var query = ""

  var body: some View {
    LoadState(state: topics, retry: load) { all in
      let q = query.trimmingCharacters(in: .whitespaces)
      let shown = q.isEmpty ? all : all.filter { $0.title.localizedStandardContains(q) }
      List(shown) { topic in
        TopicRow(topic: topic, line: lines[topic.slug]) { router.show(.topic(topic.slug)) }
          .listRowInsets(EdgeInsets())
          .listRowBackground(WSTokens.Color.page)
      }
      .listStyle(.plain)
      .pageBackground()
    }
    .navigationTitle("Topics")
    .appSearchable(text: $query, prompt: "Find a topic")
    .task { if topics.value == nil { await load() } }
    .task { if lines.isEmpty { lines = await LibraryAPI.topicLines() } }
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

/// Every subject as a card, as the suras' and the appendices' grids set
/// theirs: two to a row on a phone held upright and four on a wide screen (`screenWidth`), at a poster's
/// shape, each its name on a tone of its own over the tiles' geometry, the most discussed first,
/// those `query` finds. A tap opens the topic's page (`TopicView`).
struct TopicGrid: View {
  /// Words that narrow it to the subjects whose name holds them.
  var query = ""
  let open: (String) -> Void
  @Environment(\.screenWidth) private var width
  @State private var topics: Loadable<[LibraryAPI.Topic]> = .idle

  private var columns: [GridItem] {
    Array(repeating: GridItem(.flexible(), spacing: WSTokens.Space.sm), count: width == .narrow ? 2 : 4)
  }

  var body: some View {
    LoadState(state: topics, retry: load) { all in
      let found = held(all)
      if found.isEmpty, !query.isEmpty {
        ContentUnavailableView.search(text: query)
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
