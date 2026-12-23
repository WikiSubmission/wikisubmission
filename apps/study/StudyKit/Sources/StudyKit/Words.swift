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
