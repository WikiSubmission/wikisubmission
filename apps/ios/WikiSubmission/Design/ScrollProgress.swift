import SwiftUI
import UIKit
import WSTokens

/// How far through a long scroll the reader stands, for the bar at the foot of the navigation bar
/// (`progressBar`). Held by reference and read only by the bar, so a scroll that moves it draws
/// the bar again and nothing else on the page.
///
/// To add the bar to a scroll: hold one, let the scroll tell it where it stands
/// (`tracksProgress`), and lay `progressBar` on the scroll with the way to jump to a fraction
/// and, if it helps, the name of the place there.
@MainActor @Observable
final class ScrollProgress {
  /// 0 at the top, 1 at the foot.
  var fraction: Double = 0
  /// Whether there is anywhere to go: hidden while everything fits on the screen.
  var shown = false

  func read(_ reading: ScrollReading) {
    fraction = reading.fraction
    shown = reading.shown
  }
}

/// Where a scroll stands, from its geometry: how far it has moved of how far it can, its insets
/// counted, so the top under the bar reads 0 and the foot 1. Read every frame, it runs as
/// smoothly as the page; read from the rows in view, it had stepped a verse at a time.
struct ScrollReading: Equatable {
  var fraction: Double
  var shown: Bool

  init(offset: CGFloat, content: CGFloat, container: CGFloat, top: CGFloat, bottom: CGFloat) {
    let room = content + top + bottom - container
    // Less than a quarter screen more to go is nowhere to go.
    shown = room > container / 4
    // A thousandth is finer than the line has points, and spares the bar a draw a pixel moved.
    let raw = room > 0 ? Double((offset + top) / room) : 0
    fraction = (min(1, max(0, raw)) * 1000).rounded() / 1000
  }
}

extension View {
  /// Tells `progress` where this scroll stands, from its geometry, from iOS 18, where a scroll
  /// reports it; before, the bar stays hidden.
  @ViewBuilder
  func tracksProgress(_ progress: ScrollProgress) -> some View {
    if #available(iOS 18, *) {
      onScrollGeometryChange(for: ScrollReading.self) { geometry in
        ScrollReading(
          offset: geometry.contentOffset.y, content: geometry.contentSize.height, container: geometry.containerSize.height,
          top: geometry.contentInsets.top, bottom: geometry.contentInsets.bottom
        )
      } action: { _, reading in
        progress.read(reading)
      }
    } else {
      self
    }
  }

  /// A thin line at the foot of the navigation bar for how far through this scroll the reader
  /// stands, the run part in the accent over a hairline, and nothing more at rest; the first time
  /// it shows each launch, a soft light runs once along it, so the eye finds it. Held anywhere,
  /// the line itself swells under the finger into a drop of the accent that trails the finger a
  /// little as it moves and springs back with a wobble when let go; the finger moves the place:
  /// `label` names it in a capsule beneath, a selection felt as it changes, and `jump` goes there
  /// at once. `hidden` fades it out, as where the page has hardly begun. While the finger is on
  /// it the back swipe waits, so a drag from the leading end
  /// moves the place rather than leaving the page. VoiceOver adjusts it a tenth at a time.
  func progressBar(_ progress: ScrollProgress, name: LocalizedStringKey, hidden: Bool = false, label: @escaping (Double) -> String?, jump: @escaping (Double) -> Void) -> some View {
    overlay(alignment: .top) {
      Group {
        if !hidden { ProgressBar(progress: progress, name: name, label: label, jump: jump).transition(.opacity) }
      }
      .animation(.easeOut(duration: WSTokens.Motion.settle), value: hidden)
    }
  }
}

