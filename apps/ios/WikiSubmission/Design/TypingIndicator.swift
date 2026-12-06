import SwiftUI
import WSTokens

/// An answer on its way, as Messages shows a reply being typed: three dots in a small bubble at
/// the leading side, on the surface the reader's own question stands on (`glassSurface`), each dot
/// rising and brightening in turn over `typing`. Reduce Motion, or
/// decorative motion off, holds them still. The site's `TypingIndicator` draws the same.
struct TypingIndicator: View {
  /// What is going on, for VoiceOver.
  var label: LocalizedStringKey = "Writing an answer"
  @Environment(\.decorativeMotion) private var decorativeMotion
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  private static let dot = WSTokens.Space.xs
  /// The share of a round each dot spends rising and falling; the rest it rests.
  private static let rise = 0.4
  /// How far behind the one before it each dot rises, as a share of a round.
  private static let stagger = 0.18

  var body: some View {
    TimelineView(.animation(paused: !decorativeMotion || scenePhase != .active || reduceMotion)) { context in
      let round = context.date.timeIntervalSinceReferenceDate / WSTokens.Motion.typing
      HStack(spacing: Self.dot) {
        ForEach(0..<3, id: \.self) { i in
          let lift = Self.lift(round - Double(i) * Self.stagger)
          Circle()
            .fill(WSTokens.Color.ink3)
            .frame(width: Self.dot, height: Self.dot)
            .opacity(0.4 + 0.6 * lift)
            .offset(y: -lift * Self.dot / 2)
        }
      }
      // Room for a dot to rise its half height and no more, so the bubble stays small.
      .frame(height: Self.dot * 2)
    }
    .padding(.horizontal, WSTokens.Space.md)
    .padding(.vertical, WSTokens.Space.sm)
    .glassSurface()
    .accessibilityElement()
    .accessibilityLabel(label)
  }

  /// A dot's height through its round, from 0 at rest to 1 at the top, a half sine while it rises
  /// and falls; still, the dots stand at rest.
  private static func lift(_ round: Double) -> Double {
    let phase = round - round.rounded(.down)
    return phase < rise ? sin(phase / rise * .pi) : 0
  }
}

#Preview {
  TypingIndicator().padding().previewEnvironment()
}
