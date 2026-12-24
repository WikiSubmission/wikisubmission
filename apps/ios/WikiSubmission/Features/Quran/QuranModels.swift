import Foundation
import Supabase

/// `quran_chapters`, the columns the app reads: its name in every translation, as the site names a
/// sura in the reader's language (`chapterTitleColumn`).
struct Chapter: Decodable, Identifiable, Hashable {
  let chapterNumber: Int
  let verseCount: Int
  let revelationOrder: Int?
  let titleEnglish: String
  let titleArabic: String
  let titleTransliterated: String
  /// The name in each translation that has one (`title_<translation>`).
  var titles: [Translation: String] = [:]
  var id: Int { chapterNumber }

  enum CodingKeys: String, CodingKey {
    case chapterNumber = "chapter_number"
    case verseCount = "verse_count"
    case revelationOrder = "revelation_order"
    case titleEnglish = "title_english"
    case titleArabic = "title_arabic"
    case titleTransliterated = "title_transliterated"
  }

  /// Whether the sura opens with an unnumbered Basmalah, verse 0: every sura but the first, whose
  /// Basmalah is its first verse, and the ninth, which has none.
  var opensWithBasmalah: Bool { chapterNumber != 1 && chapterNumber != 9 }

  /// The name in `translation`, the English where that one has none.
  func title(in translation: Translation) -> String {
    if let title = titles[translation], !title.isEmpty { return title }
    return titleEnglish
  }

  /// The name in the reader's translation, as every sura is named outside the reader too, so a
  /// reader in Turkish meets the Turkish names on the shelves, in search and in the bar.
  @MainActor var title: String { title(in: ReaderSettings.shared.primary) }

  /// Every name it goes by, for a search to match any of them.
  var names: [String] { [titleEnglish, titleTransliterated] + titles.values.filter { !$0.isEmpty } }
}

extension Chapter {
  /// Each translation's title column, read by name, beside the fixed columns.
  private struct TitleKey: CodingKey {
    let stringValue: String
    var intValue: Int? { nil }
    init(stringValue: String) { self.stringValue = stringValue }
    init?(intValue: Int) { nil }
  }

  /// The title columns the app reads, one a translation, in the order a query names them.
  static var titleColumns: String { Translation.allCases.map { "title_\($0.rawValue)" }.joined(separator: ", ") }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    chapterNumber = try c.decode(Int.self, forKey: .chapterNumber)
    verseCount = try c.decode(Int.self, forKey: .verseCount)
    revelationOrder = try c.decodeIfPresent(Int.self, forKey: .revelationOrder)
    titleEnglish = try c.decode(String.self, forKey: .titleEnglish)
    titleArabic = try c.decode(String.self, forKey: .titleArabic)
    titleTransliterated = try c.decode(String.self, forKey: .titleTransliterated)
    // A title missing or null leaves that translation to the English, never the sura unread.
    let named = try decoder.container(keyedBy: TitleKey.self)
    var titles: [Translation: String] = [:]
    for translation in Translation.allCases {
      if let title = try? named.decodeIfPresent(String.self, forKey: TitleKey(stringValue: "title_\(translation.rawValue)")) {
        titles[translation] = title
      }
    }
    self.titles = titles
  }
}

/// A verse as the reader shows it, in the translations asked for.
struct Verse: Identifiable, Hashable {
  let chapterNumber: Int
  let verseNumber: Int
  let arabic: String
  let transliterated: String
  /// The text in each translation asked for, with its footnote marks ("±") kept.
  let texts: [Translation: String]

  var id: String { key.description }
  var key: VerseKey { VerseKey(chapter: chapterNumber, verse: verseNumber) }

  func text(_ translation: Translation) -> String { texts[translation] ?? "" }
  /// The text without its marks, for copying and for a passage set as plain prose.
  func plain(_ translation: Translation) -> String { Marks.plain(text(translation)) }
}

/// A sura as read: its verses, verse 0 first where it has one, its subtitles by verse, and its
/// footnotes under the verse each is kept with, as the site places them when a whole sura is read.
struct SuraText: Hashable {
  let verses: [Verse]
  let subtitles: [Int: String]
  let footnotes: [Int: [String]]

