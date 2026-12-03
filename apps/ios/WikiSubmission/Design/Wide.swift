import SwiftUI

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
