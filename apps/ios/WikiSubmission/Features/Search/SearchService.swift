import Foundation
import Supabase

/// One match of a text search, as `search_quran` returns it.
struct Hit: Decodable, Hashable, Identifiable {
  let chapterNumber: Int
  let verseNumber: Int
  let body: String
  let score: Double
  let total: Int

  var key: VerseKey { VerseKey(chapter: chapterNumber, verse: verseNumber) }
  var id: String { key.description }

  enum CodingKeys: String, CodingKey {
    case chapterNumber = "chapter_number"
    case verseNumber = "verse_number"
    case body, score, total
  }
}

/// One match in the introduction or an appendix, as `search_quran_documents` returns it.
struct DocumentHit: Decodable, Hashable, Identifiable {
  let document: String
  let appendixNumber: Int?
  let title: String
  let block: Int
  let page: String?
  let body: String
  let total: Int

  var id: String { "\(document)-\(block)" }

  /// Where it is on the site: the introduction or the appendix, at its block.
  var url: URL {
    let path = appendixNumber.map { "quran/appendices/\($0)" } ?? "quran/introduction"
    return AppConfig.siteURL.appending(path: path).appending(queryItems: [.init(name: "block", value: "\(block)")])
  }

  enum CodingKeys: String, CodingKey {
    case document, title, block, page, body, total
    case appendixNumber = "appendix_number"
  }
}

/// The sets a text search finds, as the site's filter row names them.
enum Segment: String, CaseIterable, Identifiable {
  case best, verses, subtitles, footnotes, documents
  var id: Self { self }

  var label: String {
    switch self {
    case .best: "Best matches"
    case .verses: "Verses"
    case .subtitles: "Subtitles"
    case .footnotes: "Footnotes"
    case .documents: "Appendices"
    }
  }
}

/// What a text search found: each set, its full count, and the suras the query names.
struct SearchResults: Hashable {
  var words: [String]
  var verses: [Hit] = []
  var subtitles: [Hit] = []
  var footnotes: [Hit] = []
  var documents: [DocumentHit] = []
  var suras: [Chapter] = []

  func count(_ segment: Segment) -> Int {
    switch segment {
    case .best: suras.count
    case .verses: verses.first?.total ?? 0
    case .subtitles: subtitles.first?.total ?? 0
    case .footnotes: footnotes.first?.total ?? 0
    case .documents: documents.first?.total ?? 0
    }
  }

  func shown(_ segment: Segment) -> Int {
    switch segment {
    case .best: suras.count
    case .verses: verses.count
    case .subtitles: subtitles.count
    case .footnotes: footnotes.count
    case .documents: documents.count
    }
  }

  var isEmpty: Bool { Segment.allCases.allSatisfy { count($0) == 0 } }
}

/// One place inside a document the ranked search found (`SearchPlace`): a verse, a minute of a
/// recording, a page of an issue, with a window of its text, the words matched between the marks.
struct RankedPlace: Decodable, Hashable, Identifiable {
  let id: String
  let at: AssistantClient.Source
  let locator: String
  let text: String
}

/// A document the ranked search found (`SearchHit`), ranked by how well its best places answer
/// the query: its library source and the Library section its work is shelved under, its title,
/// who wrote it where that matters, and its places.
struct RankedHit: Decodable, Hashable, Identifiable {
  let source: String
  let section: String?
  let title: String
  let credit: String?
  let url: URL?
  let score: Double
  let places: [RankedPlace]

  var id: String { "\(source) \(title) \(places.first?.id ?? "")" }

  /// The body of material it belongs to among everything's results: its Library section, with
  /// the Quran's introduction and appendices apart from its verses, since the Quran is the
  /// verses and the appendices explain them (`byScope` on the site).
  var body: String { source == "appendices" ? RankedHit.appendices : (section ?? RankedHit.elsewhere) }

  static let appendices = "appendices"
  static let elsewhere = "other"

  /// How it is set, as its source is where it lives (`ResultKind`).
  enum Kind { case verse, footnote, document, recording, issue, book, post }

  var kind: Kind {
    guard let first = places.first else { return .post }
    switch first.at.kind {
    case "verse": return first.at.note == true || SearchQuery.versePreview(first.text).note ? .footnote : .verse
    case "appendix", "introduction": return .document
    default:
      switch first.at.from {
      case "recording": return .recording
      case "newsletter": return .issue
      case "book": return .book
      default: return .post
      }
    }
  }