  /// The Basmalah, verse 0, which the sura's head shows, apart from the numbered verses.
  var basmalah: Verse? { verses.first { $0.verseNumber == 0 } }
  var numbered: [Verse] { verses.filter { $0.verseNumber > 0 } }
}

/// The footnote mark and the leading key a stored note carries, as the site strips them
/// (`stripSentinels`, `plainText` in `packages/quran`).
enum Marks {
  static let mark: Character = "±"

  /// Text without its marks.
  static func plain(_ text: String) -> String { text.replacingOccurrences(of: "±", with: "") }

  /// A footnote as stored ("±2:255 The text") without its mark and its key.
  static func note(_ raw: String) -> String {
    var text = raw.trimmingCharacters(in: .whitespaces)
    if text.first == mark { text.removeFirst() }
    // Only a key ("2:255", "45:6-7"), never a first word that happens to hold a colon ("Say:").
    if let space = text.firstIndex(of: " "), text[..<space].wholeMatch(of: /\d{1,3}:\d{1,3}(-\d{1,3})?/) != nil {
      text = String(text[text.index(after: space)...])
    }
    return plain(text).trimmingCharacters(in: .whitespaces)
  }
}

/// A verse's words, as `quran_chapter_words` returns them, verse 0 among them.
struct WordRow: Decodable, Hashable {
  let verseNumber: Int
  let arabic: [String]
  let transliterated: [String]
  let glosses: [String?]
  let roots: [String?]
  let rootGists: [String?]

  enum CodingKeys: String, CodingKey {
    case verseNumber = "verse_number"
    case arabic, transliterated, glosses, roots
    case rootGists = "root_gists"
  }

  struct Word: Hashable, Identifiable {
    let index: Int
    let arabic: String
    let transliterated: String
    let gloss: String?
    let root: String?
    let gist: String?
    var id: Int { index }
  }

  var words: [Word] {
    arabic.indices.map { i in
      Word(
        index: i + 1, arabic: arabic[i],
        transliterated: transliterated[safe: i] ?? "",
        gloss: glosses[safe: i] ?? nil, root: roots[safe: i] ?? nil, gist: rootGists[safe: i] ?? nil
      )
    }
  }
}

/// A reciter, from `quran_reciters` where published.
struct Reciter: Decodable, Identifiable, Hashable {
  let id: String
  let name: String
  let shortName: String?
  let language: String
  /// Still being recorded: some verses have no file yet, and the player says so when it reaches one.
  let inProgress: Bool?
  /// Their picture in the public `quran-reciters` bucket, where one was given on the dashboard.
  let picturePath: String?
  /// The one heard until a reader chooses another, set on the dashboard; one at most.
  let isDefault: Bool?

  var picture: URL? { picturePath.map { Backend.publicURL(bucket: "quran-reciters", path: $0) } }
  var shown: String { (shortName?.isEmpty == false ? shortName : nil) ?? name }
  var isInProgress: Bool { inProgress == true }

  enum CodingKeys: String, CodingKey {
    case id, name, language
    case shortName = "short_name"
    case inProgress = "in_progress"
    case picturePath = "picture_path"
    case isDefault = "is_default"
  }
}

/// What SubmissionAI wrote ahead about a verse (`quran_verse_notes`): its gist, the verses that
/// bear on it, and its topics.
struct VerseNote: Decodable, Hashable {
  let verseId: String
  let gist: String?
  let related: [String]?
  let topics: [String]?

  enum CodingKeys: String, CodingKey {
    case verseId = "verse_id"
    case gist, related, topics
  }
}

/// The Quran's reads, as `packages/quran/src/client.ts` makes them for the web: from the phone's
/// copy of the `quran` pack where it is held (docs/Features/offline.md), else the network.
enum QuranAPI {
  private static var db: SupabaseClient { Backend.client }
  private static let chapterColumns = "chapter_number, verse_count, revelation_order, title_arabic, title_transliterated, \(Chapter.titleColumns)"

