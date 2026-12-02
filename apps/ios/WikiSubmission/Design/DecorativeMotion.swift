import SwiftUI

private struct DecorativeMotionKey: EnvironmentKey {
  static let defaultValue = true
}

extension EnvironmentValues {
  /// Hidden tabs and fully faded backgrounds do not need animation frames.
  var decorativeMotion: Bool {
    get { self[DecorativeMotionKey.self] }
    set { self[DecorativeMotionKey.self] = newValue }
  }
}

extension View {
  /// Decoration here moves only while some of it is on screen: a backdrop scrolled past, a wall of
  /// questions below the fold or a card off the end of its shelf draws no frames. From iOS 18;
  /// before it, nothing changes.
  func motionWhileVisible() -> some View { modifier(MotionWhileVisible()) }

  /// Keeps `visible` to whether some of this is on screen, for a decoration that reads the motion
  /// in its own body (the bricks, the drifting field). From iOS 18; before it, it stays true.
  @ViewBuilder
  func tracksVisibility(_ visible: Binding<Bool>) -> some View {
    if #available(iOS 18, *) {
      onScrollVisibilityChange(threshold: 0.01) { visible.wrappedValue = $0 }
    } else {
      self
    }
  }
}

private struct MotionWhileVisible: ViewModifier {
  @Environment(\.decorativeMotion) private var decorativeMotion
  @State private var visible = true

  @ViewBuilder
  func body(content: Content) -> some View {
    if #available(iOS 18, *) {
      content
        .environment(\.decorativeMotion, decorativeMotion && visible)
        .onScrollVisibilityChange(threshold: 0.01) { visible = $0 }
    } else {
      content
    }
  }
}
