import Foundation
import StudyKit

/// The Quran on the phone: its suras, verses and words. They come as the `quran` offline pack the
/// site serves (docs/Features/offline.md), the same pack the WikiSubmission app keeps, imported
/// whole into this app's own database; every read is then made on the phone. Until a first pack
/// is held there is nothing to read, and a read throws.
public struct QuranStore: Sendable {
  /// How the site is asked, so a test answers in its place.
  public struct Transport: Sendable {
    public var data: @Sendable (URLRequest) async throws -> (Data, URLResponse)
    public var download: @Sendable (URL) async throws -> (URL, URLResponse)

    public init(
      data: @escaping @Sendable (URLRequest) async throws -> (Data, URLResponse),
      download: @escaping @Sendable (URL) async throws -> (URL, URLResponse)
    ) {
      self.data = data
      self.download = download
    }

    public static let network = Transport(
      data: { try await URLSession.shared.data(for: $0) },
      download: { try await URLSession.shared.download(from: $0) }
    )
  }

  /// What a check found.
  public enum Check: Equatable, Sendable {
    /// The copy held is the site's current one.
    case current
    /// A newer copy was fetched and has replaced the one held.
    case taken(version: String)
  }

  public struct Failure: Error, CustomStringConvertible, Sendable {
    public let description: String
  }

  /// The one pack this app keeps.
  static let pack = "quran"

  public static var fileURL: URL {
    URL.applicationSupportDirectory.appending(path: "QuranStudy/content.sqlite")
  }

  private let site: URL
  private let transport: Transport
  // Two connections over one file, as the WikiSubmission app has: an import never holds a read up.
  private let reader: ContentDatabase
  private let writer: ContentDatabase

  /// `site` is the site's origin, where the manifest and the pack are asked for.
  public init(site: URL, file: URL = QuranStore.fileURL, transport: Transport = .network) {
    self.site = site
    self.transport = transport
    reader = ContentDatabase(at: file)
    writer = ContentDatabase(at: file)
  }

  // MARK: Keeping the copy current

  private struct Manifest: Decodable {
    let format: Int
    let packs: [Entry]
  }

  private struct Entry: Decodable {
    let id: String
    let version: String
    /// Relative to the site, carrying the version, so its answer never changes.
    let path: String
  }

  /// The version of the copy held, or nil where none is yet.
  public func version() async -> String? {
    (try? await reader.versions())?[Self.pack]
  }

