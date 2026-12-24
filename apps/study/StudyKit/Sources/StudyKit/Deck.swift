import Foundation

/// The words put to a person, in the order they come.
public enum Deck {
  public struct Options: Equatable, Codable, Sendable {
    /// In a chance order, not the Quran's.
    public var shuffled = false
    /// Only the words the person starred.
    public var starredOnly = false
    /// The words already known as well. Left out, a deck is what is still to be learned, so a
    /// person who comes back picks up after the words they know.
    public var knownToo = false

    public init(shuffled: Bool = false, starredOnly: Bool = false, knownToo: Bool = false) {
      self.shuffled = shuffled
      self.starredOnly = starredOnly
      self.knownToo = knownToo
    }

    /// Read a key at a time, so options kept before one was added still read.
    public init(from decoder: Decoder) throws {
      let kept = try decoder.container(keyedBy: CodingKeys.self)
      shuffled = try kept.decodeIfPresent(Bool.self, forKey: .shuffled) ?? false
      starredOnly = try kept.decodeIfPresent(Bool.self, forKey: .starredOnly) ?? false
      knownToo = try kept.decodeIfPresent(Bool.self, forKey: .knownToo) ?? false
    }
  }

  /// The words of `passage` among `words` that can be studied, in the Quran's order or shuffled.
  /// With no passage, every word given. The words `known` are left out unless the options ask for
  /// them too.
  public static func cards<G: RandomNumberGenerator>(
    from words: [StudyWord],
    in passage: Passage? = nil,
    options: Options = Options(),
    starred: Set<WordKey> = [],
    known: Set<WordKey> = [],
    using generator: inout G
  ) -> [StudyWord] {
    let chosen = words.filter { word in
      word.isStudied
        && (passage?.contains(word.key) ?? true)
        && (!options.starredOnly || starred.contains(word.key))
        && (options.knownToo || !known.contains(word.key))
    }
    let ordered = chosen.sorted { $0.key < $1.key }
    return options.shuffled ? ordered.shuffled(using: &generator) : ordered
  }

  public static func cards(
    from words: [StudyWord],
    in passage: Passage? = nil,
    options: Options = Options(),
    starred: Set<WordKey> = [],
    known: Set<WordKey> = []
  ) -> [StudyWord] {
    var generator = SystemRandomNumberGenerator()
    return cards(from: words, in: passage, options: options, starred: starred, known: known, using: &generator)
  }
}
