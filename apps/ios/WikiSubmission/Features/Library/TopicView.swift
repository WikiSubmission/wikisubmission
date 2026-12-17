import SwiftUI
import WSTokens

/// A topic's page, as the site's (`/topics/<slug>`) sets it, one page for a Library topic, a
/// theme and a figure, its title large, as the system sets a page's: its parts as chips pinned under the bar (`RowChips`), a
/// switch opening the part at its top, each only where it holds something, each with its glyph and how much it holds ("Library 332"). Overview: a theme's or a figure's account,
/// as kept, and what the Library teaches where an admin approved an entry, then its passages,
/// each verse on the reader's card, a tap opening its sheet. Library: the
/// statements its works make on it, a card a work under its title, pinned as it scrolls (the way to it), each
/// statement the line that matters with its quotes numbered as notes beneath, each note the way to
/// its place in the work. Works: every work filed under it. Library and Works narrow by kind of
/// work from the toolbar's menu, All by default. The toolbar's list button opens every topic as
/// rows, as Explore's heading does, to go on to another.
struct TopicView: View {
  let slug: String
  @Environment(Router.self) private var router
  @Environment(Player.self) private var player
  @Environment(\.pageMargin) private var margin
  @State private var topic: Loadable<TopicAPI.Topic> = .idle
  @State private var part: TopicAPI.Part = .library
  @State private var kind: String?
  @State private var about: VerseKey?
  @State private var browsing = false
  private let catalog = Catalog.shared

  var body: some View {
    LoadState(state: topic, retry: load) { topic in
      let list = List {
        switch part {
        case .overview:
          overview(topic)
          verses(topic)
        case .library: library(topic)
        case .works: works(topic)
        }
      }
      // Rows as tall as their content and insets; the works' rows keep their reach themselves.
      .environment(\.defaultMinListRowHeight, 0)
      // A new list for each part and kind of work, so a switch opens it at its top.
      .id(Shown(part: part, kind: kind))
      // Every part stands on the page, each group under a header that stays pinned while its card
      // scrolls: a verse under its key, a work's statements under the work.
      list.listStyle(.plain).pageBackground()
      .pinnedBar {
        let parts = topic.parts
        if parts.count > 1 {
          RowChips(choices: parts.map { RowChoice(id: $0, title: $0.title, systemImage: $0.symbol, count: topic.count($0)) }, chosen: part) { p in
            withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { part = p }
          }
          .padding(.vertical, WSTokens.Space.xs)
        }
      }
      .toolbar {
        ToolbarItem(placement: .topBarTrailing) {
          Button("All topics", systemImage: "list.bullet") { browsing = true }
        }
        let kinds = part == .library ? topic.statementKinds : part == .works ? topic.workKinds : []
        if kinds.count > 1 {
          ToolbarItem(placement: .topBarTrailing) {
            Menu {
              Picker("Kind of work", selection: $kind) {
                Text("All \(part == .library ? topic.statements : topic.filed.count)").tag(String?.none)
                ForEach(kinds, id: \.format) { k in
                  Text("\(TopicAPI.title(k.format)) \(k.count)").tag(Optional(k.format))
                }
              }
            } label: {
              Image(systemName: kind == nil ? "line.3.horizontal.decrease.circle" : "line.3.horizontal.decrease.circle.fill")
                .accessibilityLabel("Kind of work")
            }
          }
        }
      }
    }
    .navigationTitle(topic.value?.title ?? "")
    .navigationBarTitleDisplayMode(.large)
    .onChange(of: part) { kind = nil }
    .sheet(item: $about) { key in
      NavigationStack { VerseSheet(key: key) }
    }
    .sheet(isPresented: $browsing) { BookSheet(shelf: .subjects, listed: true).environment(router) }
    .task { if topic.value == nil { await load() } }
  }

  /// What the list shows: a part, and the kind of work it is narrowed to.
  private struct Shown: Hashable {
    let part: TopicAPI.Part
    let kind: String?
  }