  /// A body's name as its filter says it.
  @MainActor
  static func title(of body: String) -> String {
    switch body {
    case appendices: String(localized: "Appendices")
    case elsewhere: String(localized: "Elsewhere")
    default: Scopes.shared.scope(body).label
    }
  }

  /// How near Scripture's best must come to the closest result for Scripture to lead the bodies:
  /// the site's `SCRIPTURE_LEADS_WITHIN` (the shared search contract), which says why.
  static let scriptureLeadsWithin = 0.75

  /// Hits gathered by body, the body with the best hit first, but Scripture first where its best
  /// comes within `scriptureLeadsWithin` of the closest, and the appendices never ahead of
  /// Scripture: they explain its verses, so they follow it wherever both answered (`byScope`).
  static func byBody(_ hits: [RankedHit]) -> [(body: String, hits: [RankedHit])] {
    var order: [String] = []
    var groups: [String: [RankedHit]] = [:]
    for hit in hits {
      if groups[hit.body] == nil { order.append(hit.body) }
      groups[hit.body, default: []].append(hit)
    }
    let lead = { (group: (body: String, hits: [RankedHit])) -> Double in
      let best = group.hits.map(\.score).max() ?? 0
      return group.body == "scripture" ? best / scriptureLeadsWithin : best
    }
    var sorted = order.map { (body: $0, hits: groups[$0] ?? []) }.sorted { lead($0) > lead($1) }
    if let at = sorted.firstIndex(where: { $0.body == appendices }),
      let quran = sorted.firstIndex(where: { $0.body == "scripture" }), at < quran {
      let moved = sorted.remove(at: at)
      sorted.insert(moved, at: quran)
    }
    return sorted
  }

  /// A scope's closest results as one list, as `byBody` orders the bodies: a verse leads where it
  /// comes within `scriptureLeadsWithin` of the closest, and no appendix stands ahead of the first
  /// verse, since the appendices explain the verses (the site's `scopeOrder`).
  static func inScope(_ hits: [RankedHit]) -> [RankedHit] {
    let lead = { (hit: RankedHit) in hit.body == "scripture" ? hit.score / scriptureLeadsWithin : hit.score }
    var sorted = hits.sorted { lead($0) > lead($1) }
    guard let verse = sorted.firstIndex(where: { $0.body == "scripture" }), verse > 0 else { return sorted }
    let first = sorted[verse]
    let ahead = sorted[..<verse].filter { $0.body == appendices }
    guard !ahead.isEmpty else { return sorted }
    sorted.removeAll { hit in ahead.contains(hit) }
    let after = (sorted.firstIndex(of: first) ?? 0) + 1
    sorted.insert(contentsOf: ahead, at: after)
    return sorted
  }
}

/// The searches Search kept on this phone before history kept them (`History`), read once to be
/// taken into it and then gone, so nobody loses theirs.
enum RecentSearches {
  struct Entry: Codable, Hashable, Sendable {
    let query: String
    let at: Date
  }

  static let key = Preferences.Key.recentSearches

  /// Every search kept, the latest first, in either form they were kept in, then cleared.
  static func takeAll() -> [Entry] {
    let defaults = UserDefaults.standard
    defer { defaults.removeObject(forKey: key) }
    if let data = defaults.data(forKey: key), let list = try? JSONDecoder().decode([Entry].self, from: data) {
      return list
    }
    // Searches kept as bare words, before each carried its time: a second apart from now.
    if let words = defaults.stringArray(forKey: key) {
      let now = Date.now
      return words.enumerated().map { Entry(query: $0.element, at: now.addingTimeInterval(-Double($0.offset))) }
    }
    return []
  }
}

/// The AI overview of a query, from the ai service's `overview` task.
struct Overview: Decodable, Hashable {
  let ok: Bool?
  let text: String?
  let sources: [AssistantClient.Source]?
  let useful: Bool?
  let seal: String?
  /// The seal with the sources as the service wrote them, which a follow-up hands back.
  var sealed: AssistantClient.Sealed?

  enum CodingKeys: String, CodingKey { case ok, text, sources, useful, seal }

  /// The overview as the chat opens on it, the answer to `question`.
  func opening(_ question: String) -> AssistantClient.Opening {
    .init(question: question, text: text ?? "", sources: sources ?? [], sealed: sealed)
  }
}

