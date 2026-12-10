import SwiftUI
import UIKit

extension View {
  /// Sets the window's own tint, which SwiftUI's `.tint` never reaches: UIKit's alerts, the share
  /// sheet and a sheet hosted from UIKit (`RecordedSheet`) take it, and with none set and no
  /// AccentColor in the catalog they fell back to the system's blue, a Browse All in blue beside
  /// an app in ink. Set once, at the root, with the same color as the root's `.tint`; the color
  /// keeps its light and dark values, so the window follows the appearance.
  func windowTint(_ color: Color) -> some View {
    background {
      WindowTintProbe(color: UIColor(color)).frame(width: 0, height: 0).accessibilityHidden(true)
    }
  }
}

/// A view with nothing to draw that sets its window's tint once it is in one.
private struct WindowTintProbe: UIViewRepresentable {
  let color: UIColor

  func makeUIView(context: Context) -> Probe {
    let probe = Probe()
    probe.color = color
    probe.isUserInteractionEnabled = false
    return probe
  }

  func updateUIView(_ probe: Probe, context: Context) {
    probe.color = color
    probe.apply()
  }

  final class Probe: UIView {
    var color: UIColor?

    override func didMoveToWindow() {
      super.didMoveToWindow()
      apply()
    }

    func apply() {
      guard let window, let color, window.tintColor != color else { return }
      window.tintColor = color
    }
  }
}
