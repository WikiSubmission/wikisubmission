import SwiftUI
import WSTokens

/// A kind of subject, as the subjects lay them out a row each: the Library's topics (first), the
/// book's themes, or its figures. Shared by the rows and the grid.
enum SubjectKind: String, CaseIterable, Hashable, Identifiable {
  case topic, theme, figure

  var id: Self { self }

  var title: String {
    switch self {
    case .topic: String(localized: "Topics")
    case .theme: String(localized: "Themes")
    case .figure: String(localized: "Figures")
    }
  }

  /// The topics of this kind, the most discussed first, as the list reads them.
  func of(_ all: [LibraryAPI.Topic]) -> [LibraryAPI.Topic] {
    all.filter { ($0.kind ?? "topic") == rawValue }
  }

  /// The tones a kind's tiles take in turn, each kind its own order, as the site's rows have
  /// them, so the three rows never read as one; until the subjects have backdrops of their own.
  private var tones: [Color] {
    switch self {
    case .topic: [WSTokens.Color.tileTeal, WSTokens.Color.tileRose, WSTokens.Color.tileIndigo, WSTokens.Color.tileAmber, WSTokens.Color.tilePlum, WSTokens.Color.tileSage]
    case .theme: [WSTokens.Color.tileIndigo, WSTokens.Color.tileTeal, WSTokens.Color.tileSage, WSTokens.Color.tileAmber, WSTokens.Color.tileRose, WSTokens.Color.tilePlum]
    case .figure: [WSTokens.Color.tileAmber, WSTokens.Color.tilePlum, WSTokens.Color.tileTeal, WSTokens.Color.tileRose, WSTokens.Color.tileIndigo, WSTokens.Color.tileSage]
    }
  }

  /// The tone of the kind's tile at `index` in its row or grid.
  func tone(_ index: Int) -> Color { tones[index % tones.count] }
}

/// What the book teaches by subject, laid out: under `title` where one heads it (Explore's book
/// row sets it bare), one row that swipes with the topics, themes and figures together in an order
/// of chance, and a chip for each kind that has any after All, which is chosen first; a kind's
/// chip narrows the row to its own. Each tile opens its topic's page (`TopicView`). With `browse`,
/// All topics beneath, every topic in a list found by name (`TopicsView`). Explore's book row holds
/// it under its Explore chip, without `browse`: View all, every subject as cards in their sheet,
/// over four dozen tiles of every kind in three rows, with no kinds to choose. The Quran tab and
/// Search hold the grid instead (`ExploreGrid`).
/// Until the topics come it stands as its placeholder, its names in place and quiet blank tiles
/// in the rows, which the topics simply replace, with no motion, so nothing beneath it moves; it
/// folds away if they never come.
struct TopicShelves: View {
  var title: LocalizedStringKey?
  var browse = true
  @Environment(Router.self) private var router
  @State private var topics: [LibraryAPI.Topic] = []
  @State private var loading = true
  /// The kind the row narrows to; nil for all of them.
  @State private var kind: SubjectKind?
  /// Every subject as cards in a sheet, from View all on Explore's book row.
  @State private var sheet: BookSheet.Opening?

  /// How many a row holds of a kind; the rest are in its sheet.
  private static let count = 24
  /// How many Explore's book row holds, three rows of sixteen, every kind mixed.
  private static let wall = 48