/// The search's reads, as the site makes them (`createQuran().search`, `lib/ai.ts`).
enum SearchService {
  /// Every set at once, `rows` of each, in the primary language, narrowed to a sura when `sura`:
  /// over the phone's copy of the `quran` pack where it is held (`LocalSearch`), else the server.
  @MainActor
  static func search(_ query: String, in translation: Translation, rows: Int = 100, sura: Int? = nil) async throws -> SearchResults {
    let words = SearchQuery.words(query)
    // The results mark and cut around the words without their quotes, which the search reads.
    var results = SearchResults(words: SearchQuery.shown(words))
    guard !words.isEmpty else { return results }
    let phrase = words.joined(separator: " ")
    if sura == nil {
      results.suras = (Catalog.shared.chapters.value ?? []).filter {
        $0.names.contains { $0.localizedStandardContains(phrase) }
      }
    }
    if await ContentDatabase.holds("quran") {
      do {
        let local = LocalSearch.shared, column = translation.rawValue
        async let verses = local.segment("quran_verses", column: column, words: words, phrase: phrase, chapter: sura, rows: rows)
        async let subtitles = local.segment("quran_subtitles", column: column, words: words, phrase: phrase, chapter: sura, rows: rows)
        async let footnotes = local.segment("quran_footnotes", column: column, words: words, phrase: phrase, chapter: sura, rows: rows)
        async let documents = sura == nil ? local.documents(words: words, rows: rows) : []
        results.verses = try await verses.map { $0.cleaned }
        results.subtitles = try await subtitles.map { $0.cleaned }
        results.footnotes = try await footnotes.map { $0.cleaned }
        results.documents = try await documents
        return results
      } catch {
        // The store could not answer; the server does.
      }
    }
    func segment(_ name: String) async throws -> [Hit] {
      var params: [String: AnyJSON] = [
        "p_words": .array(words.map(AnyJSON.string)), "p_phrase": .string(phrase),
        "p_translation": .string(translation.rawValue), "p_segment": .string(name), "p_max_rows": .integer(rows),
      ]
      if let sura { params["p_only_chapter"] = .integer(sura) }
      return try await Backend.client.rpc("search_quran", params: params).execute().value
    }
    async let verses = segment("verses")
    async let subtitles = segment("subtitles")
    async let footnotes = segment("footnotes")
    async let documents: [DocumentHit] = sura == nil
      ? Backend.client.rpc("search_quran_documents", params: [
          "p_words": AnyJSON.array(words.map(AnyJSON.string)), "p_phrase": .string(phrase), "p_max_rows": .integer(rows),
        ]).execute().value
      : []
    results.verses = try await verses.map { $0.cleaned }
    results.subtitles = try await subtitles.map { $0.cleaned }
    results.footnotes = try await footnotes.map { $0.cleaned }
    results.documents = try await documents
    return results
  }

  /// The overview of a query in a scope, where the service judges it worth showing; nil
  /// otherwise or when it cannot.
  static func overview(_ query: String, in scope: String) async -> Overview? {
    guard let (data, status) = try? await ask(task: "overview", query: [.init(name: "q", value: query), .init(name: "scope", value: scope)]),
      status == 200,
      var overview = try? JSONDecoder().decode(Overview.self, from: data),
      overview.useful == true, overview.text?.isEmpty == false
    else { return nil }
    if let seal = overview.seal, let sources = AssistantClient.rawArray("sources", in: String(decoding: data, as: UTF8.self)) {
      overview.sealed = .init(seal: seal, sources: sources)
    }
    return overview
  }

  /// The ranked search, the site's `searchEverything` (`lib/ai.ts`): the ai service's `search`
  /// task over the library in `scope`, by meaning and by words, `count` documents at most where
  /// given, else the service's own bound (the best few of each source under Everything).
  static func ranked(_ query: String, in scope: String, count: Int? = nil) async throws -> [RankedHit] {
    struct Body: Decodable {
      let ok: Bool
      let hits: [RankedHit]?
    }
    var items: [URLQueryItem] = [.init(name: "q", value: query), .init(name: "scope", value: scope)]
    if let count { items.append(.init(name: "n", value: "\(count)")) }
    let (data, status) = try await ask(task: "search", query: items)
    guard status == 200, let body = try? JSONDecoder().decode(Body.self, from: data), body.ok else {
      throw URLError(.badServerResponse)
    }
    return body.hits ?? []
  }

