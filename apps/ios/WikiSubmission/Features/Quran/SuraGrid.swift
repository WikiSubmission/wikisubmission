import SwiftUI
import WSTokens

/// Every sura as a poster (`CoverTile`), two to a row on a phone held upright and four on a wide
/// screen (`screenWidth`), close set: the Chapters sheet (`BookSheet`). A tap opens the sura on the
/// room's stack.
struct SuraGrid: View {
  let chapters: [Chapter]
  let open: (Chapter) -> Void
  @Environment(\.screenWidth) private var width

  private var columns: [GridItem] {
    Array(repeating: GridItem(.flexible(), spacing: WSTokens.Space.sm), count: width == .narrow ? 2 : 4)
  }

  var body: some View {
    LazyVGrid(columns: columns, spacing: WSTokens.Space.sm) {
      ForEach(chapters) { chapter in
        Button { open(chapter) } label: { CoverTile(chapter: chapter) }
          .cardLink()
          .arrives()
      }
    }
  }
}

/// One of the book's shelves: the suras, the introduction and the appendices, the subjects of one
/// kind (the Library's topics, the themes or the figures), or every subject together (Explore's).
enum BookShelf: Hashable, Identifiable {
  case chapters, documents, subjects
  case topics(SubjectKind)

  var id: Self { self }

  var title: String {
    switch self {
    case .chapters: String(localized: "Chapters")
    case .documents: String(localized: "Appendices")
    case .subjects: String(localized: "Explore")
    case .topics(let kind): kind.title
    }
  }

  /// Whether it holds one kind of subject (topics, themes or figures), which takes the system's
  /// large title and the way to its list, rather than the book's own texts or every subject.
  var subjects: Bool {
    if case .topics = self { return true }
    return false
  }

  /// What the sheet's field asks for, where its cards are found by name or number.
  var prompt: LocalizedStringKey? {
    switch self {
    case .chapters: "Number or name"
    case .documents: "Number or title"
    case .subjects: "Topic, theme or figure"
    case .topics: nil
    }
  }
}

/// The introduction and the appendices as the suras' posters (`Poster`), two to a row on a phone
/// held upright and four on a wide screen (`screenWidth`): the title at the top and the appendix's
/// number at the foot, over its cover, or until its painting is made its tile, the introduction in
/// the tone its door has and each appendix in its number's. With `query`, only those it finds by
/// number or title.
struct DocumentGrid: View {
  var query = ""
  let open: (BookDocument) -> Void
  @Environment(\.screenWidth) private var width
  private let catalog = Catalog.shared

  private var columns: [GridItem] {
    Array(repeating: GridItem(.flexible(), spacing: WSTokens.Space.sm), count: width == .narrow ? 2 : 4)
  }

  var body: some View {
    LoadState(state: catalog.documents, retry: catalog.loadDocuments) { documents in
      let found = documents.filter { BookSheet.finds(query, number: $0.appendixNumber, names: [$0.name, $0.title]) }
      if found.isEmpty {
        ContentUnavailableView.search(text: query)
      } else {
        LazyVGrid(columns: columns, spacing: WSTokens.Space.sm) {
          ForEach(found) { document in
            Button { open(document) } label: { DocumentTile(document: document) }
              .cardLink()
              .arrives()
          }
        }
      }
    }
    .task { await catalog.loadDocuments() }
  }
}

/// The introduction or an appendix as a row, as a sura's (`SuraRow`): the appendix's number in its
/// column, its title, and what it is beneath.
struct BookDocumentRow: View {
  let document: BookDocument

  var body: some View {
    HStack(spacing: WSTokens.Space.md) {
      Text(document.appendixNumber.map(String.init) ?? "")
        .role(WSTokens.Role.subhead).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
        .frame(minWidth: WSTokens.Space.lg, alignment: .leading)
      VStack(alignment: .leading, spacing: 2) {
        Text(document.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        Text(document.name).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
      }
      Spacer(minLength: 0)
    }
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }
}

/// The introduction or an appendix as a poster (`Poster`), as a sura is (`CoverTile`): its title,
/// and the appendix's number. Until its painting is made, every one is the same waves in a tone
/// by its number (the introduction plum), as the site draws them (`DOCUMENT_TILE`).
struct DocumentTile: View {
  let document: BookDocument

  var body: some View {
    Poster(
      visual: document.key, tone: document.appendixNumber.map(ChapterTile.tone) ?? WSTokens.Color.tilePlum,
      title: document.title, figure: document.appendixNumber.map(String.init),
      label: Text("\(document.name), \(document.title)"),
      pattern: .waves, flip: false, titleLines: 5
    )
  }
}

/// One of the book's shelves whole in a sheet, from its row's heading on the Quran tab or Browse on
/// Explore's: every card two to a row on a phone held upright and four on a wide screen (`screenWidth`),
/// under an inline title, Close at the leading end. The suras and the appendices are found by
/// number or name in the field under the title; at the trailing end the suras' order (the book's,
/// or as revealed) in a menu, or for a kind of subject the list of every topic (`TopicsView`),
/// which is found by name there. A tap closes the sheet and opens what it names. `listed`, from the
/// list button at the heading's end, sets the suras, the appendices or every subject as rows
/// instead, under the same field.
struct BookSheet: View {
  let shelf: BookShelf
  var listed = false
  @Environment(Router.self) private var router
  @Environment(\.dismiss) private var dismiss
  @State private var order: Order = .standard
  @State private var arrival: Arrival?
  @State private var query = ""
  /// Every subject, read for the rows of Explore's list.
  @State private var subjects: Loadable<[LibraryAPI.Topic]> = .idle
  private let catalog = Catalog.shared

