import SwiftUI
import WSTokens

/// The drawn backdrops by name, as the site names them (`packages/ui/src/drawings.ts`): the raw
/// value is the scene's number in the shader, the same on the site and here.
enum BackdropDrawing: Int {
  case flourish, canopy, window, shelves, town, lantern, echo, dawn
}

/// A drawn backdrop (docs/Features/backdrops.md) behind a context's opening content: the Quran's
/// front and the chat on the flourish, Library on the shelves, Music on the echo, Practices on
/// the dawn, Communities on the town, giving on the lantern, and the flourish where a screen has
/// none of its own. Explore opens on the globe (`GlobeBackdrop`). A drawing forms in once and settles
/// into the page at its foot.
struct Backdrop: View {
  /// Which scene is drawn.
  var drawing: BackdropDrawing = .flourish
  /// How strongly the hue reads: 1 is the site's header; a room or a card can hold it stronger.
  /// A change glides, as the pace and the hue do.
  var prominence: Double = 1
  /// Fades the foot into the page, as the site's title band does.
  var fade = true
  /// Fades the head in too, for a drawing whose top falls on the screen rather than above it: a
  /// list's (Communities'), which starts below the bar and its search field, ended on a hard line.
  var softTop = false
  /// How fast it moves: 1 is its own pace. It can quicken while the chat is preparing a reply
  /// and ease back as the reply comes in.
  var pace: Double = 1
  /// The drawing's color: the accent, or a room's own tone where a room opens on it (Music on the
  /// rose, Practices on the amber), so each room is known by its light as the
  /// Quran is by the accent's.
  var hue: Color? = nil
  /// Start at full strength when the drawing is already part of the page.
  var formed = false

