import SwiftUI
import WSTokens

/// Every wait, as the site's `ThinkingStar` (`packages/ui/src/thinking.tsx`): the {19/7} star's one
/// line traces point to point in the third ink over `trace`, holds, and lets go from where it
/// began; then again. A long wait, an answer being written, takes `messages` beside it: one a
/// pass, in a shuffled order, each typed in letter by letter as the star draws and fading as it
/// lets go. There is no spinner. Reduce Motion shows the star whole and the first message still.
struct ThinkingStar: View {
  enum Size { case regular, large }
  var size: Size = .regular
  /// What is going on, for VoiceOver.
  var label: LocalizedStringKey = "Loading"
  /// Lines said beside the star, one a pass, where the wait is long.
  var messages: [String] = []
  /// How many passes the star makes alone before the first line, so a short wait is only the
  /// star; under Reduce Motion, where the star stands still, the line shows at once.
  var quiet = 0
  /// Said in place of `messages` once the star has passed `long` times, so a long wait reads as
  /// still going rather than stuck.
  var later: [String] = []
  var long = 8
  /// The line's ink: the third by default; nil draws it in the foreground, as a button's label.
  var color: Color? = WSTokens.Color.ink3
  @Environment(\.decorativeMotion) private var decorativeMotion
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var born = Date.now
  @State private var deck: [String] = []

  /// The {19/7} star in a 24 point frame, as `star(12, 12, 10.5)` draws it.
  static let path: Path = {
    var path = Path()
    for i in 0...19 {
      let angle = -Double.pi / 2 + Double((i * 7) % 19) * 2 * Double.pi / 19
      let point = CGPoint(x: 12 + 10.5 * cos(angle), y: 12 + 10.5 * sin(angle))
      if i == 0 { path.move(to: point) } else { path.addLine(to: point) }
    }
    path.closeSubpath()
    return path
  }()

  private var box: CGFloat { size == .regular ? WSTokens.Icon.md : WSTokens.Icon.md * 2 }
  private var stroke: CGFloat { size == .regular ? 0.9 : 0.6 }
  private static let period = WSTokens.Motion.trace

  var body: some View {
    TimelineView(.animation(paused: !decorativeMotion || scenePhase != .active || reduceMotion)) { context in
      let t = reduceMotion ? Self.period * 0.6 : context.date.timeIntervalSince(born).truncatingRemainder(dividingBy: Self.period)
      let pass = reduceMotion ? 0 : Int(context.date.timeIntervalSince(born) / Self.period)
      HStack(spacing: WSTokens.Space.sm) {
        star(at: t / Self.period)
        if !deck.isEmpty, reduceMotion || pass >= quiet {
          let line = reduceMotion ? 0 : pass - quiet
          let text = !later.isEmpty && pass >= long ? later[(pass - long) % later.count] : deck[line % deck.count]
          TypedLine(text: text, phase: t / Self.period, still: reduceMotion)
            .id(pass)
        }
      }
    }
    .onAppear { deck = Self.shuffled(messages) }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label)
    .accessibilityAddTraits(.updatesFrequently)
  }

  /// The line at a point of its pass: drawing until 0.55, whole until 0.68, then letting go.
  private func star(at phase: Double) -> some View {
    let (from, to): (CGFloat, CGFloat) = switch phase {
    case ..<0.55: (0, CGFloat(Self.ease(phase / 0.55)))
    case ..<0.68: (0, 1)
    default: (CGFloat(Self.ease((phase - 0.68) / 0.32)), 1)
    }
    return Self.path
      .trim(from: from, to: to)
      .stroke(color.map { AnyShapeStyle($0) } ?? AnyShapeStyle(.foreground), style: StrokeStyle(lineWidth: stroke, lineCap: .round, lineJoin: .round))
      .frame(width: 24, height: 24)
      .scaleEffect(box / 24)
      .frame(width: box, height: box)
  }

  /// The settle curve, as the site eases each segment.
  static func ease(_ x: Double) -> Double {
    let x = min(1, max(0, x))
    return UnitCurve.bezier(startControlPoint: UnitPoint(x: 0.3, y: 0), endControlPoint: UnitPoint(x: 0.1, y: 1)).value(at: x)
  }

  /// Each message once a round, the first of a round never the last shown.
  static func shuffled(_ messages: [String]) -> [String] {
    guard messages.count > 1 else { return messages }
    var deck = messages.shuffled()
    var rounds = 0
    while rounds < 6 {
      let next = messages.shuffled()
      if next.first != deck.last { deck += next } else { rounds += 1; continue }
      rounds += 1
    }
    return deck
  }
}

/// A message beside the star: its letters come in one by one as the line draws, each over
/// `settle` from blur, `type` apart; the whole line fades as the line lets go.
private struct TypedLine: View {
  let text: String
  /// The pass's progress, 0 to 1.
  let phase: Double
  let still: Bool

  var body: some View {
    let seconds = phase * WSTokens.Motion.trace
    let fade = phase < 0.68 ? 1.0 : 1 - min(1, (phase - 0.68) / 0.27)
    HStack(spacing: 0) {
      ForEach(Array(text.enumerated()), id: \.offset) { index, letter in
        let start = Double(index) * WSTokens.Motion.type
        let progress = still ? 1 : min(1, max(0, (seconds - start) / WSTokens.Motion.settle))
        Text(String(letter))
          .opacity(progress)
          .blur(radius: (1 - progress) * 2)
      }
    }
    .role(WSTokens.Role.body)
    .foregroundStyle(WSTokens.Color.ink2)
    .opacity(still ? 1 : fade)
    .accessibilityHidden(true)
  }
}

#Preview {
  VStack(spacing: 40) {
    ThinkingStar()
    ThinkingStar(size: .large)
    ThinkingStar(label: "Writing an answer", messages: ["Reflecting", "Reading in context", "Weighing the verses"])
  }
}