  /// The account written ahead for a sura (`sura`, "2") or a document (`document`,
  /// "appendix-19"), which Overview opens the chat on (`accountOverview` in the site's client); nil
  /// where none is written. No pack carries it: one read before is kept and stands in with no
  /// connection (`Kept`), though the chat it opens still needs one.
  static func overview(_ kind: String, _ name: String) async throws -> Overview? {
    let rows = try await Kept.read([Overview].self, "overview-\(kind)-\(name)") {
      try await db.from("quran_overviews")
        .select("text, sources")
        .eq("kind", value: kind).eq("name", value: name)
        .limit(1)
        .execute().data
    }
    guard let row = rows.first, let text = row.text, !text.isEmpty else { return nil }
    return row
  }

  static func chapters() async throws -> [Chapter] {
    if let held = await ContentDatabase.local("quran", {
      try await $0.decode(Chapter.self, table: "quran_chapters", "select \(chapterColumns) from quran_chapters order by chapter_number")
    }) { return held }
    return try await db.from("quran_chapters")
      .select(chapterColumns)
      .order("chapter_number")
      .execute().value
  }

  /// A whole sura in `translations`, the first the primary, with the subtitles and footnotes in it.
  static func sura(_ number: Int, in translations: [Translation]) async throws -> SuraText {
    let primary = translations.first ?? .english
    let columns = Set(translations).map(\.rawValue).joined(separator: ", ")
    if let held = await ContentDatabase.local("quran", { store in
      let at: [ContentDatabase.Value] = [.integer(Int64(number))]
      let rows = try await store.decode([String: AnyJSON].self, table: "quran_verses",
        "select chapter_number, verse_number, arabic, transliterated, \(columns) from quran_verses where chapter_number = ? order by verse_number", at)
      let subtitles = try await store.decode([String: AnyJSON].self, table: "quran_subtitles",
        "select verse_number, \(primary.rawValue) from quran_subtitles where chapter_number = ? order by verse_number", at)
      let footnotes = try await store.decode([String: AnyJSON].self, table: "quran_footnotes",
        "select verse_number, \(primary.rawValue) from quran_footnotes where chapter_number = ? order by verse_number", at)
      return (rows, subtitles, footnotes)
    }), !held.0.isEmpty {
      return assemble(number, translations, rows: held.0, subtitles: held.1, footnotes: held.2)
    }
    async let rows: [[String: AnyJSON]] = db.from("quran_verses")
      .select("chapter_number, verse_number, arabic, transliterated, \(columns)")
      .eq("chapter_number", value: number)
      .order("verse_number")
      .execute().value
    async let subtitles: [[String: AnyJSON]] = db.from("quran_subtitles")
      .select("verse_number, \(primary.rawValue)")
      .eq("chapter_number", value: number)
      .order("verse_number")
      .execute().value
    async let footnotes: [[String: AnyJSON]] = db.from("quran_footnotes")
      .select("verse_number, \(primary.rawValue)")
      .eq("chapter_number", value: number)
      .order("verse_number")
      .execute().value
    return try await assemble(number, translations, rows: rows, subtitles: subtitles, footnotes: footnotes)
  }

  /// A sura's rows, from the store or the network, as the reader holds them.
  private static func assemble(
    _ number: Int, _ translations: [Translation],
    rows: [[String: AnyJSON]], subtitles: [[String: AnyJSON]], footnotes: [[String: AnyJSON]]
  ) -> SuraText {
    let primary = translations.first ?? .english
    let verses = rows.compactMap { row -> Verse? in
      guard let verse = row["verse_number"]?.intValue else { return nil }
      var texts: [Translation: String] = [:]
      for t in translations { texts[t] = row[t.rawValue]?.stringValue ?? "" }
      return Verse(
        chapterNumber: number, verseNumber: verse,
        arabic: row["arabic"]?.stringValue ?? "", transliterated: row["transliterated"]?.stringValue ?? "",
        texts: texts
      )
    }
    var subtitleBy: [Int: String] = [:]
    for row in subtitles {
      guard let v = row["verse_number"]?.intValue, let text = row[primary.rawValue]?.stringValue, !text.isEmpty else { continue }
      subtitleBy[v] = Marks.plain(text)
    }
    var footnoteBy: [Int: [String]] = [:]
    for row in footnotes {
      guard let v = row["verse_number"]?.intValue, let text = row[primary.rawValue]?.stringValue, !text.isEmpty else { continue }
      footnoteBy[v, default: []].append(Marks.note(text))
    }
    return SuraText(verses: verses, subtitles: subtitleBy, footnotes: footnoteBy)
  }

