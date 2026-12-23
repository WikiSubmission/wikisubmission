import SwiftUI
import WSTokens

/// The Library, held as Apple Books holds its store (docs/Rules/ios.md): the sections as tiles
/// in their tones with how many works each holds, then each section's shelves as rows of works
/// drawn by what they are (`WorkShelf`), the shelf's name the way to the whole of it. Opened on a section (`section`), that section's
/// page alone. The site's Library page (`apps/web/app/library/page.tsx`) is the illustration.
struct LibraryHome: View {
  /// A section to open on, by slug; the whole Library otherwise.
  var section: String?
  /// The section's series to open on, by slug.
  var series: String?
  @Environment(Router.self) private var router
  @State private var catalog: Loadable<LibraryCatalog> = .idle
  /// The Library's search, from the bar's glyph, and the work chosen in it.
  @State private var searching = false
  @State private var found: String?

  var body: some View {
    Group {
      if let section {
        LibrarySectionView(slug: section, series: series)
      } else {
        LoadState(state: catalog, retry: load) { catalog in
          ScrollView {
            // The doors on the page, then each section in turn on the band and the page, as the
            // site's sections alternate.
            VStack(alignment: .leading, spacing: 0) {
              doors(catalog).pageSection(band: false)
              // Eager, never lazy: under the large title a lazy stack's estimated heights moved the
              // scroll as its rows were built, which moved the title and the safe area, which laid
              // the stack out again, without end. The page froze on its loading star, every visit
              // after the first (the catalog arriving while the push still ran). The rows are the
              // shelves' first dozen each, which the eager stack lays out at once.
              ForEach(Array(catalog.sections.filter { held($0, catalog) }.enumerated()), id: \.element.id) { index, section in
                shelves(section, catalog).pageSection(band: index % 2 == 0)
              }
            }
            .padding(.bottom, WSTokens.Space.xl)
            .drawnHead(.shelves, hue: WSTokens.Color.accent)
          }
          .scrollIndicators(.hidden)
        }
        .task { if catalog.value == nil { await load() } }
        // A pull asks for a newer copy of the Library first, so an edit on the site shows.
        .refreshable {
          await Packs.refreshNow()
          await load()
        }
        // A check each time the Library comes into view, and a newer pack read again as it
        // lands, the page standing as it was meanwhile.
        .readsPacks(["library"]) { await load() }
      }
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
    .navigationTitle(section == nil ? "Library" : "")
    .navigationBarTitleDisplayMode(section == nil ? .large : .inline)
    .toolbar {
      if section == nil {
        ToolbarItem(placement: .topBarTrailing) {
          Button("Search the Library", systemImage: "magnifyingglass") { searching = true }
        }
      }
    }
    .sheet(isPresented: $searching, onDismiss: {
      guard let slug = found else { return }
      found = nil
      router.show(.work(slug))
    }) {
      LibrarySearch { slug in
        found = slug
        searching = false
      }
    }
  }

  /// The sections as doors, each with how many works it holds.
  private func doors(_ catalog: LibraryCatalog) -> some View {
    Shelf(size: .tiles) {
      ForEach(catalog.sections.filter { held($0, catalog) }) { section in
        Button { router.show(.library(section: section.shelf.slug)) } label: {
          // The tone alone: the shelves above are the page's drawing, as on the site.
          GeometryTile(tone: section.tone, pattern: .plain) {
            ZStack(alignment: .bottomTrailing) {
              Text(section.shelf.title).role(WSTokens.Role.heading).lineLimit(2)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
              Text("\(count(section, catalog))").role(WSTokens.Role.title).monospacedDigit().lineLimit(1)
            }
          }
        }
        .cardLink()
        .shelfItem(.tiles)
        .accessibilityLabel("\(section.shelf.title), \(count(section, catalog)) works")
      }
    }
  }

  /// A section's shelves as rows: a section with series heads them under its name, each series'
  /// name the way to the whole series; a section without series is one row under its own name,
  /// set as a series' name is, since it is one shelf.
  @ViewBuilder
  private func shelves(_ section: LibrarySection, _ catalog: LibraryCatalog) -> some View {
    if section.series.isEmpty {
      VStack(alignment: .leading, spacing: WSTokens.Space.md) {
        ShelfHeader(title: section.shelf.title) { router.show(.library(section: section.shelf.slug)) }
        WorkShelf(works: catalog.rows[section.shelf.id] ?? [], extras: catalog.extras)
      }
    } else {
      VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
        SectionHeader(title: LocalizedStringKey(section.shelf.title)) { router.show(.library(section: section.shelf.slug)) }
        ForEach(section.series.filter { !(catalog.rows[$0.id] ?? []).isEmpty }) { series in
          VStack(alignment: .leading, spacing: WSTokens.Space.md) {
            ShelfHeader(title: series.title) { router.show(.library(section: section.shelf.slug, series: series.slug)) }
            WorkShelf(works: catalog.rows[series.id] ?? [], extras: catalog.extras)
          }
        }
      }
    }
  }

