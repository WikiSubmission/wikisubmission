import Foundation

/// The words put to a person, in the order they come.
public enum Deck {
  public struct Options: Equatable, Codable, Sendable {
    /// In a chance order, not the Quran's.
    public var shuffled = false
    /// Only the words the person starred.
    public var starredOnly = false

    public init(shuffled: Bool = false, starredOnly: Bool = false) {
      self.shuffled = shuffled
      self.starredOnly = starredOnly
    }
  }

  /// The words of `passage` among `words` that can be studied, in the Quran's order or shuffled.
  /// With no passage, every word given.
  public static func cards<G: RandomNumberGenerator>(
    from words: [StudyWord],
    in passage: Passage? = nil,
    options: Options = Options(),
    starred: Set<WordKey> = [],
    using generator: inout G
  ) -> [StudyWord] {
    let chosen = words.filter { word in
      word.isStudied
        && (passage?.contains(word.key) ?? true)
        && (!options.starredOnly || starred.contains(word.key))
    }
    let ordered = chosen.sorted { $0.key < $1.key }
    return options.shuffled ? ordered.shuffled(using: &generator) : ordered
  }

  public static func cards(
    from words: [StudyWord],
    in passage: Passage? = nil,
    options: Options = Options(),
    starred: Set<WordKey> = []
  ) -> [StudyWord] {
    var generator = SystemRandomNumberGenerator()
    return cards(from: words, in: passage, options: options, starred: starred, using: &generator)
  }
}
