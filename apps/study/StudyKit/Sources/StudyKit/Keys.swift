import Foundation

/// A verse's address, "chapter:verse", as `packages/quran/src/keys.ts` writes it. Verse 0 is a
/// sura's unnumbered opening.
public struct VerseRef: Hashable, Comparable, Sendable {
  public var chapter: Int
  public var verse: Int

  public init(chapter: Int, verse: Int) {
    self.chapter = chapter
    self.verse = verse
  }

  public static func < (a: VerseRef, b: VerseRef) -> Bool {
    (a.chapter, a.verse) < (b.chapter, b.verse)
  }
}

/// A word's address, "chapter:verse:index", the index counted from 1 as `quran_words.word_index`
/// counts it.
public struct WordKey: Hashable, Comparable, Sendable {
  public var chapter: Int
  public var verse: Int
  public var index: Int

  public init(chapter: Int, verse: Int, index: Int) {
    self.chapter = chapter
    self.verse = verse
    self.index = index
  }

  public var verseRef: VerseRef { VerseRef(chapter: chapter, verse: verse) }

  public static func < (a: WordKey, b: WordKey) -> Bool {
    (a.chapter, a.verse, a.index) < (b.chapter, b.verse, b.index)
  }
}

extension VerseRef: LosslessStringConvertible {
  public init?(_ text: String) {
    guard let parts = numbers(in: text, count: 2), parts[1] >= 0 else { return nil }
    self.init(chapter: parts[0], verse: parts[1])
  }

  public var description: String { "\(chapter):\(verse)" }
}

extension WordKey: LosslessStringConvertible {
  public init?(_ text: String) {
    guard let parts = numbers(in: text, count: 3), parts[1] >= 0, parts[2] >= 1 else { return nil }
    self.init(chapter: parts[0], verse: parts[1], index: parts[2])
  }

  public var description: String { "\(chapter):\(verse):\(index)" }
}

/// The numbers of an address, or nil when it is not `count` of them led by a sura's number.
private func numbers(in text: String, count: Int) -> [Int]? {
  let parts = text.split(separator: ":", omittingEmptySubsequences: false).map { Int($0) }
  guard parts.count == count, let first = parts[0], (1...114).contains(first) else { return nil }
  let all = parts.compactMap { $0 }
  return all.count == count ? all : nil
}

/// An address is kept as its text, alone or as a dictionary's key, so what the phone keeps reads
/// as the site's keys do and a dictionary stays a JSON object.
protocol AddressCoded: LosslessStringConvertible, Codable, CodingKeyRepresentable {}

private struct AddressKey: CodingKey {
  var stringValue: String
  var intValue: Int? { nil }

  init(stringValue: String) { self.stringValue = stringValue }
  init?(intValue: Int) { nil }
}

extension AddressCoded {
  public init(from decoder: Decoder) throws {
    let container = try decoder.singleValueContainer()
    let text = try container.decode(String.self)
    guard let value = Self(text) else {
      throw DecodingError.dataCorruptedError(in: container, debugDescription: "\(text) is not an address")
    }
    self = value
  }

  public func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(description)
  }

  public var codingKey: CodingKey { AddressKey(stringValue: description) }

  public init?<T: CodingKey>(codingKey: T) {
    self.init(codingKey.stringValue)
  }
}

extension VerseRef: AddressCoded {}
extension WordKey: AddressCoded {}