  private func count(_ section: LibrarySection, _ catalog: LibraryCatalog) -> Int {
    section.leaves.reduce(0) { $0 + (catalog.counts[$1.id] ?? 0) }
  }

  private func held(_ section: LibrarySection, _ catalog: LibraryCatalog) -> Bool { count(section, catalog) > 0 }

  private func load() async {
    if catalog.value == nil { catalog = .loading }
    do {
      catalog = .loaded(try await LibraryCatalog.load())
    } catch {
      if catalog.value == nil { catalog = .failed(error.loadMessage) }
    }
  }
}

/// What the Library's front and Explore's Library rows show, read at once: the sections, their
/// counts, a row of works for each shelf that holds any, and the pictures behind the works that
/// have one.
struct LibraryCatalog {
  let sections: [LibrarySection]
  let counts: [String: Int]
  let rows: [String: [Work]]
  let extras: WorkExtras

  /// How many works a shelf's row shows, as the site's.
  static let row = 12

  /// Every shelf works sit on with its row, section by section, in the Library's order: a
  /// section without series is one shelf, a section with them its series. Sections named in
  /// `leaving` are left out, and with `front` (Explore, as the site's home) the shelves of reduced
  /// visibility, which stand on the Library's own pages alone.
  func shelves(leaving: Set<String> = [], front: Bool = false) -> [(section: LibrarySection, shelf: LibraryShelf, works: [Work])] {
    sections.filter { !leaving.contains($0.shelf.slug) && (!front || $0.shelf.onFront) }.flatMap { section in
      section.leaves.compactMap { leaf in
        if front, !leaf.onFront { return nil }
        guard let works = rows[leaf.id], !works.isEmpty else { return nil }
        return (section, leaf, works)
      }
    }
  }

  static func load() async throws -> LibraryCatalog {
    async let sections = LibraryAPI.sections()
    async let counts = LibraryAPI.counts()
    let (all, held) = try await (sections, counts)
    let leaves = all.flatMap(\.leaves).filter { (held[$0.id] ?? 0) > 0 }
    let rows = await withTaskGroup(of: (String, [Work]).self) { group in
      for leaf in leaves {
        group.addTask { (leaf.id, (try? await LibraryAPI.entries(shelf: leaf, limit: row).rows) ?? []) }
      }
      var result: [String: [Work]] = [:]
      for await (id, works) in group { result[id] = works }
      return result
    }
    // Only a recording has a picture and only an issue lists articles; the rest need nothing more.
    var asked: [String] = []
    for work in rows.values.joined() where work.format == "recording" || work.format == "newsletter" {
      asked.append(work.id)
    }
    // Pictures and contents are extras: a request for them that hangs costs them, not the page.
    let ids = asked
    var extras = (try? await ContentDatabase.answer(within: ContentDatabase.patience) {
      try await LibraryAPI.extras(works: ids)
    }) ?? WorkExtras()
    for section in all {
      for leaf in section.leaves { extras.lines[leaf.id] = section.cardLine(for: leaf) }
    }
    return LibraryCatalog(sections: all, counts: held, rows: rows, extras: extras)
  }
}

/// One section: its series as chips (All first), and the shelf's works as rows in the shelf's
/// own order, fifty at a time.
private struct LibrarySectionView: View {
  let slug: String
  /// The series to open on, by slug; the first otherwise.
  var series: String?
  @Environment(\.pageMargin) private var margin
  @Environment(Router.self) private var router
  @State private var section: Loadable<LibrarySection> = .idle
  @State private var chosen: LibraryShelf?
  @State private var works: [Work] = []
  @State private var page = 1
  @State private var more = false
  @State private var reading = false
  /// The order chosen over the shelf's own: date_desc, date_asc or title; nil for the shelf's.
  @State private var sort: String?
  @State private var query = ""
  /// The words the works shown were found by: those typed, once Return runs them.
  @State private var asked = ""
  @State private var searching = false
  /// One kind of work alone, or one year alone, chosen under Options; nil for every one.
  @State private var kind: String?
  @State private var year: Int?
  /// What the shelf holds to choose by, read as the shelf is chosen.
  @State private var facets: LibraryAPI.Facets?
  /// Whether the section's series are all set off the Library's pages or hold nothing, so it has
  /// nothing to show, as the site's section page says.
  @State private var bare = false

