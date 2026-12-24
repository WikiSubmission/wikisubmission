import Foundation

/// A word of the Quran as it is studied: where it stands, its Arabic, how it is said, what it
/// means, and its root where it has one. A row of `quran_words` gives each part.
public struct StudyWord: Hashable, Identifiable, Sendable {
  public var key: WordKey
  public var arabic: String
  public var transliteration: String
  public var gloss: String
  public var root: String?

  public var id: WordKey { key }

  public init(key: WordKey, arabic: String, transliteration: String = "", gloss: String, root: String? = nil) {
    self.key = key
    self.arabic = arabic
    self.transliteration = transliteration
    self.gloss = gloss
    self.root = root
  }

  /// A word with nothing to show on one of its two sides is never put to a person.
  public var isStudied: Bool {
    !arabic.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !Self.folded(gloss).isEmpty
  }

  /// A gloss as two are compared: "The Lord" and "the lord " are one answer.
  static func folded(_ gloss: String) -> String {
    gloss.trimmingCharacters(in: .whitespacesAndNewlines)
      .folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
  }
}

/// A root the Quran's words grow from: its letters as the words carry them, how many words of the
/// Quran come from it, and the meaning those words are most often given.
public struct StudyRoot: Hashable, Identifiable, Sendable {
  public var letters: String
  public var uses: Int
  public var gloss: String

  public var id: String { letters }

  public init(letters: String, uses: Int, gloss: String = "") {
    self.letters = letters
    self.uses = uses
    self.gloss = gloss
  }

  /// The roots of a count of their words by meaning (a root, a meaning, how many words of the
  /// root carry it): each root once, with all its words counted and the meaning most of them
  /// carry, the most used root first. A meaning is counted without the punctuation the verse
  /// left on it ("Indeed," and "Indeed" are one). Equal counts fall in the letters' order, and
  /// equal meanings in theirs, so the same words always give the same list.
  public static func tallied(_ counts: some Sequence<(root: String, gloss: String, uses: Int)>) -> [StudyRoot] {
    var uses: [String: Int] = [:]
    var meanings: [String: [String: Int]] = [:]
    for count in counts {
      uses[count.root, default: 0] += count.uses
      let gloss = count.gloss.trimmingCharacters(in: Self.edges)
      if !gloss.isEmpty { meanings[count.root, default: [:]][gloss, default: 0] += count.uses }
    }
    return uses.map { root, total in
      let most = meanings[root]?.min { ($1.value, $0.key) < ($0.value, $1.key) }
      return StudyRoot(letters: root, uses: total, gloss: most?.key ?? "")
    }
    .sorted { ($1.uses, $0.letters) < ($0.uses, $1.letters) }
  }

  /// What a verse leaves at a meaning's ends: space and the marks that close a phrase.
  private static let edges = CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn: ".,;:!?\"'"))
}

/// The verses a person chose to study: a sura, and a run of its verses.
public struct Passage: Hashable, Codable, Sendable {
  public var chapter: Int
  public var verses: ClosedRange<Int>

  public init(chapter: Int, verses: ClosedRange<Int>) {
    self.chapter = chapter
    self.verses = verses
  }

  public func contains(_ verse: VerseRef) -> Bool {
    verse.chapter == chapter && verses.contains(verse.verse)
  }

  public func contains(_ word: WordKey) -> Bool {
    contains(word.verseRef)
  }
}

/// A sura as a person chooses it: its number, how many numbered verses it has, and its name.
public struct StudyChapter: Hashable, Identifiable, Sendable {
  public var number: Int
  public var verses: Int
  public var arabic: String
  public var transliteration: String
  public var english: String

  public var id: Int { number }

  public init(number: Int, verses: Int, arabic: String = "", transliteration: String = "", english: String = "") {
    self.number = number
    self.verses = verses
    self.arabic = arabic
    self.transliteration = transliteration
    self.english = english
  }

  /// The whole sura as a passage, or nil for a sura with no numbered verse.
  public var passage: Passage? {
    verses >= 1 ? Passage(chapter: number, verses: 1...verses) : nil
  }

  /// A run of verses held to the sura: a start before 1 or an end past its last verse is brought
  /// in, and a run that ends before it starts is the one verse it starts on.
  public func passage(from start: Int, to end: Int) -> Passage? {
    guard verses >= 1 else { return nil }
    let first = min(max(start, 1), verses)
    return Passage(chapter: number, verses: first...min(max(end, first), verses))
  }
}

/// A verse as it is read: its Arabic, how it is said, and its English, with the subtitle that
/// stands over it and the footnote kept under it where it has them. The English and the footnote
/// are as the database stores them, each footnote mark ("±") still in place, for the screen that
/// shows them to draw or drop.
public struct StudyVerse: Hashable, Identifiable, Sendable {
  public var ref: VerseRef
  public var arabic: String
  public var transliteration: String
  public var english: String
  public var subtitle: String?
  public var footnote: String?

  public var id: VerseRef { ref }

  public init(ref: VerseRef, arabic: String, transliteration: String = "", english: String = "", subtitle: String? = nil, footnote: String? = nil) {
    self.ref = ref
    self.arabic = arabic
    self.transliteration = transliteration
    self.english = english
    self.subtitle = subtitle
    self.footnote = footnote
  }
}

extension StudyVerse {
  /// The mark a stored text carries where a footnote hangs, which the site and the WikiSubmission
  /// app strip the same way (`stripSentinels` in `packages/quran`).
  static let mark: Character = "±"

  /// Text without its footnote marks.
  public static func plain(_ text: String) -> String {
    text.filter { $0 != mark }.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  /// A footnote as stored ("±2:255 The text") without its mark and the key it leads with. Only a
  /// key is taken off ("2:255", "45:6-7"), never a first word that happens to hold a colon.
  public static func note(_ raw: String) -> String {
    var text = Substring(raw.trimmingCharacters(in: .whitespacesAndNewlines))
    if text.first == mark { text = text.dropFirst() }
    // The key is the text up to the first space, or all of it where the note is a key alone.
    let end = text.firstIndex(of: " ") ?? text.endIndex
    let parts = text[..<end].split(separator: ":", omittingEmptySubsequences: false)
    let isKey = parts.count == 2
      && !parts[0].isEmpty && parts[0].allSatisfy(\.isNumber)
      && !parts[1].isEmpty && parts[1].allSatisfy { $0.isNumber || $0 == "-" }
    if isKey { text = text[end...] }
    return plain(String(text))
  }

  /// The verse's English as it is read, without its footnote marks.
  public var plainEnglish: String { Self.plain(english) }

  /// The subtitle over the verse as it is read, without the mark of a footnote hung on it, or
  /// nil where the verse has none.
  public var heading: String? {
    guard let subtitle else { return nil }
    let text = Self.plain(subtitle)
    return text.isEmpty ? nil : text
  }

  /// The footnote as it is read, or nil where the verse has none.
  public var note: String? {
    guard let footnote else { return nil }
    let text = Self.note(footnote)
    return text.isEmpty ? nil : text
  }
}