  /// One GET of the ai service, with the session's token for its allowance or the anon key.
  private static func ask(task: String, query: [URLQueryItem]) async throws -> (Data, Int) {
    try AIConsent.requirePermission()
    var components = URLComponents(url: AppConfig.aiURL, resolvingAgainstBaseURL: false)!
    components.queryItems = [.init(name: "task", value: task)] + query
    guard let url = components.url else { throw URLError(.badURL) }
    var request = URLRequest(url: url)
    let token = (try? await Backend.client.auth.session.accessToken) ?? AppConfig.supabaseAnonKey
    request.setValue("Bearer \(token)", forHTTPHeaderField: "authorization")
    request.setValue(AppConfig.supabaseAnonKey, forHTTPHeaderField: "apikey")
    try AIConsent.requirePermission()
    let (data, response) = try await URLSession.shared.data(for: request)
    return (data, (response as? HTTPURLResponse)?.statusCode ?? 0)
  }

  /// Verses by reference, for a passage set, in the primary language.
  /// Verses by their keys, in the order asked, in one translation: the widget's pool
  /// (`VerseWidgetShare`). From the phone's copy of the Quran pack where it is held, else the
  /// network, in one read either way.
  static func verses(_ keys: [VerseKey], in translation: Translation) async throws -> [Verse] {
    guard !keys.isEmpty else { return [] }
    let columns = "chapter_number, verse_number, arabic, transliterated, \(translation.rawValue)"
    let rows: [[String: AnyJSON]]
    if let held = await ContentDatabase.local("quran", {
      let clause = keys.map { _ in "(chapter_number = ? and verse_number = ?)" }.joined(separator: " or ")
      let arguments: [ContentDatabase.Value] = keys.flatMap { [.integer(Int64($0.chapter)), .integer(Int64($0.verse))] }
      return try await $0.decode([String: AnyJSON].self, table: "quran_verses", "select \(columns) from quran_verses where \(clause)", arguments)
    }) {
      rows = held
    } else {
      let filter = keys.map { "and(chapter_number.eq.\($0.chapter),verse_number.eq.\($0.verse))" }.joined(separator: ",")
      rows = try await Backend.client.from("quran_verses").select(columns).or(filter).execute().value
    }
    let found = rows.compactMap { row -> Verse? in
      guard let c = row["chapter_number"]?.intValue, let v = row["verse_number"]?.intValue else { return nil }
      return Verse(
        chapterNumber: c, verseNumber: v,
        arabic: row["arabic"]?.stringValue ?? "", transliterated: row["transliterated"]?.stringValue ?? "",
        texts: [translation: row[translation.rawValue]?.stringValue ?? ""]
      )
    }
    return keys.compactMap { key in found.first { $0.key == key } }
  }

  static func passage(_ ref: SearchQuery.Reference, in translation: Translation) async throws -> [Verse] {
    let columns = "chapter_number, verse_number, arabic, transliterated, \(translation.rawValue)"
    let rows: [[String: AnyJSON]]
    if let held = await ContentDatabase.local("quran", {
      try await $0.decode([String: AnyJSON].self, table: "quran_verses",
        "select \(columns) from quran_verses where chapter_number = ? and verse_number between ? and ? order by verse_number",
        [.integer(Int64(ref.chapter)), .integer(Int64(ref.first)), .integer(Int64(ref.last))])
    }) {
      rows = held
    } else {
      rows = try await Backend.client.from("quran_verses")
        .select(columns)
        .eq("chapter_number", value: ref.chapter)
        .gte("verse_number", value: ref.first).lte("verse_number", value: ref.last)
        .order("verse_number")
        .execute().value
    }
    return rows.compactMap { row in
      guard let v = row["verse_number"]?.intValue else { return nil }
      return Verse(
        chapterNumber: ref.chapter, verseNumber: v,
        arabic: row["arabic"]?.stringValue ?? "", transliterated: row["transliterated"]?.stringValue ?? "",
        texts: [translation: row[translation.rawValue]?.stringValue ?? ""]
      )
    }
  }
}

private extension Hit {
  /// The body without its marks or a footnote's leading key, as the site shows a hit.
  var cleaned: Hit {
    Hit(chapterNumber: chapterNumber, verseNumber: verseNumber, body: Marks.note(body), score: score, total: total)
  }
}