private struct ProgressBar: View {
  let progress: ScrollProgress
  let name: LocalizedStringKey
  let label: (Double) -> String?
  let jump: (Double) -> Void
  /// Where the finger holds the bar, nil at rest.
  @State private var held: Double?
  /// The place last named under the finger, so each new one jumps and is felt once.
  @State private var said: String?
  @State private var felt = Date.distantPast
  /// Whether a finger is on the bar, reset by the system however the touch ends, cancelled
  /// included, so the back swipe always comes back.
  @GestureState private var touching = false
  /// The navigation controller the bar stands in, whose back swipe waits while it is held.
  @State private var stack = BackSwipe()
  /// How far the hint's light has run along the line, 0 to 1; nil once it has gone.
  @State private var sweep: Double?
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  /// Whether the hint has run this launch.
  private static var hinted = false
  private static let line = WSTokens.hairline * 2
  /// How far the drop hangs under the finger, and how wide it spreads either side.
  private static let depth = WSTokens.Space.sm
  private static let spread = WSTokens.Space.md
  private static let sheen = WSTokens.Space.hit * 2

  var body: some View {
    let active = held != nil
    let at = held ?? progress.fraction
    GeometryReader { geo in
      let width = geo.size.width
      ZStack(alignment: .topLeading) {
        ZStack(alignment: .leading) {
          Rectangle().fill(WSTokens.Color.hairline1)
          if let sweep {
            LinearGradient(colors: [.clear, WSTokens.Color.accent, .clear], startPoint: .leading, endPoint: .trailing)
              .frame(width: Self.sheen)
              .offset(x: -Self.sheen + (width + Self.sheen) * sweep)
          }
        }
        .frame(width: width, height: Self.line)
        .clipped()
        Drip(at: at, depth: active ? Self.depth : 0, line: Self.line, spread: Self.spread)
          .fill(WSTokens.Color.accent)
          .frame(width: width, height: Self.depth * 2)
          // Pressed, it swells quickly; let go, it springs back with a wobble, as soft clay. Inside
          // the next, so on letting go its spring is the one that runs.
          .animation(active ? WSTokens.Motion.Spring.press : WSTokens.Motion.Spring.release, value: active)
          // The drop follows the finger on a spring, so it trails a little and stretches as it
          // goes; at rest the line keeps to the scroll exactly.
          .animation(active ? .interactiveSpring(response: 0.28, dampingFraction: 0.72) : nil, value: at)
        if active, let said {
          Text(said)
            .role(WSTokens.Role.caption, weight: .semibold)
            .monospacedDigit()
            .foregroundStyle(WSTokens.Color.ink1)
            .padding(.horizontal, WSTokens.Space.sm)
            .frame(minHeight: WSTokens.Space.hitXs)
            .floatingGlass(in: Capsule())
            .fixedSize()
            .position(
              x: min(max(width * at, WSTokens.Space.hit), width - WSTokens.Space.hit),
              y: Self.depth + Self.line + WSTokens.Space.sm + WSTokens.Space.hitXs / 2
            )
            .transition(.opacity)
        }
      }
      .frame(width: width, height: geo.size.height, alignment: .topLeading)
      .contentShape(Rectangle())
      .gesture(
        DragGesture(minimumDistance: 0)
          .updating($touching) { _, touching, _ in touching = true }
          .onChanged { drag in
            if held == nil {
              Haptics.play(.press)
              Haptics.prepare(.selection)
            }
            move(to: min(1, max(0, drag.location.x / max(1, width))))
          }
      )
    }
    // Room for the finger at rest; while held, for the drop and the capsule beneath it as well.
    .frame(height: active ? Self.depth + Self.line + WSTokens.Space.sm + WSTokens.Space.hitXs : WSTokens.Space.hitXs)
    .background { BackSwipe.Finder(stack: stack) }
    .opacity(progress.shown || active ? 1 : 0)
    .allowsHitTesting(progress.shown)
    .animation(.easeOut(duration: WSTokens.Motion.fast), value: said == nil)
    .onChange(of: touching) { _, touching in
      stack.waits(touching)
      if !touching {
        held = nil
        said = nil
      }
    }
    .onDisappear { stack.waits(false) }
    .task(id: progress.shown) { await hint() }
    .accessibilityElement()
    .accessibilityLabel(name)
    .accessibilityValue(label(progress.fraction) ?? "\(Int(progress.fraction * 100))%")
    .accessibilityAdjustableAction { direction in
      let step = direction == .increment ? 0.1 : -0.1
      jump(min(1, max(0, progress.fraction + step)))
    }
    .accessibilityHidden(!progress.shown)
  }