  /// An order a reader may choose: the shelf's own (an empty id) or one over it.
  private struct Order: Identifiable {
    let id: String
    let label: String
  }

  /// The orders, the shelf's own first (`SORT_LABELS` on the site), then the rest.
  private var orders: [Order] {
    let own: String = switch chosen?.sort ?? "title" {
    case "position": String(localized: "By number")
    case "date_asc": String(localized: "Oldest first")
    case "date_desc": String(localized: "Newest first")
    case "custom": String(localized: "Shelf order")
    default: String(localized: "By title")
    }
    let others = [
      Order(id: "date_desc", label: String(localized: "Newest first")),
      Order(id: "date_asc", label: String(localized: "Oldest first")),
      Order(id: "title", label: String(localized: "By title")),
    ].filter { $0.id != chosen?.sort }
    return [Order(id: "", label: own)] + others
  }

  var body: some View {
    LoadState(state: section, retry: load) { section in
      List {
        if !section.series.isEmpty {
          Section {
            ScrollView(.horizontal) {
              // The series as the site's Library bar chooses them (`Segmented`).
              Segmented(
                choices: section.series.map { RowChoice(id: Optional($0.id), title: $0.title) },
                chosen: chosen?.id
              ) { id in
                if let series = section.series.first(where: { $0.id == id }) { choose(series) }
              }
              .padding(.horizontal, margin)
            }
            .scrollIndicators(.hidden)
            // A chip swells as it is pressed; the row's bounds cut it flat at the top and foot.
            .scrollClipDisabled()
            .listRowInsets(EdgeInsets())
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
          }
        }
        Section {
          ForEach(works) { work in
            Button { router.show(.work(work.slug)) } label: { WorkRow(work: work) }
              .buttonStyle(.plain)
              .arrives()
          }
          if more {
            Button("Show more") { Task { await read(section, next: true) } }
              .disabled(reading)
              .glassAction(size: .small)
              .listRowSeparator(.hidden)
          } else if works.isEmpty, !reading {
            EmptyState(bare ? "Nothing here yet." : !asked.isEmpty ? "Nothing here matches." : kind != nil || year != nil ? "Nothing here is of that kind or year." : "Nothing on this shelf yet.")
              .listRowSeparator(.hidden)
              .listRowBackground(Color.clear)
              .listRowInsets(EdgeInsets())
          }
        }
      }
      .listStyle(.plain)
      .pageBackground()
      // A new list for each search, so it opens at its head.
      .id(asked)
      // Found by title or credit, the catalog's own search; the Search tab finds words inside works.
      .barSearch(text: $query, isOpen: $searching, prompt: Text("Find in \(chosen?.title ?? section.shelf.title)"))
      .onSubmit { find(query, in: section) }
      .onChange(of: query) { _, now in if now.isEmpty, !asked.isEmpty { find("", in: section) } }
      .toolbar {
        // The order, the kind and the year behind one door, as the site's shelf tools are: the
        // shelf's own order then the rest; every kind then each the shelf holds, with how many;
        // every year then each, newest first. A kind or year chosen fills the door's glyph.
        if !bare {
          ToolbarItem(placement: .topBarTrailing) {
            Menu {
              Picker("Order", selection: Binding(get: { sort ?? "" }, set: { sort = $0.isEmpty ? nil : $0; Task { await read(section) } })) {
                ForEach(orders) { order in Text(order.label).tag(order.id) }
              }
              if let kinds = facets?.kinds, kinds.count > 1 {
                Picker("Kind", selection: Binding(get: { kind ?? "" }, set: { kind = $0.isEmpty ? nil : $0; Task { await read(section) } })) {
                  Text("Every kind").tag("")
                  ForEach(kinds, id: \.kind) { facet in
                    Text("\(Work.name(ofKind: facet.kind, plural: true)) (\(facet.count))").tag(facet.kind)
                  }
                }
              }
              if let years = facets?.years, years.count > 1 {
                Picker("Year", selection: Binding(get: { year ?? 0 }, set: { year = $0 == 0 ? nil : $0; Task { await read(section) } })) {
                  Text("Every year").tag(0)
                  ForEach(years, id: \.year) { facet in
                    Text("\(String(facet.year)) (\(facet.count))").tag(facet.year)
                  }
                }
              }
            } label: {
              Label("Options", systemImage: kind != nil || year != nil ? "ellipsis.circle.fill" : "ellipsis.circle")
            }
          }
          BarSearchItem(Text("Find in \(chosen?.title ?? section.shelf.title)"), isOpen: $searching)
        }
      }
    }
    .navigationTitle(section.value?.shelf.title ?? "")
    // Inline while the field stands under it: a large title folding above a pinned row stutters as
    // the list scrolls, as Communities' did.
    .navigationBarTitleDisplayMode(searching ? .inline : .large)
    .task { if section.value == nil { await load() } }
    // A check as the shelf comes into view, and a newer Library pack: the shelf shown read
    // again, keeping the series, order and filters chosen.
    .readsPacks(["library"]) { if let section = section.value { await read(section) } }
  }

