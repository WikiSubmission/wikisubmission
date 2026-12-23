import Foundation

/// One pass through a deck, a card at a time: where a person stands in it and what they have
/// answered so far. The marks themselves are kept in `StudyProgress`; a run is only the pass.
public struct Run: Equatable, Sendable {
  public private(set) var cards: [StudyWord]
  /// How many cards have been answered, so also the place of the one in hand.
  public private(set) var place = 0
  public private(set) var known = 0
  public private(set) var missed = 0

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
    place += 1
    return word.key
  }

  /// What the run came to, over every card in it.
  public var score: Score { Score(known: known, missed: missed, total: cards.count) }
}
