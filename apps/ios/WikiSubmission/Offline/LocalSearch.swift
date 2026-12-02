import Foundation

/// The Quran's word search over the phone's copy of the `quran` pack, as `search_quran` and
/// `search_quran_documents` make it on the server: the text folded as `search_fold` folds it
/// (lowercase, curly quotes straight, the dotted and dotless i as i), every word must appear, a
/// word in quotes as a whole word (one opening with a quote begins a word of the text, one closing
/// with a quote ends one), a verse scores 100 for holding the whole phrase and 10 for each
/// whole-word match of a word longer than a letter, and the verses come the best first, then in
/// the book's order. The documents come in reading order. A table's folded text is kept after
/// the first search, until the pack changes.
actor LocalSearch {
  static let shared = LocalSearch()

  private struct Line {
    let chapter: Int
    let verse: Int
    let body: String
    let folded: String
  }

  private struct Block {
    let document: String
    let appendixNumber: Int?
    let title: String
    let position: Int
    /// As the database keeps it, text, as `DocumentHit.page` is.
    let page: String?
    let body: String
    let folded: String
  }

  private var version: String?
  private var lines: [String: [Line]] = [:]
  private var blocks: [Block]?

  /// One set (`quran_verses`, `quran_subtitles`, `quran_footnotes`) in one language.
  func segment(_ table: String, column: String, words: [String], phrase: String, chapter: Int?, rows: Int) async throws -> [Hit] {
    let wanted = Self.wanted(words)
    guard !wanted.isEmpty else { return [] }
    let whole = Self.fold(phrase).replacingOccurrences(of: "\"", with: "")
    let all = try await held(table, column: column)
    var found: [(line: Line, score: Int)] = []
    for line in all where chapter == nil || line.chapter == chapter {
      guard wanted.allSatisfy({ Self.matches($0, in: line.folded) }) else { continue }
      var score = !whole.isEmpty && line.folded.contains(whole) ? 100 : 0
      for word in wanted where word.core.count > 1 { score += 10 * Self.wholeWords(word.core, in: line.folded) }
      found.append((line, score))
    }
    found.sort { ($0.score, -$0.line.chapter, -$0.line.verse) > ($1.score, -$1.line.chapter, -$1.line.verse) }
    let total = found.count
    return found.prefix(max(1, min(rows, 500))).map {
      Hit(chapterNumber: $0.line.chapter, verseNumber: $0.line.verse, body: $0.line.body, score: Double($0.score), total: total)
    }
  }

  /// The introduction and the appendices, block by block.
  func documents(words: [String], rows: Int) async throws -> [DocumentHit] {
    let wanted = Self.wanted(words)
    guard !wanted.isEmpty else { return [] }
    let matched = try await heldBlocks().filter { block in wanted.allSatisfy { Self.matches($0, in: block.folded) } }
    return matched.prefix(max(1, min(rows, 500))).map {
      DocumentHit(
        document: $0.document, appendixNumber: $0.appendixNumber, title: $0.title, block: $0.position,
        page: $0.page, body: $0.body, total: matched.count
      )
    }
  }

  // MARK: The text, folded once

  private func current() async throws {
    let now = try await ContentDatabase.reader.versions()["quran"]
    if now != version {
      version = now
      lines = [:]
      blocks = nil
    }
  }

  private func held(_ table: String, column: String) async throws -> [Line] {
    try await current()
    let key = "\(table).\(column)"
    if let kept = lines[key] { return kept }
    let rows = try await ContentDatabase.reader.rows(
      "select chapter_number, verse_number, \(ContentDatabase.quoted(column)) as body from \(ContentDatabase.quoted(table)) order by chapter_number, verse_number"
    )
    let read = rows.compactMap { row -> Line? in
      guard let chapter = row["chapter_number"]?.int, let verse = row["verse_number"]?.int, let body = row["body"]?.string, !body.isEmpty else { return nil }
      return Line(chapter: chapter, verse: verse, body: body, folded: Self.fold(body))
    }
    lines[key] = read
    return read
  }

  private func heldBlocks() async throws -> [Block] {
    try await current()
    if let blocks { return blocks }
    let rows = try await ContentDatabase.reader.rows("""
      select b.document, d.appendix_number, d.title, b.position, b.page, b.plain
      from quran_document_blocks b join quran_documents d on d.key = b.document
      where b.plain <> '' order by d.position, b.position
      """)
    let read = rows.compactMap { row -> Block? in
      guard let document = row["document"]?.string, let position = row["position"]?.int, let body = row["plain"]?.string else { return nil }
      return Block(
        document: document, appendixNumber: row["appendix_number"]?.int, title: row["title"]?.string ?? "",
        position: position, page: row["page"]?.string, body: body, folded: Self.fold(body)
      )
    }
    blocks = read
    return read
  }

  // MARK: Matching

  /// Each word folded, and its core: the word without the punctuation around it, which a
  /// whole-word match cannot start or end on. Twelve at most, as the server takes.
  /// A word as it is looked for: folded and without its quotes, its core without the punctuation
  /// around it, and whether a quote opened it (it begins a word of the text) or closed it (ends one).
  struct Wanted {
    let word: String
    let core: String
    let heads: Bool
    let tails: Bool
  }

  static func wanted(_ words: [String]) -> [Wanted] {
    words.prefix(12).compactMap { raw in
      let folded = fold(raw)
      let word = folded.trimmingCharacters(in: CharacterSet(charactersIn: "\""))
      guard !word.isEmpty else { return nil }
      let core = word.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
      return Wanted(word: word, core: core, heads: folded.hasPrefix("\""), tails: folded.count > 1 && folded.hasSuffix("\""))
    }
  }

  /// Whether a wanted word stands in the folded text: anywhere, or with a whole word's edge on
  /// each side a quote asked for.
  static func matches(_ w: Wanted, in text: String) -> Bool {
    guard w.heads || w.tails else { return text.contains(w.word) }
    guard !w.core.isEmpty else { return false }
    return occurrences(w.core, in: text, heads: w.heads, tails: w.tails) > 0
  }

  static func fold(_ text: String) -> String {
    var t = text
    for (from, to) in [("\u{2018}", "'"), ("\u{2019}", "'"), ("\u{201C}", "\""), ("\u{201D}", "\""), ("\u{0130}", "i"), ("\u{0131}", "i")] {
      t = t.replacingOccurrences(of: from, with: to)
    }
    return t.lowercased()
  }

  /// How often `core` stands as a whole word in `text`, a letter, a digit or an underscore on
  /// neither side, as Postgres's `\m` and `\M` mark a word.
  private static func wholeWords(_ core: String, in text: String) -> Int {
    occurrences(core, in: text, heads: true, tails: true)
  }

  /// How often `core` stands in `text` beginning a word (`heads`) and ending one (`tails`), a
  /// letter, a digit or an underscore on neither asked side.
  private static func occurrences(_ core: String, in text: String, heads: Bool, tails: Bool) -> Int {
    func inWord(_ c: Character) -> Bool { c.isLetter || c.isNumber || c == "_" }
    var count = 0
    for range in text.ranges(of: core) {
      let before = range.lowerBound > text.startIndex ? text[text.index(before: range.lowerBound)] : nil
      let after = range.upperBound < text.endIndex ? text[range.upperBound] : nil
      let begins = !heads || !(before.map(inWord) ?? false)
      let ends = !tails || !(after.map(inWord) ?? false)
      if begins, ends { count += 1 }
    }
    return count
  }
}