  /// One verse's row in its translations, with its Arabic and transliteration; nil where there is
  /// no such verse.
  static func verse(_ key: VerseKey, in translations: [Translation]) async throws -> [String: AnyJSON]? {
    let columns = (["chapter_number", "verse_number", "arabic", "transliterated"] + translations.map(\.rawValue))
      .joined(separator: ", ")
    if let held = await ContentDatabase.local("quran", {
      try await $0.decode([String: AnyJSON].self, table: "quran_verses",
        "select \(columns) from quran_verses where verse_id = ? limit 1", [.text(key.description)])
    }) { return held.first }
    let rows: [[String: AnyJSON]] = try await db.from("quran_verses")
      .select(columns)
      .eq("verse_id", value: key.description).limit(1)
      .execute().value
    return rows.first
  }

  /// A verse's footnotes in `translation`, each without the mark and key it is stored with.
  static func footnotes(_ key: VerseKey, in translation: Translation) async throws -> [String] {
    let rows: [[String: AnyJSON]]
    if let held = await ContentDatabase.local("quran", {
      try await $0.decode([String: AnyJSON].self, table: "quran_footnotes",
        "select \(translation.rawValue) from quran_footnotes where chapter_number = ? and verse_number = ?",
        [.integer(Int64(key.chapter)), .integer(Int64(key.verse))])
    }) {
      rows = held
    } else {
      rows = try await db.from("quran_footnotes")
        .select(translation.rawValue)
        .eq("chapter_number", value: key.chapter).eq("verse_number", value: key.verse)
        .execute().value
    }
    // Without the mark and key each stored note opens with, which the views set as "*key".
    return rows.compactMap { $0[translation.rawValue]?.stringValue }.map(Marks.note)
  }

  /// The subtitle that stands before a verse in `translation`, without its marks, or nil where none
  /// does.
  static func subtitle(_ key: VerseKey, in translation: Translation) async throws -> String? {
    let rows: [[String: AnyJSON]]
    if let held = await ContentDatabase.local("quran", {
      try await $0.decode([String: AnyJSON].self, table: "quran_subtitles",
        "select \(translation.rawValue) from quran_subtitles where chapter_number = ? and verse_number = ?",
        [.integer(Int64(key.chapter)), .integer(Int64(key.verse))])
    }) {
      rows = held
    } else {
      rows = try await db.from("quran_subtitles")
        .select(translation.rawValue)
        .eq("chapter_number", value: key.chapter).eq("verse_number", value: key.verse)
        .execute().value
    }
    guard let text = rows.first?[translation.rawValue]?.stringValue, !text.isEmpty else { return nil }
    return Marks.plain(text)
  }

  /// The texts of verses by key in `translation`, without their marks.
  static func texts(_ keys: [String], in translation: Translation) async -> [String: String] {
    guard !keys.isEmpty else { return [:] }
    let column = translation.rawValue
    let rows: [[String: AnyJSON]] = (try? await ContentDatabase.read("quran") {
      try await $0.decode([String: AnyJSON].self, table: "quran_verses",
        "select verse_id, \(column) from quran_verses where verse_id in (\(ContentDatabase.marks(keys.count)))", keys.map { .text($0) })
    } network: {
      try await db.from("quran_verses").select("verse_id, \(column)").in("verse_id", values: keys).execute().value
    }) ?? []
    var texts: [String: String] = [:]
    for row in rows {
      if let id = row["verse_id"]?.stringValue, let text = row[column]?.stringValue { texts[id] = Marks.plain(text) }
    }
    return texts
  }

  /// A word of `quran_words` as the store holds it, which `words` gathers by verse.
  private struct HeldWord: Decodable, Sendable {
    let verseNumber: Int
    let arabic: String
    let transliterated: String
    let english: String?
    let rootWord: String?
    let meanings: String?

