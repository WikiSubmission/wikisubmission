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
