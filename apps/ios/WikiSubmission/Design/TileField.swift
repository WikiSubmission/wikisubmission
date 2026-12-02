import SwiftUI
import WSTokens

/// The site's drifting pixels (`TileField` in `packages/ui`), the ground its cards and music's
/// covers take where there is no picture: the tile's tone, and over it round dots dithered from
/// slow noise in the tone lightened toward white (`TileField.metal`). `seed` sets where in the field
/// a tile looks, so two tiles never match, as the site's does. It drifts at the site's 24 frames a
/// second while `moving`, and stands as one frame under Reduce Motion; a row's small artwork stands
/// still, as a list of moving squares would only be noise.
struct TileField: View {
  let tone: Color
  var seed: String = ""
  var moving = true
  @Environment(\.self) private var environment
  @Environment(\.decorativeMotion) private var decorativeMotion
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var born = Date.now
  /// Whether some of the tile is on screen: a card off the end of its shelf draws no frames.
  @State private var onScreen = true

  /// The site's `LOOK`: pixel size in points, pattern scale, density and strength.
  private static let look = SIMD4<Float>(4, 3, 1.6, 0.5)

  var body: some View {
    let still = reduceMotion || !moving
    GeometryReader { proxy in
      TimelineView(.animation(minimumInterval: 1.0 / 24, paused: !decorativeMotion || !onScreen || scenePhase != .active || still)) { context in
        let time = Self.offset(seed) + (still ? 0 : Float(context.date.timeIntervalSince(born)))
        let dots = Self.dots(tone.resolve(in: environment))
        Rectangle()
          .colorEffect(
            ShaderLibrary.tileField(
              .float2(proxy.size),
              .float(time),
              .float3(dots.x, dots.y, dots.z),
              .float4(Self.look.x, Self.look.y, Self.look.z, Self.look.w)
            )
          )
      }
    }
    .background(tone)
    .tracksVisibility($onScreen)
    .accessibilityHidden(true)
  }

  /// Where in the field a seed looks, as the site's `seedOf` hashes it (FNV-1a), from 1 to 1000.
  static func offset(_ seed: String) -> Float {
    var hash: UInt32 = 2_166_136_261
    for unit in seed.utf16 {
      hash ^= UInt32(unit)
      hash = hash &* 16_777_619
    }
    return Float(hash % 1000 + 1)
  }

  /// The tone lightened toward white as the site's `dotsOf` does on its hex, then in the linear
  /// channels the shader draws in.
  static func dots(_ tone: Color.Resolved) -> SIMD3<Float> {
    func lighten(_ v: Float) -> Float { v + (1 - v) * 0.6 }
    func linear(_ c: Float) -> Float { c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4) }
    return SIMD3(linear(lighten(tone.red)), linear(lighten(tone.green)), linear(lighten(tone.blue)))
  }
}