  // MARK: The parts

  /// The account, as the search's overview is set but without its label (the part names it), and
  /// the entry under its own heading.
  @ViewBuilder
  private func overview(_ topic: TopicAPI.Topic) -> some View {
    if let account = topic.account {
      OverviewSection(overview: account, labeled: false, open: { about = $0 }, openDocument: { router.show($0) })
    }
    // The entry only where the topic has no account yet: the account is read from the whole
    // library, the entry from its reviewed statements alone.
    if topic.account == nil, let entry = topic.entry {
      Section {
        // The entry alone, set as an account is, with no heading or line on who wrote it: the
        // statements and their quotes stand beside it under Library.
        AiBlocks(blocks: AiBlockText.set(entry.entry))
          .listRowSeparator(.hidden)
          .listRowBackground(WSTokens.Color.page)
          .listRowInsets(EdgeInsets(top: WSTokens.Space.sm, leading: margin, bottom: WSTokens.Space.sm, trailing: margin))
      }
    }
  }

  /// Each passage as search sets one, after the account and the entry: the sura and the range,
  /// then its verses on their cards.
  @ViewBuilder
  private func verses(_ topic: TopicAPI.Topic) -> some View {
    ForEach(topic.passages, id: \.ref) { passage in
      Section {
        ForEach(passage.verses) { verse in
          VerseRow(
            verse: verse, footnotes: [], live: player.current?.id == verse.key.description,
            picked: about == verse.key,
            about: { about = verse.key },
            tap: { about = verse.key }
          )
          .listRowInsets(EdgeInsets(top: WSTokens.Space.xs, leading: margin, bottom: WSTokens.Space.xs, trailing: margin))
          .listRowBackground(WSTokens.Color.page)
          .listRowSeparator(.hidden)
        }
      } header: {
        SectionTitle(text: "\(catalog.chapter(passage.ref.chapter)?.title ?? "Sura \(passage.ref.chapter)") \(passage.ref.label)")
      }
    }
  }

