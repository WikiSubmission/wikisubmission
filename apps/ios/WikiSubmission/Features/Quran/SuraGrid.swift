import SwiftUI
import WSTokens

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

/// The introduction or an appendix as a row, as a sura's (`SuraRow`): the appendix's number in its
/// column, with `thumb` a small square of its painting (`CoverThumb`), its title, whole, and what
/// it is beneath.
struct BookDocumentRow: View {
  let document: BookDocument
  var thumb = false

  var body: some View {
    HStack(spacing: thumb ? WSTokens.Space.sm : WSTokens.Space.md) {
      Text(document.appendixNumber.map(String.init) ?? "")
        .role(WSTokens.Role.subhead).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
        .frame(minWidth: WSTokens.Space.lg, alignment: .leading)
      if thumb { CoverThumb(document: document) }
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

/// One of the book's shelves whole in a sheet, from its row's heading on the Quran tab or Browse on
/// Explore's, under an inline title, Close at the leading end: the suras and the appendices as rows
/// with their paintings, as the site's Suras and Appendices pages set them, found by number or name
/// in the field under the title; the subjects as cards two to a row on a phone held upright and
/// four on a wide screen (`screenWidth`). At the trailing end the suras' order (the book's, or as
/// revealed) in a menu, or for a kind of subject the list of every topic (`TopicsView`), which is
/// found by name there. A tap closes the sheet and opens what it names. `listed`, from the list
/// button at the heading's end, sets every subject as rows instead, under the same field.
struct BookSheet: View {
  let shelf: BookShelf
  var listed = false
  @Environment(Router.self) private var router
  @Environment(\.dismiss) private var dismiss
  @AppStorage(Preferences.Key.suraOrder) private var order: SuraOrder = .standard
  @State private var query = ""
  /// Every subject, read for the rows of Explore's list.
  @State private var subjects: Loadable<[LibraryAPI.Topic]> = .idle
  private let catalog = Catalog.shared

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
            SuraOrderMenu(order: $order)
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

  /// The suras and the documents are rows with their paintings, opened from the heading or its
  /// list button alike; every subject is cards, or rows where `listed` asks.
  @ViewBuilder private var shown: some View {
    switch shelf {
    case .chapters, .documents: rows
    case .subjects: if listed { rows } else { cards }
    case .topics: cards
    }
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
        rowList(order.ordered(all).filter { Self.finds(query, number: $0.chapterNumber, names: $0.names) }) { chapter in
          Button { go(.sura(chapter.chapterNumber)) } label: { SuraRow(chapter: chapter, thumb: true) }
            .buttonStyle(.plain)
            .contextMenu { SuraMenu(chapter: chapter) }
        }
      }
    case .documents:
      LoadState(state: catalog.documents, retry: catalog.loadDocuments) { documents in
        rowList(documents.filter { Self.finds(query, number: $0.appendixNumber, names: [$0.name, $0.title]) }) { document in
          Button { go(document.route) } label: { BookDocumentRow(document: document, thumb: true) }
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
        case .chapters, .documents:
          // Set as rows (`shown`).
          EmptyView()
        case .subjects:
          TopicGrid(kind: nil, query: query) { go(.topic($0)) }
        case .topics(let kind):
          TopicGrid(kind: kind) { go(.topic($0)) }
        }
      }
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

}

/// The order the suras stand in, on the Quran tab and in their sheet alike, kept on the phone: the
/// book's, or as they were revealed.
enum SuraOrder: String {
  case standard, revelation

  /// The suras in this order; in revelation order, any without one last, in the book's.
  func ordered(_ chapters: [Chapter]) -> [Chapter] {
    guard self == .revelation else { return chapters }
    return chapters.sorted { ($0.revelationOrder ?? .max, $0.chapterNumber) < ($1.revelationOrder ?? .max, $1.chapterNumber) }
  }
}

/// The suras' order as a menu: the arrows that say it sorts, the book's order or as revealed.
/// Before the list in the Chapters heading (`SectionHeader`) and at the end of Explore's chips as a
/// round glass button (`glass`), and plain in the suras' sheet's bar.
struct SuraOrderMenu: View {
  @Binding var order: SuraOrder
  /// Drawn as the round glass button beside it: a menu takes no button style of its own, so
  /// `glassAction` on the menu left it a bare glyph. Its label is a glass button that takes no
  /// tap, as the address menu on a community's page draws its own.
  var glass = false

  var body: some View {
    Group {
      if glass {
        menu {
          Button {} label: { label }
            .labelStyle(.iconOnly)
            .glassAction(size: .regular)
            .buttonBorderShape(.circle)
            .allowsHitTesting(false)
        }
        .menuStyle(.button)
        .buttonStyle(.plain)
      } else {
        menu { label }
      }
    }
    .accessibilityValue(order == .standard ? "Standard" : "Revelation")
  }

  private var label: some View { Label("Order", systemImage: "arrow.up.arrow.down") }

  private func menu<Face: View>(@ViewBuilder _ face: () -> Face) -> some View {
    Menu {
      Picker("Order", selection: $order) {
        Text("Standard Order").tag(SuraOrder.standard)
        Text("Revelation Order").tag(SuraOrder.revelation)
      }
    } label: {
      face()
    }
  }
}
