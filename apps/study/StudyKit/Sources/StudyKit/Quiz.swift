import Foundation

/// A word asked with choices: its meaning among others, one of them right.
public struct Question: Equatable, Identifiable, Sendable {
  public var word: StudyWord
  public var choices: [String]
  /// Where the word's own meaning stands among the choices.
  public var answer: Int

  public var id: WordKey { word.key }

  public func isRight(_ choice: Int) -> Bool { choice == answer }
}

public enum Quiz {
  /// The choices a question has where the pool can fill them.
  public static let size = 4

  /// The meanings a question's wrong choices are drawn from: each meaning among the words once,
  /// however many words share it, so no question shows one answer twice. Made once for the words
  /// a person is studying, since a long sura has thousands.
  public struct Pool: Sendable {
    let glosses: [String]

    public init(_ words: some Sequence<StudyWord>) {
      var seen: Set<String> = []
      var glosses: [String] = []
      for word in words where word.isStudied {
        if seen.insert(StudyWord.folded(word.gloss)).inserted {
          glosses.append(word.gloss.trimmingCharacters(in: .whitespacesAndNewlines))
        }
      }
      self.glosses = glosses
    }
  }

  /// The word's meaning among up to `size - 1` others from the pool, none of them the same
  /// meaning written another way, in a chance order. A pool too small gives fewer choices, down
  /// to the answer alone.
  public static func question<G: RandomNumberGenerator>(
    for word: StudyWord,
    from pool: Pool,
    size: Int = size,
    using generator: inout G
  ) -> Question {
    let answer = word.gloss.trimmingCharacters(in: .whitespacesAndNewlines)
    let own = StudyWord.folded(answer)
    let others = pool.glosses.filter { StudyWord.folded($0) != own }
    let wrong = others.shuffled(using: &generator).prefix(max(size - 1, 0))
    let choices = (wrong + [answer]).shuffled(using: &generator)
    return Question(word: word, choices: choices, answer: choices.firstIndex(of: answer) ?? 0)
  }

  public static func question(for word: StudyWord, from pool: Pool, size: Int = size) -> Question {
    var generator = SystemRandomNumberGenerator()
    return question(for: word, from: pool, size: size, using: &generator)
  }
}
