import SwiftUI

/// One face of a card turning over: turned with the card about its upright axis in perspective,
/// the back a half turn ahead so it faces the reader at 180, and drawn only while `shown`, taking
/// no touch and read by no one while it faces away. `still`, under Reduce Motion: no turn, the
/// faces fading one into the other.
struct FaceTurn: ViewModifier {
  let angle: Double
  let back: Bool
  let shown: Bool
  let still: Bool

  func body(content: Content) -> some View {
    content
      .rotation3DEffect(
        .degrees(still ? 0 : (back ? angle - 180 : angle)),
        axis: (x: 0, y: 1, z: 0),
        // The site's perspective (forty steps of xl) over a card about a third its height: at a
        // fifth the turn read nearly flat, as a squeeze rather than a card turning over.
        perspective: 0.3
      )
      .opacity(shown ? 1 : 0)
      .allowsHitTesting(shown)
      .accessibilityHidden(!shown)
  }
}
