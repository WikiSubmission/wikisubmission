import Foundation

/// How far a person is through a set of words or verses.
public struct Score: Equatable, Sendable {
  public var known: Int
  public var missed: Int
  public var total: Int

  public init(known: Int, missed: Int = 0, total: Int) {
    self.known = known
    self.missed = missed
    self.total = total
  }

  /// From 0 to 1; nothing to do counts as nothing done.
  public var fraction: Double { total == 0 ? 0 : Double(known) / Double(total) }
  public var isComplete: Bool { total > 0 && known == total }
}

extension StudyProgress {
  /// The words a person last answered right in a drill.
  public func known(in drill: Drill) -> Set<WordKey> {
    Set(self[drill].lazy.filter { $0.value == .known }.map(\.key))
  }

  /// A drill's score over the words given: how many of them the person last got right and wrong.
  /// Words that are never asked are not counted.
  public func score(_ drill: Drill, over words: some Sequence<StudyWord>) -> Score {
    let marks = self[drill]
    var score = Score(known: 0, total: 0)
    for word in words where word.isStudied {
      score.total += 1
      switch marks[word.key] {
      case .known: score.known += 1
      case .missed: score.missed += 1
      case nil: break
      }
    }
    return score
  }

  /// How many different roots the person knows a word of, among the words given.
  public func roots(_ drill: Drill, among words: some Sequence<StudyWord>) -> Int {
    let marks = self[drill]
    var roots: Set<String> = []
    for word in words where marks[word.key] == .known {
      if let root = word.root?.trimmingCharacters(in: .whitespacesAndNewlines), !root.isEmpty {
        roots.insert(root)
      }
    }
    return roots.count
  }

  /// A surface's score over the verses given: how many of them the person finished there.
  /// Of the different roots among the words given, how many a person knows a word of.
  public func rootScore(_ drill: Drill, among words: some Sequence<StudyWord>) -> Score {
    var roots: Set<String> = []
    for word in words where word.isStudied {
      if let root = word.root?.trimmingCharacters(in: .whitespacesAndNewlines), !root.isEmpty {
        roots.insert(root)
      }
    }
    return Score(known: self.roots(drill, among: words), total: roots.count)
  }

  public func score(_ surface: Surface, over verses: some Sequence<VerseRef>) -> Score {
    let done = self[surface]
    var score = Score(known: 0, total: 0)
    for verse in verses {
      score.total += 1
      if done.contains(verse) { score.known += 1 }
    }
    return score
  }
}
