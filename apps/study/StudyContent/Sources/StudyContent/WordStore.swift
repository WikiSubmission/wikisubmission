import Foundation
import StudyKit

/// The Quran's words on the phone. They come as the `quran` offline pack the site serves
/// (docs/Features/offline.md), the same pack the WikiSubmission app keeps, imported whole into
/// this app's own database; every read is then made on the phone. Until a first pack is held
/// there are no words to read, and a read throws.
public struct WordStore: Sendable {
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
  public init(site: URL, file: URL = WordStore.fileURL, transport: Transport = .network) {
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

  private func words(_ filter: String, _ arguments: [ContentDatabase.Value]) async throws -> [StudyWord] {
    let rows = try await reader.rows("select \(Self.columns) from quran_words \(filter) \(Self.order)", arguments)
    return rows.compactMap(Self.word)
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
