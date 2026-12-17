import SwiftUI
import WSTokens

extension View {
  /// Fades in and rises into place `delay` seconds after `shown` turns true, over `form`, or
  /// stands still under Reduce Motion. A screen that enters part by part (the welcome, the
  /// arrival) gives each part its own delay.
  /// `rise: false` fades alone, for type that should simply appear where it stands.
  func entering(_ shown: Bool, after delay: Double, rise: Bool = true) -> some View {
    modifier(Entering(shown: shown, delay: delay, rise: rise))
  }

  /// Fades in as it comes onto the screen where `comes` was set then, as a card arriving in an
  /// answer being written does; anything already there stands at once.
  func fadesIn(_ comes: Bool) -> some View { modifier(FadesIn(comes: comes)) }
}

private struct FadesIn: ViewModifier {
  @State private var shown: Bool

  init(comes: Bool) { _shown = State(initialValue: !comes) }

  func body(content: Content) -> some View {
    content.entering(shown, after: 0, rise: false).onAppear { shown = true }
  }
}

private struct Entering: ViewModifier {
  let shown: Bool
  let delay: Double
  let rise: Bool
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  func body(content: Content) -> some View {
    content
      .opacity(shown || reduceMotion ? 1 : 0)
      .offset(y: shown || reduceMotion || !rise ? 0 : WSTokens.Motion.rise)
      .animation(
        reduceMotion ? nil : WSTokens.Motion.Curve.settle(WSTokens.Motion.form).delay(delay),
        value: shown
      )
  }
}