  /// A group a work: the work named in the header, which stays pinned while its card scrolls, as a
  /// verse's key does in the overview, and is the way to it, with a book's author beneath; then
  /// its statements on one card, set apart by hairlines, the card every content surface takes
  /// (`glassSurface`), as the prayer times stand on. A work with no statement to show is left out.
  @ViewBuilder
  private func library(_ topic: TopicAPI.Topic) -> some View {
    ForEach(topic.works.filter { (kind == nil || $0.format == kind) && !$0.positions.isEmpty }) { work in
      Section {
        VStack(alignment: .leading, spacing: 0) {
          ForEach(Array(work.positions.enumerated()), id: \.element.id) { index, position in
            statement(position, of: work)
              .padding(.vertical, WSTokens.Space.md)
              .overlay(alignment: .top) { if index > 0 { Divider() } }
          }
        }
        .padding(.horizontal, WSTokens.Space.md)
        // Its own height for the width, so the list sizes the row to the card: measured otherwise,
        // a row could stand taller than its card, which it centered under a gap from the header.
        .fixedSize(horizontal: false, vertical: true)
        .glassSurface()
        .frame(maxWidth: .infinity, alignment: .top)
        .listRowInsets(EdgeInsets(top: 0, leading: margin, bottom: WSTokens.Space.md, trailing: margin))
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
      } header: {
        Button { router.show(.work(work.slug)) } label: {
          VStack(alignment: .leading, spacing: 2) {
            SectionTitle(text: work.title)
            if work.format == "book", !work.author.isEmpty {
              Text(work.author).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
      }
    }
  }

  /// A statement, the line that matters, in the lead at the regular weight, its quotes marked after
  /// it by number and given beneath as notes, small: each quote with the verses and appendices it
  /// names linked as everywhere else (`AiText`, `CitationLinks`), ending in where it is in the
  /// work, the way there.
  private func statement(_ position: TopicAPI.Position, of work: TopicAPI.Work) -> some View {
    let marks = position.quotes.indices.map { "\($0 + 1)" }.joined(separator: ", ")
    return VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      (Text(position.statement)
        // Held to the statement's last word by a no-break space, so the marks never stand alone
        // on a line of their own, where they read as an empty note.
        + Text("\u{00A0}\(marks)").font(.caption2).baselineOffset(6).foregroundStyle(WSTokens.Color.ink3))
        // The regular weight, as the Android app sets it: the lead's own medium read as bold
        // down a card of statements.
        .role(WSTokens.Role.lead, weight: .regular)
        .foregroundStyle(WSTokens.Color.ink1)
      ForEach(Array(position.quotes.enumerated()), id: \.offset) { i, quote in
        HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.xs) {
          Text("\(i + 1)").role(WSTokens.Role.caption).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
          Text(quote.note(in: work.slug))
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink2)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
    }
    .modifier(CitationLinks(openVerse: { about = $0 }, openDocument: { router.show($0) }))
  }

  /// The works filed under it, a row each, the way to it.
  @ViewBuilder
  private func works(_ topic: TopicAPI.Topic) -> some View {
    Section {
      ForEach(topic.filed.filter { kind == nil || $0.format == kind }) { work in
        Button { router.show(.work(work.slug)) } label: {
          VStack(alignment: .leading, spacing: 2) {
            Text(work.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
            if !work.author.isEmpty {
              Text(work.author).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
            }
          }
          .frame(maxWidth: .infinity, minHeight: WSTokens.Space.hit, alignment: .leading)
          .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .listRowBackground(WSTokens.Color.page)
      }
    }
  }

  private func load() async {
    topic = .loading
    do {
      await catalog.load()
      guard let found = try await TopicAPI.topic(slug: slug) else {
        topic = .failed(String(localized: "There is no such topic."))
        return
      }
      part = found.parts.first ?? .library
      topic = .loaded(found)
    } catch {
      topic = .failed(error.loadMessage)
    }
  }
}

/// A topic's page as the server holds it: the topic, its kind, its kept account and approved
/// entry, its passages, its approved statements with their quotes, and the works filed under it,
/// read as the site reads them (`apps/web/lib/topics.ts`).
enum TopicAPI {
  /// The parts of a topic's page, in the order they stand. The passages are the overview's, after
  /// its account and its entry.
  enum Part: Hashable {
    case overview, library, works
    var title: String {
      switch self {
      case .overview: String(localized: "Overview")
      case .library: String(localized: "Library")
      case .works: String(localized: "Works")
      }
    }
    /// Its glyph on the chip: the overview's as the sparkle an overview carries elsewhere, the
    /// Library's as Search's Library filter.
    var symbol: String {
      switch self {
      case .overview: "sparkles"
      case .library: "books.vertical"
      case .works: "book.closed"
      }
    }
  }

  struct Entry: Decodable, Hashable {
    let entry: String
    let model: String
    let positions: Int
  }

  struct Quote: Hashable {
    let text: String
    let location: String
    let part: Int
    /// The page, where the quote is on one, for the work to open at.
    var page: Int? {
      let m = location.lowercased()
      guard m.hasPrefix("page ") else { return nil }
      return Int(m.dropFirst(5))
    }
    /// The moment, where the quote is in a recording, in seconds.
    var seconds: Int? {
      let parts = location.split(separator: ":").compactMap { Int($0) }
      guard parts.count == 2 || parts.count == 3 else { return nil }
      return parts.count == 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1]
    }
    /// The quote in its marks, unless it opens on one of its own (a verse it cites).
    var quoted: String {
      text.hasPrefix("\u{201C}") || text.hasPrefix("\"") ? text : "\u{201C}\(text)\u{201D}"
    }
    /// The note as it reads: the quote, its verses and appendices linked (`AiText`), then where it
    /// is in the work, the way there, its page or its moment carried in the link.
    func note(in slug: String) -> AttributedString {
      var line = AiText.rendered(quoted)
      var at = AttributedString(place)
      var query = ""
      if let page { query = "?page=\(page)" } else if let seconds { query = "?t=\(seconds)" }
      at.link = URL(string: "\(AiText.scheme)://library/work/\(slug)\(query)")
      at.foregroundColor = WSTokens.Color.accent
      line.append(AttributedString("  "))
      line.append(at)
      return line
    }
    /// Where it is, as its note names it: "Page 4", "Part 3", and a moment in a recording as a time
    /// ("33m 51s", "1h 2m 3s"), which "33:51" is not taken for a verse.
    var place: String {
      if let seconds {
        let (h, m, s) = (seconds / 3600, seconds % 3600 / 60, seconds % 60)
        return h > 0 ? "\(h)h \(m)m \(s)s" : "\(m)m \(s)s"
      }
      if let page { return String(localized: "Page \(page)") }
      return location.isEmpty ? String(localized: "Part \(part)") : location
    }
  }

  struct Position: Hashable, Identifiable {
    let id: String
    let statement: String
    let quotes: [Quote]
  }

  struct Work: Hashable, Identifiable {
    let id: String
    let slug: String
    let title: String
    let format: String
    let author: String
    let positions: [Position]
  }

  /// A work filed under the topic, as Works lists it.
  struct Filed: Decodable, Hashable, Identifiable {
    let id: String
    let slug: String
    let title: String
    let author: String
    let format: String
  }

  struct Passage: Hashable {
    let ref: SearchQuery.Reference
    let verses: [Verse]
  }

  struct Kind: Hashable {
    let format: String
    let count: Int
  }

  struct Topic: Hashable {
    let id: String
    let slug: String
    let title: String
    let account: Overview?
    let entry: Entry?
    let passages: [Passage]
    /// The works the statements come from, his own first, as the site orders them.
    let works: [Work]
    let filed: [Filed]
    var statements: Int { works.reduce(0) { $0 + $1.positions.count } }
    var verseCount: Int { passages.reduce(0) { $0 + $1.verses.count } }
    /// The parts that hold something, in their order.
    var parts: [Part] {
      [
        account != nil || entry != nil || verseCount > 0 ? Part.overview : nil,
        statements > 0 ? .library : nil,
        filed.isEmpty ? nil : .works,
      ].compactMap { $0 }
    }
    /// How much a part holds, told on its chip after its name ("Library 332"); none for the overview.
    func count(_ part: Part) -> Int? {
      switch part {
      case .overview: nil
      case .library: statements
      case .works: filed.count
      }
    }
    var statementKinds: [Kind] {
      TopicAPI.kinds(works.map { ($0.format, $0.positions.count) })
    }
    var workKinds: [Kind] { TopicAPI.kinds(filed.map { ($0.format, 1) }) }
  }

  /// The order kinds of work lead in, as the site's `TOPIC_FORMATS`.
  private static let order = ["book", "document", "recording", "newsletter"]
  private static func rank(_ format: String) -> Int { order.firstIndex(of: format) ?? order.count }

  /// How many each kind holds, in the order kinds lead in.
  static func kinds(_ items: [(String, Int)]) -> [Kind] {
    var counts: [String: Int] = [:]
    for (format, n) in items { counts[format, default: 0] += n }
    return counts.map { Kind(format: $0.key, count: $0.value) }
      .sorted { rank($0.format) == rank($1.format) ? $0.format < $1.format : rank($0.format) < rank($1.format) }
  }

  /// A kind of work as the menu names it.
  static func title(_ format: String) -> String {
    switch format {
    case "book": String(localized: "Books")
    case "document": String(localized: "Appendices")
    case "recording": String(localized: "Recordings")
    case "newsletter": String(localized: "Newsletters")
    case "article": String(localized: "Articles")
    case "scripture": String(localized: "Scripture")
    default: String(localized: "Elsewhere")
    }
  }

  /// A theme's or a figure's slug from its name, as the topics are stored: "The Hereafter" is
  /// `the-hereafter`, "Shu'aib" `shu-aib`.
  static func slug(_ name: String) -> String {
    name.lowercased()
      .map { $0.isLetter || $0.isNumber ? String($0) : "-" }
      .joined()
      .split(separator: "-", omittingEmptySubsequences: true)
      .joined(separator: "-")
  }

  /// The page as `library_topic` answers it, the site's one read: what readers may see, whoever
  /// asks.
  private struct Read: Decodable {
    struct WorkRow: Decodable {
      let id: String
      let slug: String
      let title: String
      let format: String?
      let author: String?
    }
    struct QuoteRow: Decodable {
      let quote: String
      let location: String
      let part: Int
    }
    struct StatementRow: Decodable {
      let id: String
      let statement: String
      let work: WorkRow
      let quotes: [QuoteRow]
    }
    let id: String
    let slug: String
    let title: String
    let entry: Entry?
    let account: Overview?
    let passages: [String]
    let statements: [StatementRow]
    let works: [WorkRow]
  }

  static func topic(slug: String) async throws -> Topic? {
    // No pack carries a topic's page: one opened before is kept and stands in with no
    // connection (`Kept`), a signed-in reader's apart, since theirs may hold a private source.
    let read = try await Kept.read(Read?.self, "library-topic-\(slug)", account: Backend.client.auth.currentSession != nil) {
      try await Backend.client.rpc("library_topic", params: ["p_slug": slug]).execute().data
    }
    guard let read else { return nil }
    // The statements by the work they come from, his own first, then by title as a reader counts.
    var works: [String: Work] = [:]
    var positions: [String: [Position]] = [:]
    for s in read.statements where !s.quotes.isEmpty {
      positions[s.work.id, default: []].append(Position(
        id: s.id, statement: s.statement,
        quotes: s.quotes.map { Quote(text: $0.quote, location: $0.location, part: $0.part) }
      ))
      if works[s.work.id] == nil {
        works[s.work.id] = Work(id: s.work.id, slug: s.work.slug, title: s.work.title,
          format: s.work.format ?? "", author: s.work.author ?? "", positions: [])
      }
    }
    let ordered = works.values.map { w in
      Work(id: w.id, slug: w.slug, title: w.title, format: w.format, author: w.author,
        positions: (positions[w.id] ?? []).sorted { $0.statement < $1.statement })
    }
    .sorted {
      rank($0.format) == rank($1.format)
        ? $0.title.localizedStandardCompare($1.title) == .orderedAscending
        : rank($0.format) < rank($1.format)
    }
    let account = read.account.map { Overview(ok: true, text: $0.text, sources: $0.sources ?? [], useful: true, seal: nil) }
    return Topic(
      id: read.id, slug: read.slug, title: read.title,
      account: account?.text?.isEmpty == false ? account : nil,
      entry: read.entry,
      passages: await passagesOf(read.passages),
      works: ordered,
      filed: read.works.map {
        Filed(id: $0.id, slug: $0.slug, title: $0.title, author: $0.author ?? "", format: $0.format ?? "")
      }
    )
  }

  /// A theme's or a figure's passages, in order, each with its verses in the reader's language.
  private static func passagesOf(_ refs: [String]) async -> [Passage] {
    guard !refs.isEmpty, let parsed = SearchQuery.passages(refs.joined(separator: ", ")) else { return [] }
    let language = await ReaderSettings.shared.primary
    var found: [Passage] = []
    for ref in parsed {
      let verses = (try? await SearchService.passage(ref, in: language)) ?? []
      if !verses.isEmpty { found.append(Passage(ref: ref, verses: verses)) }
    }
    return found
  }
}