  private func find(_ words: String, in section: LibrarySection) {
    asked = words
    Task { await read(section) }
  }

  private func choose(_ shelf: LibraryShelf) {
    guard let section = section.value, chosen?.id != shelf.id else { return }
    chosen = shelf
    // A shelf's own order is its own; the one chosen over it, the kind and the year do not carry
    // to the next shelf.
    sort = nil
    kind = nil
    year = nil
    facets = nil
    Task { await read(section) }
  }

  private func load() async {
    section = .loading
    do {
      guard let whole = try await LibraryAPI.sections(listed: false).first(where: { $0.shelf.slug == slug }) else {
        section = .failed(String(localized: "There is no such section."))
        return
      }
      // A series set off the Library's pages, or holding nothing, leaves the section's choice, as
      // the site's section page drops it, unless a link named it. A section left with none has
      // nothing here yet, rather than the series set off.
      let counts = try? await LibraryAPI.counts()
      let kept = whole.series.filter { s in
        s.slug == series || (s.listed && (counts.map { ($0[s.id] ?? 0) > 0 } ?? true))
      }
      bare = !whole.series.isEmpty && kept.isEmpty
      let found = LibrarySection(shelf: whole.shelf, series: kept)
      section = .loaded(found)
      if bare {
        chosen = nil
        works = []
        more = false
        return
      }
      chosen = found.leaves.first { $0.slug == series } ?? found.leaves.first
      await read(found)
    } catch {
      section = .failed(error.loadMessage)
    }
  }

  private func read(_ section: LibrarySection, next: Bool = false) async {
    guard !bare, let shelf = chosen ?? section.leaves.first else { return }
    reading = true
    defer { reading = false }
    let at = next ? page + 1 : 1
    // What there is to choose by, read once with the shelf's first page.
    if facets == nil { facets = try? await LibraryAPI.facets(shelf: shelf) }
    guard let found = try? await LibraryAPI.entries(shelf: shelf, sort: sort, query: asked, kind: kind, year: year, page: at) else { return }
    works = next ? works + found.rows : found.rows
    more = found.more
    page = at
  }
}

/// A work in a list: its title, credit and date, and what it is about where the Library says, up
/// to five lines, since a list has the room a card lacks, so a row says enough to choose by. No glyph for its kind: the shelf and
/// the words say what it is. A topic's Works says there what the work has to do with the topic, whole.
struct WorkRow: View {
  let title: String
  /// Who made it and when; empty where its title says both.
  let line: String
  let about: String
  /// The most lines `about` takes, or every one.
  var most: Int?

  var body: some View {
    HStack(alignment: .top, spacing: WSTokens.Space.md) {
      VStack(alignment: .leading, spacing: 2) {
        Text(title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        if !line.isEmpty {
          Text(line).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3).lineLimit(2)
        }
        if !about.isEmpty {
          Text(about).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2).lineLimit(most)
        }
      }
      Spacer(minLength: 0)
      Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(WSTokens.Color.ink3)
    }
    .padding(.vertical, WSTokens.Space.xs)
    .contentShape(Rectangle())
  }
}

extension WorkRow {
  init(work: Work) {
    self.init(
      title: work.title,
      line: [work.credit, work.date].filter { !$0.isEmpty }.joined(separator: ", "),
      about: work.description ?? "",
      most: 5
    )
  }
}

#Preview { NavigationStack { LibraryHome() }.previewEnvironment() }
