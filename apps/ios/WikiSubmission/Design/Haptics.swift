import SwiftUI
import UIKit

/// The app's haptics, one vocabulary for every screen: a view says what happened and this says how
/// it feels. Each plays through iOS's own feedback (UIKit's generators, SwiftUI's
/// `sensoryFeedback`), which plays only as the person's settings allow: nothing while System
/// Haptics is off in Sounds & Haptics, and nothing while the app is not in front. Core Haptics is
/// never used, since it plays past those settings.
@MainActor
enum Haptics {
  enum Kind {
    /// Something worth opening was opened: a sura's cover, a work, a community, a module. The
    /// firmest knock, as the step it begins is the largest.
    case open
    /// The action that leads acted: a send, a Continue.
    case tap
    /// A quieter action acted: a glass button, a control over the page.
    case press
    /// A value changed or a mark was passed: a chip chosen, a tab, a segment, a mark on the
    /// compass, a verse under the reader's moving finger.
    case selection
    /// Something came to rest where it was going: an answer written, the phone facing the Kaaba,
    /// the setup finished.
    case success
    /// Something did not go: an answer that failed.
    case failure

    /// The same feel for `sensoryFeedback`.
    var feedback: SensoryFeedback {
      switch self {
      case .open: .impact(weight: .heavy, intensity: Haptics.openIntensity)
      case .tap: .impact(weight: .medium)
      case .press: .impact(weight: .light)
      case .selection: .selection
      case .success: .success
      case .failure: .error
      }
    }
  }

  /// Heavy, a little short of full, so a card opened lands firmly without a thud.
  nonisolated static let openIntensity = 0.85

  private static let heavy = UIImpactFeedbackGenerator(style: .heavy)
  private static let medium = UIImpactFeedbackGenerator(style: .medium)
  private static let light = UIImpactFeedbackGenerator(style: .light)
  private static let choice = UISelectionFeedbackGenerator()
  private static let notice = UINotificationFeedbackGenerator()

  /// Plays a kind now, where it follows an action rather than a value a view can watch.
  static func play(_ kind: Kind) {
    switch kind {
    case .open: heavy.impactOccurred(intensity: openIntensity)
    case .tap: medium.impactOccurred()
    case .press: light.impactOccurred()
    case .selection: choice.selectionChanged()
    case .success: notice.notificationOccurred(.success)
    case .failure: notice.notificationOccurred(.error)
    }
  }

  /// Readies the generator for a kind about to play often, so the first of a run is not late.
  static func prepare(_ kind: Kind) {
    switch kind {
    case .open: heavy.prepare()
    case .tap: medium.prepare()
    case .press: light.prepare()
    case .selection: choice.prepare()
    case .success, .failure: notice.prepare()
    }
  }
}

extension View {
  /// Plays a kind as `trigger` changes.
  func haptic<T: Equatable>(_ kind: Haptics.Kind, trigger: T) -> some View {
    sensoryFeedback(kind.feedback, trigger: trigger)
  }

  /// Plays a kind as `trigger` changes and `condition` holds of the old and new values.
  func haptic<T: Equatable>(_ kind: Haptics.Kind, trigger: T, condition: @escaping (T, T) -> Bool) -> some View {
    sensoryFeedback(kind.feedback, trigger: trigger, condition: condition)
  }

  /// A button that plays a kind as it acts, laid on before the button's own style so a primitive
  /// carries its feel and no call site does: `felt(.tap).buttonStyle(.glassProminent)`. Nil
  /// leaves the button as it is.
  @ViewBuilder
  func felt(_ kind: Haptics.Kind?) -> some View {
    if let kind { buttonStyle(Felt(kind: kind)) } else { self }
  }
}

/// Plays its kind as the button acts, then draws the button in the style around it: a button made
/// inside a primitive style takes the next style out, so the look stays the primitive's. A
/// disabled button never acts, so it plays nothing. A tap gesture laid beside the button did not
/// fire on iOS 26's glass buttons.
private struct Felt: PrimitiveButtonStyle {
  let kind: Haptics.Kind

  func makeBody(configuration: Configuration) -> some View {
    Button(role: configuration.role) {
      Haptics.play(kind)
      configuration.trigger()
    } label: {
      configuration.label
    }
  }
}

/// A selection tick each time a row comes into a scroll's view while the person moves it
/// (dragged, or gliding on from a flick), as a picker's wheel ticks, and never while the app moves
/// it to a place. Rows come faster than a finger can feel in a flick, so it ticks at most every
/// `gap`. Held by reference, so a row seen changes no state a view is drawn from.
@MainActor
final class ScrollTicks {
  /// Whether the person is moving the scroll, from its phase.
  fileprivate var byHand = false
  private var visible: Set<AnyHashable> = []
  private var last = Date.distantPast
  private let gap: TimeInterval = 0.07

  /// The rows in view now: a row new among them ticks.
  fileprivate func see(_ ids: [AnyHashable]) {
    let now = Set(ids)
    defer { visible = now }
    guard byHand, !now.isSubset(of: visible), Date.now.timeIntervalSince(last) >= gap else { return }
    last = .now
    Haptics.play(.selection)
  }
}

extension View {
  /// Ticks as rows of this scroll's target layout come into view under the person's hand, from
  /// iOS 18, where a scroll reports its phase and its rows in view. Before, a hand cannot be told
  /// from the app's own glide, so nothing ticks.
  @ViewBuilder
  func scrollTicks<ID: Hashable & Sendable>(_ ticks: ScrollTicks, idType: ID.Type) -> some View {
    if #available(iOS 18, *) {
      onScrollPhaseChange { _, phase in
        ticks.byHand = phase == .interacting || phase == .decelerating
        if ticks.byHand { Haptics.prepare(.selection) }
      }
      .onScrollTargetVisibilityChange(idType: idType) { ids in ticks.see(ids.map(AnyHashable.init)) }
    } else {
      self
    }
  }
}
