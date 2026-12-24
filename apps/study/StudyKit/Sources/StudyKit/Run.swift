import Foundation

/// One pass through a deck, a card at a time: where a person stands in it and what they have
/// answered so far. The marks themselves are kept in `StudyProgress`; a run is only the pass.
/// A run is gone through a round at a time, with a rest after each.
public struct Run: Equatable, Sendable {
  /// How many cards make a round: few enough to finish in a sitting and to see as one row.
  public static let roundSize = 20

  public private(set) var cards: [StudyWord]
  /// How many cards have been answered, so also the place of the one in hand.
  public private(set) var place = 0
  public private(set) var known = 0
  public private(set) var missed = 0
  /// Each answer given, in the order the cards came.
  public private(set) var answers: [Mark] = []

  public init(_ cards: [StudyWord]) {
    self.cards = cards
  }

  /// The card in hand, or nil once every card is answered.
  public var current: StudyWord? { place < cards.count ? cards[place] : nil }
  public var isDone: Bool { place >= cards.count }
  public var isEmpty: Bool { cards.isEmpty }

  /// Answers the card in hand and moves to the next. Returns the word answered, for its mark to
  /// be kept, or nil where the run was already done.
  @discardableResult
  public mutating func answer(_ mark: Mark) -> WordKey? {
    guard let word = current else { return nil }
    switch mark {
    case .known: known += 1
    case .missed: missed += 1
    }
    answers.append(mark)
    place += 1
    return word.key
  }

  /// The round a place falls in, as places in the run: the last one is as short as the cards
  /// left.
  public func round(at place: Int) -> Range<Int> {
    let start = max(0, min(place, cards.count - 1)) / Self.roundSize * Self.roundSize
    return start..<min(start + Self.roundSize, cards.count)
  }

  /// The round the last answer closed, where it closed one: a round's last card or the run's.
  /// Nil while a round is under way and before any answer.
  public var closedRound: Range<Int>? {
    guard place > 0, isDone || place % Self.roundSize == 0 else { return nil }
    return round(at: place - 1)
  }

  /// How many of a round's cards were answered right.
  public func known(in round: Range<Int>) -> Int {
    round.filter { $0 < answers.count && answers[$0] == .known }.count
  }

  /// A round's cards that were answered wrong, in the order they came.
  public func missed(in round: Range<Int>) -> [StudyWord] {
    round.filter { $0 < answers.count && answers[$0] == .missed }.map { cards[$0] }
  }

  /// What the run came to, over every card in it.
  public var score: Score { Score(known: known, missed: missed, total: cards.count) }
}