  var body: some View {
    Drawn(drawing: drawing, prominence: prominence, pace: pace, hue: hue ?? WSTokens.Color.accent, formed: formed)
      // Scrolled past, it draws no frames.
      .motionWhileVisible()
      .mask {
        if fade {
          // The shelves fade at the head too, where the drawing starts beneath the bar, and a
          // drawing with a soft top fades in over its first fifth, keeping its own foot.
          let stops: [Gradient.Stop] = drawing == .shelves
            ? [.init(color: .clear, location: 0), .init(color: .black, location: 0.26),
               .init(color: .black, location: 0.45), .init(color: .clear, location: 0.88)]
            : softTop
            ? [.init(color: .clear, location: 0), .init(color: .black, location: 0.22),
               .init(color: .black, location: 0.4), .init(color: .clear, location: 0.85)]
            : [.init(color: .black, location: 0), .init(color: .black, location: 0.55),
               .init(color: .clear, location: 1)]
          LinearGradient(
            stops: stops,
            startPoint: .top, endPoint: .bottom
          )
        } else {
          Color.black
        }
      }
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

/// The meridians, the site's globe (`packages/ui/src/backdrop.tsx`), turning behind Explore's
/// opening: large at the top trailing corner, partly beyond the screen, tilted, fading toward the
/// bottom leading corner, so it frames what is beneath it rather than standing behind it. Seen a
/// little from above, each meridian bright on the near side and faint on the far, so the spin has a
/// direction. Drawn per pixel by `Globe.metal` on the graphics chip, where it had been stroked as
/// paths on the processor every frame. Its pace glides as a drawing's does (`BackdropClock`);
/// Reduce Motion shows it formed and still; scrolled past, it draws no frames.
struct GlobeBackdrop: View {
  /// How fast it turns: 1 its calm turn; more while Explore's greeting is typed.
  var pace: Double = 1
  /// How strongly the lines read: 1 the site's hairline (`veil-line`); more raises the ink in its
  /// own hue and weighs the near side's lines a little, so the globe holds a screen.
  var prominence: Double = 1
  /// Already formed, for a screen coming back to it: shown at once rather than forming in again.
  var formed = false

  var body: some View {
    Globe(pace: pace, prominence: prominence, formed: formed)
      .motionWhileVisible()
      .mask {
        // A stronger globe holds its full strength further across before it fades.
        LinearGradient(
          stops: [
            .init(color: .black, location: 0),
            .init(color: .black, location: prominence > 1 ? 0.42 : 0.3),
            .init(color: .clear, location: prominence > 1 ? 0.92 : 0.85),
          ],
          startPoint: .topTrailing, endPoint: .bottomLeading
        )
      }
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

private struct Globe: View {
  let pace: Double
  let prominence: Double
  @Environment(\.decorativeMotion) private var decorativeMotion
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.displayScale) private var displayScale
  @Environment(\.self) private var environment
  @State private var born: Date
  // A slow glide between paces, so the greeting's quickening swells and settles rather than
  // lurching, most of all as Explore first appears after the onboarding.
  @State private var clock = BackdropClock(ease: 0.8)

  init(pace: Double, prominence: Double, formed: Bool) {
    self.pace = pace
    self.prominence = prominence
    _born = State(initialValue: formed ? .distantPast : .now)
  }

  /// The calm turn, in radians per second.
  private static let calm = Double.pi / 40
  /// How long it takes to form: unhurried, so it comes in as a backdrop rather than an event.
  private static let intro = 2.0
  /// The tilt of its axis, leaning in from the corner.
  private static let tilt = -24 * Double.pi / 180
  /// How far above the equator it is seen from, which opens the parallels into flat ellipses.
  private static let elevation = asin(0.16)

  var body: some View {
    GeometryReader { proxy in
      let size = proxy.size
      TimelineView(.animation(minimumInterval: 1.0 / 30, paused: !decorativeMotion || scenePhase != .active || reduceMotion)) { context in
        let t = reduceMotion ? 0 : context.date.timeIntervalSince(born)
        let ramp = reduceMotion ? 1 : min(1, t / Self.intro)
        let presence = ramp * ramp * (3 - 2 * ramp)
        let turn = reduceMotion ? 0 : clock.advance(to: context.date, toward: pace) * Self.calm
        // Large, its center near the top trailing corner, so most of it stands beyond the screen
        // and its lower leading quarter crosses it; it settles a little as it forms.
        let radius = max(size.width, size.height) * 0.8
        let center = CGPoint(x: size.width * 0.92, y: size.height * 0.02 - (1 - presence) * 6)
        // The site's hairline, its own alpha raised by the prominence, never past solid.
        let ink = WSTokens.Color.veilLine.resolve(in: environment)
        let alpha = min(1, Double(ink.opacity) * prominence)
        let pixels = Double(WSTokens.hairline * displayScale)
        // The near side's lines weigh a little more as the globe is held stronger.
        let near = pixels * (1 + 0.5 * max(0, prominence - 1))
        Rectangle()
          .colorEffect(
            ShaderLibrary.globe(
              .float2(center),
              .float(radius),
              .float2(sin(Self.tilt), cos(Self.tilt)),
              .float2(sin(Self.elevation), cos(Self.elevation)),
              .float3(Float(turn), Float(presence), Float(1 / displayScale)),
              .float2(Float(near), Float(pixels)),
              .float4(ink.linearRed, ink.linearGreen, ink.linearBlue, Float(alpha))
            )
          )
      }
    }
    .clipped()
  }
}

/// A backdrop's own time, which runs at the pace asked and eases toward a new one, so a change of
/// pace speeds or slows the motion rather than skipping it ahead: the glide the onboarding's backdrop
/// quickens and calms on. Read each frame.
final class BackdropClock {
  private var last: Date?
  private var speed: Double
  private(set) var time = 0.0
  /// How quickly the speed follows the pace asked: the share of the gap closed each second.
  private let ease: Double

  init(speed: Double = 1, ease: Double = 2.5) {
    self.speed = speed
    self.ease = ease
  }

  func advance(to now: Date, toward target: Double) -> Double {
    let step = last.map { min(0.1, now.timeIntervalSince($0)) } ?? 0
    last = now
    speed += (target - speed) * min(1, step * ease)
    time += step * speed
    return time
  }
}

/// Values that glide toward what is asked rather than jump, read each frame as the clock is: the
/// drawing's strength and color, so a screen can change its mood (the chat while it answers) and
/// the light shifts over a moment.
final class BackdropGlide {
  private var last: Date?
  private var values: [Double]?
  private let ease: Double

  init(ease: Double = 1.6) { self.ease = ease }

  func advance(to now: Date, toward target: [Double]) -> [Double] {
    let step = last.map { min(0.1, now.timeIntervalSince($0)) } ?? 0
    last = now
    guard var current = values, current.count == target.count else {
      values = target
      return target
    }
    for i in current.indices { current[i] += (target[i] - current[i]) * min(1, step * ease) }
    values = current
    return current
  }
}

/// A drawing, drawn by `Drawing.metal` at a point to the pixel and scaled up to the screen's own
/// density: at half that, the scenes' lines went soft and the whole read faint. It runs at 30
/// frames a second, and Reduce Motion shows one settled frame.
private struct Drawn: View {
  let drawing: BackdropDrawing
  let prominence: Double
  let pace: Double
  let hue: Color
  let formed: Bool
  @Environment(\.self) private var environment
  @Environment(\.colorScheme) private var scheme
  @Environment(\.decorativeMotion) private var decorativeMotion
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.layoutDirection) private var layoutDirection
  @State private var born = Date.now
  @State private var clock = BackdropClock()
  @State private var glide = BackdropGlide()

  /// Points per drawn pixel.
  private let coarse: CGFloat = 1
  /// The fade in, in seconds, as the site's `intro`: the tokens' `form`, for every drawing.
  private var intro: Double { WSTokens.Motion.form }

  var body: some View {
    GeometryReader { proxy in
      let size = proxy.size
      TimelineView(.animation(minimumInterval: 1.0 / 30, paused: !decorativeMotion || scenePhase != .active || reduceMotion)) { context in
        let elapsed = reduceMotion ? 8 : context.date.timeIntervalSince(born)
        let time = reduceMotion ? 8 : clock.advance(to: context.date, toward: pace)
        let ramp = formed ? 1 : min(1, elapsed / intro)
        let presence = ramp * ramp * (3 - 2 * ramp)
        let asked = hue.resolve(in: environment)
        let amber = WSTokens.Color.tileAmber.resolve(in: environment)
        // The strength and the color glide to a new one, as the pace does.
        let shown = reduceMotion
          ? [prominence, Double(asked.linearRed), Double(asked.linearGreen), Double(asked.linearBlue)]
          : glide.advance(to: context.date, toward: [prominence, Double(asked.linearRed), Double(asked.linearGreen), Double(asked.linearBlue)])
        Rectangle()
          .frame(width: size.width / coarse, height: size.height / coarse)
          .colorEffect(
            ShaderLibrary.drawing(
              .float2(size),
              .float(coarse),
              .float4(Float(time), Float(presence), Float(6 * shown[0]), scheme == .light ? 1 : 0),
              .float3(Float(shown[1]), Float(shown[2]), Float(shown[3])),
              .float3(amber.linearRed, amber.linearGreen, amber.linearBlue),
              .float2(Float(drawing.rawValue), layoutDirection == .rightToLeft ? 1 : 0)
            )
          )
          .drawingGroup()
          .environment(\.displayScale, 1)
          .scaleEffect(coarse, anchor: .topLeading)
      }
      .frame(width: size.width, height: size.height, alignment: .topLeading)
    }
    .clipped()
  }
}

/// A room that opens on a drawing, set on the first content of its scroll as the Quran's front
/// and Explore's globe are: the backdrop reaching up under the bar and the title, staying behind
/// at half speed and fading as the room scrolls, worked out each frame from where it stands in the
/// scroll (`visualEffect`). On a screen with no scroll it stands still.
struct DrawnHead: ViewModifier {
  let drawing: BackdropDrawing
  let hue: Color
  let inList: Bool
  let formed: Bool
  @State private var risen: CGFloat = 0

  private var artwork: some View {
    // The shelves stand beside the large title, a smaller drawing set lower: the upper shelf on
    // the title's row, clear of the bar's buttons, the lower one faded out before the first
    // tiles. Taller, it reached up into the toolbar behind the search button and down into the
    // tiles, which cut it off. The other scenes keep the room's head, below the status area.
    // A list's drawing (Communities') stands behind its search field and first card rather than
    // beside a title, so it holds the site's header strength, not a room's: at a room's it
    // drowned the field and the card in both appearances, and at the header's own it still stood
    // over the first region's name, so it is held under that.
    let shelves = drawing == .shelves
    return Backdrop(drawing: drawing, prominence: inList ? 0.5 : 1.5, softTop: inList, hue: hue, formed: formed)
      .frame(height: shelves ? WSTokens.Figure.section * 0.85 : WSTokens.Figure.hero * 1.2)
      .offset(y: shelves ? -WSTokens.Figure.section * 0.57 : -WSTokens.Figure.hero * 0.46)
  }

  @ViewBuilder
  func body(content: Content) -> some View {
    if inList {
      listHead(content)
    } else {
      content.background(alignment: .top) {
        artwork
          .visualEffect { content, proxy in
            let risen = max(0, -proxy.frame(in: .scrollView).minY)
            return content.offset(y: risen * 0.5).opacity(1 - min(1, risen / 360))
          }
          .allowsHitTesting(false)
      }
    }
  }

  // Keep the drawing with the List, whose first row can be replaced or leave the screen.
  @ViewBuilder
  private func listHead(_ content: Content) -> some View {
    let list = content.background(alignment: .top) {
      artwork
        .offset(y: -risen * 0.5)
        .opacity(1 - risen / 360)
        .transformEnvironment(\.decorativeMotion) { $0 = $0 && risen < 360 }
    }
    if #available(iOS 18, *) {
      list.onScrollGeometryChange(for: CGFloat.self) { geometry in
        min(360, max(0, geometry.contentOffset.y + geometry.contentInsets.top))
      } action: { _, offset in
        risen = offset
      }
    } else {
      list
    }
  }
}

extension View {
  /// Opens the room on a drawing. Set on the first content of a scroll, or use `inList` on the
  /// List or its loading container before the page background.
  func drawnHead(_ drawing: BackdropDrawing, hue: Color, inList: Bool = false, formed: Bool = false) -> some View {
    modifier(DrawnHead(drawing: drawing, hue: hue, inList: inList, formed: formed))
  }
}
