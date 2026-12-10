import SwiftUI
import WSTokens

/// The view through the gate. The artwork stays mounted as the words and scenes change.
struct OnboardingBackdrop: View {
  // These are the scene numbers used by onboardingJourney in Drawing.metal.
  enum Scene: Int {
    case entrance, passage, gallery, horizon, town, signals, folds
  }

  enum Route {
    case resting(Scene)
    case advancing(from: Scene, to: Scene, since: Date)

    var scene: Scene {
      switch self {
      case .resting(let scene), .advancing(_, let scene, _): scene
      }
    }

    var settlesAt: Date? {
      guard case .advancing(_, _, let since) = self else { return nil }
      return since.addingTimeInterval(WSTokens.Motion.form)
    }

    func advancing(to next: Scene, at time: Date) -> Route {
      scene == next ? self : .advancing(from: scene, to: next, since: time)
    }

    func frame(at time: Date, still: Bool) -> (from: Scene, to: Scene, progress: Double) {
      if !still, case .advancing(let from, let to, let since) = self {
        let progress = OnboardingBackdrop.ease(time.timeIntervalSince(since) / WSTokens.Motion.form)
        if progress < 1 { return (from, to, progress) }
      }
      return (scene, scene, 1)
    }
  }

  let route: Route
  let crossing: Bool
  @Environment(\.self) private var environment
  @Environment(\.colorScheme) private var scheme
  @Environment(\.layoutDirection) private var layout
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.decorativeMotion) private var decorativeMotion
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var born = Date.now
  @State private var clock = BackdropClock()

  var body: some View {
    GeometryReader { proxy in
      TimelineView(.animation(minimumInterval: 1.0 / 30, paused: !decorativeMotion || scenePhase != .active || reduceMotion)) { context in
        let now = context.date
        let elapsed = now.timeIntervalSince(born)
        let frame = route.frame(at: now, still: reduceMotion)
        let traveling = crossing || frame.from != frame.to
        let gentle = frame.to == .horizon || frame.from == .folds || frame.to == .folds
        let speed = traveling ? (gentle ? 1.25 : 2.5) : 1
        let time = reduceMotion ? 8 : clock.advance(to: now, toward: speed)
        let presence = reduceMotion ? 1 : Self.ease(elapsed / 0.6)
        let approach = frame.from == .entrance && frame.to == .passage ? frame.progress : 0
        let door = reduceMotion ? 1 : max(Self.ease((elapsed - 0.42) / 1.3), approach)
        let accent = WSTokens.Color.accent.resolve(in: environment)
        let amber = WSTokens.Color.tileAmber.resolve(in: environment)
        Rectangle()
          .colorEffect(
            ShaderLibrary.onboardingJourney(
              .float2(proxy.size),
              .float4(Float(time), Float(presence), layout == .rightToLeft ? 1 : 0, scheme == .light ? 1 : 0),
              .float4(Float(frame.from.rawValue), Float(frame.to.rawValue), Float(frame.progress), Float(door)),
              .float3(accent.linearRed, accent.linearGreen, accent.linearBlue),
              .float3(amber.linearRed, amber.linearGreen, amber.linearBlue)
            )
          )
          .drawingGroup()
          .environment(\.displayScale, 1)
      }
    }
    .clipped()
    .mask {
      LinearGradient(
        stops: [.init(color: .black, location: 0), .init(color: .black, location: 0.55), .init(color: .clear, location: 1)],
        startPoint: .top, endPoint: .bottom
      )
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  // Pure arithmetic, so the route's frame, which is not on the main actor, can call it.
  private nonisolated static func ease(_ progress: Double) -> Double {
    let x = min(1, max(0, progress))
    return x * x * (3 - 2 * x)
  }
}
