import SwiftUI
import WSTokens

/// A value against its whole as a capsule track, as the site's `Meter` on a page: the track on
/// the fill, the part run in the accent, what is live, never narrower than the track is tall.
/// It says nothing to VoiceOver: whatever stands with it names the amount.
struct Meter: View {
  /// How much of the whole has run, from 0 to 1.
  let run: Double

  var body: some View {
    let part = min(1, max(0, run))
    GeometryReader { place in
      ZStack(alignment: .leading) {
        Capsule().fill(WSTokens.Color.fill2)
        Capsule().fill(WSTokens.Color.accent).frame(width: max(WSTokens.Space.xs, place.size.width * part))
      }
    }
    .frame(height: WSTokens.Space.xs)
    .accessibilityHidden(true)
  }
}
