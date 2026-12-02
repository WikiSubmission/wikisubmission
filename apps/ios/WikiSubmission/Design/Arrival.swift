import SwiftUI
import WSTokens

/// How what was waited for comes in, the one way across the app: rather than appearing in a
/// single frame, each card or row fades in and rises a little into place, a beat after the one
/// before it. A screen marks the moment it came (`arrival(_:)`, which `LoadState` does when its
/// read lands) and each row asks to arrive (`arrives()`); rows take their turn in the order they
/// are laid out, so a list needs no indices. Only what is drawn in the first moment after the
/// arrival moves, and only the first dozen are held back, so a long list never drags; what is
/// scrolled to later, or drawn again, simply stands. At once under Reduce Motion.
/// Sendable unchecked: its turns are taken only in views' `onAppear`, on the main actor.
final class Arrival: @unchecked Sendable {
  let at: Date
  private var taken = 0

  init(at: Date = .now) { self.at = at }

  /// The next turn, while the arrival is fresh; nil once it has passed.
  fileprivate func turn() -> Int? {
    guard Date.now.timeIntervalSince(at) < Self.fresh else { return nil }
    defer { taken += 1 }
    return taken
  }

  /// How long after the arrival a row drawn still takes its turn.
  private static let fresh = 1.0
  /// The beat between one row and the next, and how many turns are held back at most.
  fileprivate static let beat = 0.05
  fileprivate static let held = 12
}

private struct ArrivalKey: EnvironmentKey {
  static let defaultValue: Arrival? = nil
}

extension EnvironmentValues {
  var arrival: Arrival? {
    get { self[ArrivalKey.self] }
    set { self[ArrivalKey.self] = newValue }
  }
}

extension View {
  /// Marks what is within as having just come: its rows that ask to arrive rise in. Nil keeps
  /// any arrival marked around it.
  func arrival(_ arrival: Arrival?) -> some View { modifier(ArrivalMark(arrival: arrival)) }

  /// This row arrives with the screen's content: faded in and risen into place on its turn.
  func arrives() -> some View { modifier(Arrives()) }
}

private struct ArrivalMark: ViewModifier {
  let arrival: Arrival?
  @Environment(\.arrival) private var around

  func body(content: Content) -> some View { content.environment(\.arrival, arrival ?? around) }
}

private struct Arrives: ViewModifier {
  @Environment(\.arrival) private var arrival
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var shown = false

  func body(content: Content) -> some View {
    content
      .opacity(shown ? 1 : 0)
      .offset(y: shown ? 0 : WSTokens.Space.sm)
      .onAppear {
        guard !shown else { return }
        guard !reduceMotion, let turn = arrival?.turn() else {
          shown = true
          return
        }
        let delay = Double(min(turn, Arrival.held)) * Arrival.beat
        withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle).delay(delay)) { shown = true }
      }
  }
}

/// A row that chips switch, as the site's chips switch theirs (`ShelfChoice`): the row before
/// leaves at once and the new one comes in at its start, its items rising in one after another
/// (`arrives`) on the arrival the choice marked. A cross-fade left the row before standing under
/// the new one's covers while it faded, the two sets of covers over each other.
struct SwitchedRow<ID: Hashable, Content: View>: View {
  let choice: ID
  /// Marked as the choice is made, so the new row's items take their turns from it.
  let arrival: Arrival?
  @ViewBuilder var content: Content

  var body: some View {
    ZStack(alignment: .topLeading) {
      content
        .id(choice)
        .transition(.identity)
    }
    .arrival(arrival)
  }
}