  /// One check: reads the site's manifest and, where its version of the pack is not the one held,
  /// fetches that pack and imports it whole. The import is one transaction, so a failed or
  /// refused pack leaves the copy held as it was. The pack's address must stay on the site: a
  /// manifest that names another host or scheme is refused.
  @discardableResult
  public func sync() async throws -> Check {
    var request = URLRequest(url: site.appending(path: "api/packs"))
    request.cachePolicy = .reloadIgnoringLocalCacheData
    let (data, response) = try await transport.data(request)
    guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
    guard let manifest = try? JSONDecoder().decode(Manifest.self, from: data), manifest.format == PackContract.format else {
      throw Failure(description: "packs: a manifest this app does not read")
    }
    guard let entry = manifest.packs.first(where: { $0.id == Self.pack }) else {
      throw Failure(description: "packs: the manifest lists no \(Self.pack) pack")
    }
    if try await writer.versions()[Self.pack] == entry.version { return .current }

    guard let url = URL(string: entry.path, relativeTo: site)?.absoluteURL,
      url.scheme == site.scheme, url.host() == site.host(), url.port == site.port
    else { throw URLError(.badURL) }
    let (file, answer) = try await transport.download(url)
    defer { try? FileManager.default.removeItem(at: file) }
    guard (answer as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
    try await writer.importPack(at: file, id: Self.pack, version: entry.version)
    await reader.forget()
    return .taken(version: entry.version)
  }

  // MARK: Reading

  private static let columns = "chapter_number, verse_number, word_index, arabic, transliterated, english, root_word"
  private static let order = "order by chapter_number, verse_number, word_index"

  /// Every word of a sura, in order, its opening's among them (verse 0).
  public func words(in chapter: Int) async throws -> [StudyWord] {
    try await words("where chapter_number = ?", [.integer(Int64(chapter))])
  }

  /// The words of the verses a person chose.
  public func words(in passage: Passage) async throws -> [StudyWord] {
    try await words(
      "where chapter_number = ? and verse_number between ? and ?",
      [.integer(Int64(passage.chapter)), .integer(Int64(passage.verses.lowerBound)), .integer(Int64(passage.verses.upperBound))]
    )
  }

  /// Every word of the Quran from a root, in the Quran's order. The root is given as the words
  /// carry it (`StudyWord.root`).
  public func words(root: String) async throws -> [StudyWord] {
    try await words("where trim(root_word) = ?", [.text(root.trimmingCharacters(in: .whitespacesAndNewlines))])
  }

  /// Every root of the Quran's words, the most used first, each with how many words come from
  /// it and the meaning most of them are given (`StudyRoot.tallied`). One pass over the words.
  public func roots() async throws -> [StudyRoot] {
    let rows = try await reader.rows(
      """
      select trim(root_word) as root, english, count(*) as uses from quran_words
      where root_word is not null and trim(root_word) not in ('', '-')
      group by trim(root_word), english
      """)
    return StudyRoot.tallied(
      rows.compactMap { row in
        guard let root = Self.root(row["root"]?.string), let uses = row["uses"]?.int else { return nil }
        return (root: root, gloss: row["english"]?.string ?? "", uses: uses)
      })
  }

  /// The words at the addresses given, in the Quran's order, as the words a person starred are
  /// read. An address the copy has no word at is left out. Asked a few hundred at a time, so no
  /// one statement outgrows what SQLite binds.
  public func words(at keys: some Collection<WordKey>) async throws -> [StudyWord] {
    let ordered = Set(keys).sorted()
    var found: [StudyWord] = []
    for start in stride(from: 0, to: ordered.count, by: Self.asked) {
      let part = ordered[start..<min(start + Self.asked, ordered.count)]
      let places = Array(repeating: "(?, ?, ?)", count: part.count).joined(separator: ", ")
      found += try await words(
        "where (chapter_number, verse_number, word_index) in (values \(places))",
        part.flatMap { [.integer(Int64($0.chapter)), .integer(Int64($0.verse)), .integer(Int64($0.index))] }
      )
    }
    return found
  }

  /// How many addresses one statement asks for.
  static let asked = 300

  private func words(_ filter: String, _ arguments: [ContentDatabase.Value]) async throws -> [StudyWord] {
    let rows = try await reader.rows("select \(Self.columns) from quran_words \(filter) \(Self.order)", arguments)
    return rows.compactMap(Self.word)
  }

  /// Every sura, in order, with its count of numbered verses and its names.
  public func chapters() async throws -> [StudyChapter] {
    let rows = try await reader.rows(
      "select chapter_number, verse_count, title_arabic, title_transliterated, title_english from quran_chapters order by chapter_number")
    return rows.compactMap(Self.chapter)
  }

  /// The verses a person chose, in order, each with the subtitle over it and the footnote under
  /// it where it has them. A passage that starts at 0 takes the sura's opening too.
  public func verses(in passage: Passage) async throws -> [StudyVerse] {
    let range: [ContentDatabase.Value] = [
      .integer(Int64(passage.chapter)), .integer(Int64(passage.verses.lowerBound)), .integer(Int64(passage.verses.upperBound)),
    ]
    let filter = "where chapter_number = ? and verse_number between ? and ?"
    let rows = try await reader.rows(
      "select chapter_number, verse_number, arabic, transliterated, english from quran_verses \(filter) order by verse_number", range)
    // A table with no rows is kept with no columns, so a read of it fails: no subtitle or footnote
    // anywhere is then what it means, and the verses still read.
    let subtitles = await notes(from: "quran_subtitles", filter, range)
    let footnotes = await notes(from: "quran_footnotes", filter, range)
    return rows.compactMap { row in
      guard var verse = Self.verse(row) else { return nil }
      verse.subtitle = subtitles[verse.ref.verse]
      verse.footnote = footnotes[verse.ref.verse]
      return verse
    }
  }

  /// The verses at the addresses given, in the Quran's order, as the verses a person bookmarked
  /// are read: their text alone, with no subtitle or footnote. An address the copy has no verse
  /// at is left out.
  public func verses(at refs: some Collection<VerseRef>) async throws -> [StudyVerse] {
    let ordered = Set(refs).sorted()
    var found: [StudyVerse] = []
    for start in stride(from: 0, to: ordered.count, by: Self.asked) {
      let part = ordered[start..<min(start + Self.asked, ordered.count)]
      let places = Array(repeating: "(?, ?)", count: part.count).joined(separator: ", ")
      let rows = try await reader.rows(
        "select chapter_number, verse_number, arabic, transliterated, english from quran_verses "
          + "where (chapter_number, verse_number) in (values \(places)) order by chapter_number, verse_number",
        part.flatMap { [.integer(Int64($0.chapter)), .integer(Int64($0.verse))] }
      )
      found += rows.compactMap(Self.verse)
    }
    return found
  }

  /// A table's English text by verse number, for the verses the filter takes.
  private func notes(from table: String, _ filter: String, _ range: [ContentDatabase.Value]) async -> [Int: String] {
    guard let rows = try? await reader.rows("select verse_number, english from \(table) \(filter)", range) else { return [:] }
    var notes: [Int: String] = [:]
    for row in rows {
      if let verse = row["verse_number"]?.int, let text = row["english"]?.string, !text.isEmpty { notes[verse] = text }
    }
    return notes
  }

  /// A row of `quran_chapters` as a sura to choose, or nil for a row without its number.
  static func chapter(_ row: [String: ContentDatabase.Value]) -> StudyChapter? {
    guard let number = row["chapter_number"]?.int else { return nil }
    return StudyChapter(
      number: number,
      verses: row["verse_count"]?.int ?? 0,
      arabic: row["title_arabic"]?.string ?? "",
      transliteration: row["title_transliterated"]?.string ?? "",
      english: row["title_english"]?.string ?? ""
    )
  }

  /// A row of `quran_verses` as a verse to read, or nil for a row without a place or its Arabic.
  static func verse(_ row: [String: ContentDatabase.Value]) -> StudyVerse? {
    guard let chapter = row["chapter_number"]?.int, let number = row["verse_number"]?.int, let arabic = row["arabic"]?.string
    else { return nil }
    return StudyVerse(
      ref: VerseRef(chapter: chapter, verse: number),
      arabic: arabic,
      transliteration: row["transliterated"]?.string ?? "",
      english: row["english"]?.string ?? ""
    )
  }

  /// A row of `quran_words` as a word to study, or nil for a row without a place or an Arabic form.
  static func word(_ row: [String: ContentDatabase.Value]) -> StudyWord? {
    guard let chapter = row["chapter_number"]?.int, let verse = row["verse_number"]?.int,
      let index = row["word_index"]?.int, let arabic = row["arabic"]?.string
    else { return nil }
    return StudyWord(
      key: WordKey(chapter: chapter, verse: verse, index: index),
      arabic: arabic,
      transliteration: row["transliterated"]?.string ?? "",
      gloss: row["english"]?.string ?? "",
      root: root(row["root_word"]?.string)
    )
  }

  /// A word's root, or nil where the table marks none with a dash or leaves it empty.
  static func root(_ text: String?) -> String? {
    guard let root = text?.trimmingCharacters(in: .whitespacesAndNewlines), !root.isEmpty, root != "-" else { return nil }
    return root
  }
}