  var body: some View {
    let ready = !topics.isEmpty
    VStack(alignment: .leading, spacing: 0) {
      if loading || ready { shelves(ready: ready) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .task {
      guard topics.isEmpty else { return }
      // In an order of chance once a launch, so the rows show others another day (`row`), and
      // kept, so coming back from a topic finds the row as it was left; the sheet and the list
      // keep every one, most discussed first.
      if Self.kept.isEmpty { Self.kept = ((try? await LibraryAPI.topics()) ?? []).shuffled() }
      topics = Self.kept
      loading = false
    }
  }

  /// The subjects in the order drawn this launch.
  @MainActor private static var kept: [LibraryAPI.Topic] = []

  /// The row and its chips, or before the topics come, its placeholder: blank tiles in the quiet
  /// fill, not yet a way in.
  private func shelves(ready: Bool) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      // Its heading the way to every subject at once, with the list's own filters.
      if let title { SectionHeader(title: title, more: { router.show(.topics()) }) }
      let kinds = SubjectKind.allCases.filter { !$0.of(topics).isEmpty }
      let choices = [RowChoice(id: SubjectKind?.none, title: String(localized: "All"))]
        + kinds.map { RowChoice(id: Optional($0), title: $0.title) }
      let choose: (SubjectKind?) -> Void = { k in
        withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { kind = k }
      }
      if browse {
        if ready, kinds.count > 1 { RowChips(choices: choices, chosen: kind, choose: choose) }
        row(ready: ready, rows: 1)
      } else {
        // Explore's book row: the tiles, every kind mixed, in three rows that swipe as one; then
        // View all, a small glass button with its chevron as See all ends a row, every subject
        // as cards in their sheet (`BookSheet`), with no filter or search of its own.
        VStack(alignment: .leading, spacing: WSTokens.Space.md) {
          row(ready: ready, rows: 3)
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
      if browse {
        Button("All topics", systemImage: "list.bullet") { router.show(.topics()) }
          .glassAction(size: .small)
          .disabled(!ready)
          .pageMargins()
      }
    }
  }

  /// The row that swipes, two dozen of the chosen kind or of all, as `topics` was shuffled when it
  /// loaded; each tile is its tone alone, with no geometry. Its tone is its place in the row, in the
  /// chosen kind's turn or the topics' for All: taken from each tile's own kind, a mixed row set
  /// one color twice running.
  /// With `rows` above one, the tiles stand in columns of that many, read down then across, and
  /// the rows swipe together as one.
  private func row(ready: Bool, rows: Int) -> some View {
    let rows = max(1, rows)
    let shown = Array((kind.map { $0.of(topics) } ?? topics).prefix(browse ? Self.count : Self.wall))
    let items = Array(shown.enumerated())
    let columns = stride(from: 0, to: items.count, by: rows).map { start in
      Array(items[start..<min(start + rows, items.count)])
    }
    return Shelf(size: .tiles) {
      if !ready {
        ForEach(0..<4, id: \.self) { _ in
          VStack(spacing: WSTokens.Space.sm) {
            ForEach(0..<rows, id: \.self) { _ in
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
              TopicTile(title: topic.title, note: "", tone: (kind ?? .topic).tone(item.offset))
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
/// Appendices head theirs; the topics, themes and figures together, taken from each kind in turn so
/// the three mix, two dozen at random in an order of chance drawn once a launch and kept (the
/// shuffle button at the heading draws again), two to a row on a phone held upright and four on a
/// wide screen (`screenWidth`), each opening its topic's page, and Explore all at its foot, the
/// directory with its filters (`TopicsView`). Until the subjects come it stands as blank tiles in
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

  /// A subject in the grid, with its kind and its place in that kind.
  struct Tile: Identifiable {
    let kind: SubjectKind
    let index: Int
    let topic: LibraryAPI.Topic
    var id: String { topic.slug }
  }

  /// How many the grid holds; the rest are a chevron away.
  private static let count = 24

  var body: some View {
    let columns = Array(repeating: GridItem(.flexible(), spacing: WSTokens.Space.sm), count: width == .narrow ? 2 : 4)
    if loading || !tiles.isEmpty {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        // As Chapters and Appendices head theirs: the title every subject as cards, the list button
        // the same as rows, both found by name; Explore all at the foot is the directory.
        ShelfHeader(
          title: String(localized: "Explore"),
          shuffle: { reshuffle() },
          list: { sheet = .init(shelf: .subjects, listed: true) }
        ) {
          sheet = .init(shelf: .subjects)
        }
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
          // Tones by place in the grid, in the topics' turn of six: two or four to a row, no two
          // side by side or one above another share one, whatever kinds the draw mixed.
          ForEach(Array(tiles.enumerated()), id: \.element.id) { place, tile in
            Button { router.show(.topic(tile.topic.slug)) } label: {
              TopicTile(title: tile.topic.title, note: "", tone: SubjectKind.topic.tone(place))
            }
            .cardLink()
          }
        }
        .pageMargins()
        // Every subject with its filters, as the heading's chevron opens them, at the grid's foot.
        Button("Explore all", systemImage: "square.grid.2x2") { router.show(.topics()) }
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

  /// Two dozen at random, each kind's in turn so the three mix, then in an order of chance.
  private static func drawn(_ all: [LibraryAPI.Topic]) -> [Tile] {
    mixed(all.shuffled()).shuffled()
  }

  /// Each kind's subjects in turn, a topic, a theme, a figure and again.
  private static func mixed(_ all: [LibraryAPI.Topic]) -> [Tile] {
    let kinds = SubjectKind.allCases.map { kind in (kind, kind.of(all)) }
    var result: [Tile] = []
    var index = 0
    while result.count < count, kinds.contains(where: { $0.1.count > index }) {
      for (kind, topics) in kinds where index < topics.count && result.count < count {
        result.append(Tile(kind: kind, index: index, topic: topics[index]))
      }
      index += 1
    }
    return result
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
/// a tap opens its page. Themes and
/// figures are among them, as they are topics of their own, and a segmented control pinned under
/// the bar narrows the list to one kind (`?kind=` on the site): the kind of the sheet it was
/// opened from, else All.
struct TopicsView: View {
  @Environment(Router.self) private var router
  @Environment(\.pageMargin) private var margin
  @State private var topics: Loadable<[LibraryAPI.Topic]> = .idle
  /// Each subject's opening, by slug, beneath its name; read beside the list, never holding it up.
  @State private var lines: [String: String] = [:]
  @State private var query = ""
  /// The kind the list narrows to; nil for all of them.
  @State private var kind: SubjectKind?

  init(kind: SubjectKind? = nil) {
    _kind = State(initialValue: kind)
  }

  var body: some View {
    LoadState(state: topics, retry: load) { all in
      let q = query.trimmingCharacters(in: .whitespaces)
      let ofKind = kind.map { $0.of(all) } ?? all
      let shown = q.isEmpty ? ofKind : ofKind.filter { $0.title.localizedStandardContains(q) }
      List(shown) { topic in
        TopicRow(topic: topic, line: lines[topic.slug]) { router.show(.topic(topic.slug)) }
          .listRowInsets(EdgeInsets())
          .listRowBackground(WSTokens.Color.page)
      }
      .listStyle(.plain)
      .pageBackground()
      .pinnedBar {
        let kinds = SubjectKind.allCases.filter { !$0.of(all).isEmpty }
        if kinds.count > 1 {
          RowChips(
            choices: [RowChoice(id: SubjectKind?.none, title: String(localized: "All"))]
              + kinds.map { RowChoice(id: Optional($0), title: $0.title) },
            chosen: kind
          ) { k in
            withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { kind = k }
          }
          .padding(.vertical, WSTokens.Space.xs)
        }
      }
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

/// Every topic of a kind, or every subject, as a card, as the suras' and the appendices' grids set
/// theirs: two to a row on a phone held upright and four on a wide screen (`screenWidth`), at a poster's
/// shape, each its name on a tone of its own over the tiles' geometry, the most discussed first,
/// those `query` finds. A tap opens the topic's page (`TopicView`).
struct TopicGrid: View {
  /// The kind it holds; nil holds every subject, each keeping its kind's turn, the tones by place.
  let kind: SubjectKind?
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
              tone: (kind ?? .topic).tone(index),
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

  /// The subjects it holds, of its kind or all, those the words typed find.
  private func held(_ all: [LibraryAPI.Topic]) -> [LibraryAPI.Topic] {
    let kept = kind?.of(all) ?? all
    let typed = query.trimmingCharacters(in: .whitespaces)
    return typed.isEmpty ? kept : kept.filter { $0.title.localizedStandardContains(typed) }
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
