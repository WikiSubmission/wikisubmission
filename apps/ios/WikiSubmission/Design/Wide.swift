import SwiftUI
import WSTokens

/// How wide the screen is for setting rows and grids, in the site's three steps: a phone held
/// upright, a phone on its side (the site's `md`), and an iPad (its `lg`).
enum ScreenWidth {
  case narrow, medium, wide
}

extension EnvironmentValues {
  /// A phone on its side is medium whatever its width class says: compact on most phones there,
  /// which drew a shelf's card most of the width and taller than the screen, and regular on the
  /// largest, which set an iPad's five posters to a row and broke their names mid-word.
  var screenWidth: ScreenWidth {
    if verticalSizeClass == .compact { return .medium }
    return horizontalSizeClass == .regular ? .wide : .narrow
  }
}

extension View {
  /// Sizes a picture that runs the width of its column: the gallery's 3:2 until it stands a
  /// hero's height, then no taller however wide the window, so on an iPad or a Mac it heads the
  /// page rather than filling the screen. A phone held upright never reaches the limit.
  func pictureFrame() -> some View { PictureFrame { self } }
}

/// Its height comes from its width alone, whatever height it is offered: a shelf that offered a
/// shorter one drew a card narrower than its place, centered with a gap on either side.
private struct PictureFrame: Layout {
  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.replacingUnspecifiedDimensions().width
    return CGSize(width: width, height: min(width / WSTokens.Aspect.gallery, WSTokens.Figure.hero))
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for subview in subviews { subview.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size)) }
  }
}
