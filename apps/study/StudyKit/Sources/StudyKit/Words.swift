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