  enum Order: Hashable { case standard, revelation }

  var body: some View {
    NavigationStack {
      Group {
        if let prompt = shelf.prompt {
          shown.appSearchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: prompt)
        } else {
          shown
        }
      }
      .navigationTitle(shelf.title)
      // A kind of subject takes the system's own title, large over its cards; the book's shelves
      // stay inline over their search field.
      .navigationBarTitleDisplayMode(shelf.subjects ? .automatic : .inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
        if shelf == .chapters {
          ToolbarItem(placement: .topBarTrailing) {
            Menu {
              Picker("Order", selection: $order) {
                Text("Standard order").tag(Order.standard)
                Text("Revelation order").tag(Order.revelation)
              }
            } label: {
              Label("Order", systemImage: "arrow.up.arrow.down")
            }
          }
        }
        if case .topics(let kind) = shelf {
          // A list, not a search: every topic in a row each, found by name there, opening on
          // this sheet's kind.
          ToolbarItem(placement: .topBarTrailing) {
            Button("All topics", systemImage: "list.bullet") { go(.topics(kind)) }
          }
        }
      }
    }
    .task {
      await catalog.load()
      if shelf == .documents { await catalog.loadDocuments() }
      if shelf == .subjects, listed, subjects.value == nil { await loadSubjects() }
    }
  }

  /// Every subject, for the rows; the grid reads its own.
  private func loadSubjects() async {
    subjects = .loading
    do { subjects = .loaded(try await LibraryAPI.topics()) } catch { subjects = .failed(error.loadMessage) }
  }

  @ViewBuilder private var shown: some View {
    if listed, !shelf.subjects { rows } else { cards }
  }

  /// What a sheet opened from a heading is: the shelf, as cards or as rows.
  struct Opening: Identifiable {
    let shelf: BookShelf
    var listed = false
    var id: String { "\(shelf.id)-\(listed)" }
  }

  /// The shelf's rows, those the field finds: a sura as Search lists one (`SuraRow`), an appendix
  /// by its number and title.
  @ViewBuilder private var rows: some View {
    switch shelf {
    case .chapters:
      LoadState(state: catalog.chapters, retry: catalog.load) { all in
        rowList(ordered(all).filter { Self.finds(query, number: $0.chapterNumber, names: $0.names) }) { chapter in
          Button { go(.sura(chapter.chapterNumber)) } label: { SuraRow(chapter: chapter) }
            .buttonStyle(.plain)
        }
      }
    case .documents:
      LoadState(state: catalog.documents, retry: catalog.loadDocuments) { documents in
        rowList(documents.filter { Self.finds(query, number: $0.appendixNumber, names: [$0.name, $0.title]) }) { document in
          Button { go(document.route) } label: { BookDocumentRow(document: document) }
            .buttonStyle(.plain)
        }
      }
    case .subjects:
      LoadState(state: subjects, retry: loadSubjects) { all in
        rowList(all.filter { Self.finds(query, number: nil, names: [$0.title]) }) { topic in
          // The row sets its own inset, as the directory's.
          TopicRow(topic: topic) { go(.topic(topic.slug)) }
            .listRowInsets(EdgeInsets())
        }
      }
    case .topics:
      EmptyView()
    }
  }

  /// Rows on the panel's tone, as the search sheets set theirs, or that nothing answers the field.
  private func rowList<Item: Identifiable, Row: View>(_ found: [Item], @ViewBuilder row: @escaping (Item) -> Row) -> some View {
    List {
      ForEach(found) { row($0) }
        .panelRows()
    }
    .listStyle(.insetGrouped)
    .groupedBackground()
    .overlay {
      if found.isEmpty { ContentUnavailableView.search(text: query) }
    }
  }

  /// The shelf's cards, those the field finds where it has one.
  private var cards: some View {
    ScrollView {
      Group {
        switch shelf {
        case .chapters:
          LoadState(state: catalog.chapters, retry: catalog.load) { all in
            let found = ordered(all).filter {
              Self.finds(query, number: $0.chapterNumber, names: $0.names)
            }
            if found.isEmpty {
              ContentUnavailableView.search(text: query)
            } else {
              SuraGrid(chapters: found) { go(.sura($0.chapterNumber)) }
            }
          }
        case .documents:
          DocumentGrid(query: query) { go($0.route) }
        case .subjects:
          TopicGrid(kind: nil, query: query) { go(.topic($0)) }
        case .topics(let kind):
          TopicGrid(kind: kind) { go(.topic($0)) }
        }
      }
      .arrival(arrival)
      .onChange(of: order) { arrival = Arrival() }
      .pageMargins()
      .padding(.vertical, WSTokens.Space.md)
    }
    .pageBackground()
  }

  /// Whether a card answers what is typed: a number names it by its number alone ("2" is the
  /// second, never the twelfth); words find it in any of its names. Nothing typed finds all.
  static func finds(_ query: String, number: Int?, names: [String]) -> Bool {
    let typed = query.trimmingCharacters(in: .whitespaces)
    guard !typed.isEmpty else { return true }
    if let n = Int(typed) { return number == n }
    return names.contains { $0.localizedStandardContains(typed) }
  }

  private func go(_ route: Route) {
    dismiss()
    router.show(route)
  }

  /// The suras in the order chosen; in revelation order, any without one last, in the book's.
  private func ordered(_ chapters: [Chapter]) -> [Chapter] {
    guard order == .revelation else { return chapters }
    return chapters.sorted { ($0.revelationOrder ?? .max, $0.chapterNumber) < ($1.revelationOrder ?? .max, $1.chapterNumber) }
  }
}