  /// A soft light runs once along the line, the first time the bar shows each launch, so the eye
  /// finds it. Not under Reduce Motion.
  private func hint() async {
    guard progress.shown, !Self.hinted, !reduceMotion else { return }
    Self.hinted = true
    try? await Task.sleep(for: .seconds(WSTokens.Motion.settle))
    // Set at the start before it runs, a frame apart, or the two are drawn as one.
    sweep = 0
    try? await Task.sleep(for: .milliseconds(50))
    withAnimation(.easeInOut(duration: WSTokens.Motion.pause)) { sweep = 1 }
    try? await Task.sleep(for: .seconds(WSTokens.Motion.pause))
    sweep = nil
  }

  /// The finger at a fraction: the place there named, and on a new place, a jump and a selection,
  /// felt no oftener than a finger can tell them apart.
  private func move(to fraction: Double) {
    held = fraction
    let words = label(fraction)
    guard words != said || words == nil else { return }
    said = words
    jump(fraction)
    if Date.now.timeIntervalSince(felt) > 0.04 {
      felt = .now
      Haptics.play(.selection)
    }
  }
}

/// The run part of the line and the drop it swells into, as one shape, so the drop is the line
/// stretched rather than a mark laid on it: flat along the top, and beneath, the line's thickness
/// up to the place, easing out over a few points, with a bell hung at the place (`depth` deep,
/// `spread` wide either side) added to it. Both the place and the depth animate, so the drop
/// slides, swells and settles as one body.
struct Drip: Shape {
  var at: Double
  var depth: CGFloat
  let line: CGFloat
  let spread: CGFloat

  var animatableData: AnimatablePair<Double, CGFloat> {
    get { AnimatablePair(at, depth) }
    set {
      at = newValue.first
      depth = newValue.second
    }
  }

  /// How far beneath the top the shape reaches at `x`, for a line `width` wide.
  func bottom(at x: CGFloat, width: CGFloat) -> CGFloat {
    let place = width * at
    let ease = min(1, max(0, (x - place + 2) / 4))
    let run = line * (1 - ease * ease * (3 - 2 * ease))
    let distance = (x - place) / spread
    return max(0, run + depth * exp(-distance * distance))
  }

  func path(in rect: CGRect) -> Path {
    let end = min(rect.width, rect.width * at + spread * 3)
    var path = Path()
    path.move(to: .zero)
    path.addLine(to: CGPoint(x: end, y: 0))
    var x = end
    while x > 0 {
      path.addLine(to: CGPoint(x: x, y: bottom(at: x, width: rect.width)))
      x -= 1
    }
    path.addLine(to: CGPoint(x: 0, y: bottom(at: 0, width: rect.width)))
    path.closeSubpath()
    return path
  }
}

/// The back swipe of the navigation controller a view stands in, held off while a control there
/// has the finger. SwiftUI gives no way to rank a gesture over it; the swipe starts only once the
/// finger has moved, so turning it off as the finger lands lets the control keep the drag. From
/// iOS 26 the swipe also runs from anywhere on the content, which is turned off with it.
@MainActor
final class BackSwipe {
  fileprivate weak var navigation: UINavigationController?

  func waits(_ waiting: Bool) {
    navigation?.interactivePopGestureRecognizer?.isEnabled = !waiting
    if #available(iOS 26, *) {
      navigation?.interactiveContentPopGestureRecognizer?.isEnabled = !waiting
    }
  }

  /// Finds the navigation controller from a view placed beside the control, through the
  /// responder chain, once it is in a window.
  fileprivate struct Finder: UIViewRepresentable {
    let stack: BackSwipe

    func makeUIView(context: Context) -> FinderView {
      let view = FinderView()
      view.stack = stack
      view.isUserInteractionEnabled = false
      return view
    }

    func updateUIView(_ view: FinderView, context: Context) {}
  }

  fileprivate final class FinderView: UIView {
    weak var stack: BackSwipe?

    override func didMoveToWindow() {
      super.didMoveToWindow()
      guard window != nil else { return }
      let controller = sequence(first: self as UIResponder) { $0.next }.lazy.compactMap { $0 as? UIViewController }.first
      stack?.navigation = controller?.navigationController
    }
  }
}