    enum CodingKeys: String, CodingKey {
      case arabic, transliterated, english, meanings
      case verseNumber = "verse_number"
      case rootWord = "root_word"
    }
  }

  /// The sura's words, verse by verse.
  static func words(_ number: Int, verse: Int? = nil) async throws -> [WordRow] {
    if let held = await ContentDatabase.local("quran", { store in
      var sql = "select verse_number, arabic, transliterated, english, root_word, meanings from quran_words where chapter_number = ?"
      var at: [ContentDatabase.Value] = [.integer(Int64(number))]
      if let verse {
        sql += " and verse_number = ?"
        at.append(.integer(Int64(verse)))
      }
      return try await store.decode(HeldWord.self, table: "quran_words", sql + " order by verse_number, word_index", at)
    }), !held.isEmpty {
      return gathered(held)
    }
    var params: [String: AnyJSON] = ["p_chapter": .integer(number)]
    if let verse { params["p_only_verse"] = .integer(verse) }
    return try await db.rpc("quran_chapter_words", params: params).execute().value
  }

  /// Words gathered by verse as `quran_chapter_words` gathers them: a root without its dash or
  /// blank, and its first two senses, at most 80 letters, as the glance.
  private static func gathered(_ words: [HeldWord]) -> [WordRow] {
    var order: [Int] = []
    var by: [Int: [HeldWord]] = [:]
    for word in words {
      if by[word.verseNumber] == nil { order.append(word.verseNumber) }
      by[word.verseNumber, default: []].append(word)
    }
    return order.map { verse in
      let list = by[verse] ?? []
      return WordRow(
        verseNumber: verse,
        arabic: list.map(\.arabic),
        transliterated: list.map(\.transliterated),
        glosses: list.map(\.english),
        roots: list.map { word in
          let root = (word.rootWord ?? "").trimmingCharacters(in: .whitespaces)
          return root.isEmpty || root == "-" ? nil : root
        },
        rootGists: list.map { word in
          let senses = (word.meanings ?? "").split(separator: ";", omittingEmptySubsequences: false).prefix(2).joined(separator: ";")
          let gist = String(senses.trimmingCharacters(in: .whitespaces).prefix(80))
          return gist.isEmpty ? nil : gist
        }
      )
    }
  }

  static func reciters() async throws -> [Reciter] {
    // A pack downloaded before reciters carried a column lacks it; it is read without it, so the
    // list still answers offline until the pack is refreshed.
    if let held = await ContentDatabase.local("quran", { store in
      func read(_ columns: String) async throws -> [Reciter] {
        try await store.decode(Reciter.self, table: "quran_reciters",
          "select \(columns) from quran_reciters where published = 1 order by position, name")
      }
      let first = "id, name, short_name, language"
      if let all = try? await read("\(first), in_progress, picture_path, is_default") { return all }
      if let some = try? await read("\(first), in_progress") { return some }
      return try await read(first)
    }) { return held }
    return try await db.from("quran_reciters")
      .select("id, name, short_name, language, in_progress, picture_path, is_default")
      .eq("published", value: true)
      .order("position")
      .order("name")
      .execute().value
  }

  static func notes(_ keys: [String]) async throws -> [VerseNote] {
    guard !keys.isEmpty else { return [] }
    if let held = await ContentDatabase.local("quran", {
      try await $0.decode(VerseNote.self, table: "quran_verse_notes",
        "select verse_id, gist, related, topics from quran_verse_notes where verse_id in (\(ContentDatabase.marks(keys.count)))",
        keys.map { .text($0) })
    }) { return held }
    return try await db.from("quran_verse_notes")
      .select("verse_id, gist, related, topics")
      .in("verse_id", values: keys)
      .execute().value
  }

  /// A verse's recitation in the public `quran-audio` bucket (`apps/web/lib/recitations.ts`).
  static func recitation(_ key: VerseKey, reciter: String) -> URL {
    Backend.publicURL(bucket: "quran-audio", path: "\(reciter)/\(key.chapter)-\(key.verse).mp3")
  }

  /// Who recites until the dashboard's default has been read once.
  static let defaultReciter = "english-callum"
}

extension Array {
  subscript(safe index: Int) -> Element? { indices.contains(index) ? self[index] : nil }
}
