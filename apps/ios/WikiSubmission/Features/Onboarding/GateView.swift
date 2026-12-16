import SwiftUI
import WSTokens

/// What stands before the app: the onboarding, a sequence of stages over one backdrop. On a first
/// launch it sets the phone up, whoever is holding it: the welcome (a sign-in or a guest), what the
/// old app left, for someone coming from it (`EarlierStep`), then for an account that has not given
/// its religion the question, or else the arrival with its sync; then the city, the community
/// for a Submitter who gave it (after the city, so the ones near it lead), notifications, and
/// Ready, a summary every path ends on. A sign-in made
/// later, from Settings, puts in the account's stages alone. Between stages, and on the way into
/// the app, the words fade out and each scene gives way to the next. The welcome takes the
/// passage once on the way in. After the last stage the gate fades away
/// as the rooms fade in.
struct GateView: View {
  /// A first launch, which sets the phone up; a later sign-in shows the account's stages alone.
  var firstRun = true
  /// Called once the last stage is done.
  let finish: () -> Void
  @Environment(Session.self) private var session
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var shown: Stage?
  @State private var moving = false
  @State private var route: OnboardingBackdrop.Route = .resting(.passage)
  @State private var earlier: EarlierApp?

  enum Stage {
    case welcome, earlier, religion, community, arrival, city, notifications, ai, ready

    var scene: OnboardingBackdrop.Scene {
      switch self {
      case .welcome: .entrance
      // Ready ends where the arrival stands, in the room of tall panes.
      case .earlier, .religion, .arrival, .ready: .gallery
      case .city: .horizon
      case .community: .town
      case .notifications: .signals
      case .ai: .folds
      }
    }
  }

  /// Time to see the passage after going through the door.
  private static let entrancePause = 0.24

  var body: some View {
    ZStack {
      switch shown {
      case .welcome: OnboardingView { go(after: .welcome) }.transition(.opacity)
      case .earlier:
        if let earlier { EarlierStep(found: earlier) { go(after: .earlier) }.transition(.opacity) }
      case .religion: ReligionStep { go(after: .religion, gave: $0) }.transition(.opacity)
      case .community: CommunityStep { go(after: .community) }.transition(.opacity)
      case .arrival: ArrivalView { go(after: .arrival) }.transition(.opacity)
      case .city: CityStep { go(after: .city) }.transition(.opacity)
      case .notifications: NotificationsStep { go(after: .notifications) }.transition(.opacity)
      case .ai: AIConsentStep { go(after: .ai) }.transition(.opacity)
      case .ready: ReadyStep { go(after: .ready) }.transition(.opacity)
      case nil: Color.clear
      }
    }
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.form), value: shown)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(alignment: .top) {
      GeometryReader { proxy in
        OnboardingBackdrop(route: route, crossing: moving)
          .frame(height: proxy.size.height * 0.6)
      }
      .ignoresSafeArea()
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
    .task {
      earlier = EarlierApp.read()
      // A sign-in from elsewhere enters its stages as one from the welcome does, through the
      // backdrop alone, which gives the account a moment to come in.
      if shown == nil, !moving {
        if session.arriving || session.user != nil {
          move(to: afterWelcome)
        } else {
          route = .resting(.entrance)
          shown = .welcome
        }
      }
    }
    // A sign-in from the welcome: what follows a sign-in comes in next.
    .onChange(of: session.arriving) { _, arriving in
      guard arriving, shown == .welcome else { return }
      // The system's sign-in sheet lowers first, so its motion and the welcome's fade never run
      // over each other.
      Task {
        try? await Task.sleep(for: .seconds(0.45))
        guard shown == .welcome else { return }
        move(to: afterWelcome)
      }
    }
  }

  /// After the welcome, by a sign-in or as a guest: what the old app left, while it waits to be
  /// offered, then the account's stages.
  private func afterWelcome() async -> Stage? {
    if earlier != nil { return .earlier }
    return await afterEarlier()
  }

  /// The account's stages, once the profile is in: the religion, for an account that has not
  /// given one, else the arrival with the sync. One that asks shows no sync; the account comes in
  /// behind it all the same. A profile that cannot be read goes to the arrival, which says so. A
  /// guest goes on to the phone's own stages.
  private func afterEarlier() async -> Stage? {
    guard session.user != nil else { return setup }
    // Long enough for a slow profile: one not in by then goes to the arrival, so an account yet to
    // give a religion would not be asked. On a quick connection it is in long before.
    let deadline = Date.now.addingTimeInterval(4)
    while !session.profileSettled, Date.now < deadline { try? await Task.sleep(for: .milliseconds(100)) }
    guard let profile = session.profile else { return .arrival }
    return profile.religion == nil ? .religion : .arrival
  }

  /// The phone's own stages, on a first launch: the city, where there is none or an account brought
  /// one back that does not follow this phone yet (`LocationAccess.asksCity`), then notifications;
  /// a later sign-in goes into the app.
  private var setup: Stage? {
    guard firstRun else { return nil }
    let kept = LocalStore.shared.contents
    return LocationAccess.asksCity(place: kept.place, follows: kept.followsLocation, status: LocationAccess.shared.status)
      ? .city : .notifications
  }

  /// Whether a Submitter is asked for a community: given here, and not yet chosen.
  @State private var asksCommunity = false

  /// The stage after `stage`, or none when the onboarding is done. Giving Submitter asks for a
  /// community, after the city on a first launch, so the ones near it lead; at once on a later
  /// sign-in, which has the city already.
  private func go(after stage: Stage, gave religion: Religion? = nil) {
    switch stage {
    case .welcome: move(to: afterWelcome)
    case .earlier:
      // Answered once is answered: a later pass through the welcome (a sign-in under the gate)
      // never offers it again, whether or not the record has left the disk yet.
      earlier = nil
      move(to: afterEarlier)
    case .arrival: move(to: setup)
    case .religion:
      asksCommunity = religion == .submitter && session.profile?.communityID == nil
      move(to: setup ?? (asksCommunity ? .community : nil))
    case .city: move(to: asksCommunity ? .community : .notifications)
    case .community:
      asksCommunity = false
      move(to: firstRun ? .notifications : nil)
    case .notifications: move(to: .ai)
    case .ai: move(to: .ready)
    case .ready: move(to: nil)
    }
  }

  private func move(to next: Stage?) { move { next } }

  /// The words fade while the next step is being worked out.
  private func move(to next: @escaping @MainActor () async -> Stage?) {
    guard !moving else { return }
    let began = Date.now
    let throughEntrance = route.scene == .entrance && !reduceMotion
    let textReady = began.addingTimeInterval(WSTokens.Motion.form + (throughEntrance ? Self.entrancePause : 0))
    moving = true
    if throughEntrance { route = route.advancing(to: .passage, at: began) }
    shown = nil

    Task {
      let next = await next()
      if let next {
        // A quick tap on an entering step can fade its words while the artwork settles.
        await wait(until: throughEntrance || reduceMotion ? textReady : route.settlesAt)
        route = route.advancing(to: next.scene, at: .now)
      }
      await wait(until: textReady)
      if let next {
        moving = false
        shown = next
      } else {
        finish()
      }
    }
  }

  private func wait(until date: Date?) async {
    guard let remaining = date?.timeIntervalSinceNow, remaining > 0 else { return }
    try? await Task.sleep(for: .seconds(remaining))
  }
}

#Preview { GateView {}.previewEnvironment() }
