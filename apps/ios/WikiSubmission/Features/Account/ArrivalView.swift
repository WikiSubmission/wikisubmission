import SwiftUI
import WSTokens

/// After a sign-in, from the welcome or anywhere in the app: the person greeted by name, large, at
/// the top, and beneath it each part of their account as it comes in, one by one, each entering
/// only once it is done so nothing on the screen moves, then Continue. It is the
/// gate's second content (`GateView`): after the welcome it takes the welcome's place over the
/// same backdrop.
struct ArrivalView: View {
  /// Continue, once every step has settled.
  let done: () -> Void
  @Environment(Session.self) private var session
  @State private var appeared = false
  /// The name the greeting was set with, kept, so it never sets itself again.
  @State private var name: String?
  /// The greeting enters once the name is known, or the profile has come in without one, so it
  /// never says "Welcome" and then changes; the steps follow it.
  @State private var greeted = false

  /// When each part enters, in seconds after the screen appears: the greeting once the screen has
  /// faded in, then the steps from `steps`, a beat apart, as each is done (`Session.reveal`).
  private enum Cue {
    static let greeting = 0.2
    static let steps = 0.9
    static let step = 0.3
  }

  private var profileSettled: Bool {
    session.steps.first { $0.kind == .profile }?.state.isSettled ?? false
  }

  /// The steps done, in their order, less those that found nothing to bring.
  private var settled: [SyncStep] { session.steps.filter { $0.state.isSettled && $0.state != .empty } }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      WelcomeHeading(name: name)
        .entering(greeted, after: Cue.greeting, rise: false)
      .padding(.top, WSTokens.Space.xl)
      .padding(.bottom, WSTokens.Space.lg)

      // Each step enters below the last once it is done, so the list only grows at its foot,
      // and the newest is kept in view as it grows with what an account keeps.
      ScrollViewReader { proxy in
        ScrollView {
          VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
            ForEach(settled) { step in
              StepRow(step: step)
                .id(step.id)
                .transition(.opacity.combined(with: .offset(y: WSTokens.Motion.rise)))
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.vertical, WSTokens.Space.sm)
          .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.form), value: settled.count)
        }
        .scrollIndicators(.hidden)
        .scrollBounceBehavior(.basedOnSize)
        .onChange(of: settled.last?.id) { _, newest in
          guard let newest else { return }
          withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) {
            proxy.scrollTo(newest, anchor: .bottom)
          }
        }
      }

      Button {
        done()
      } label: {
        Text("Continue").frame(maxWidth: .infinity)
      }
      .primaryAction()
      .opacity(session.synced ? 1 : 0)
      .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.form), value: session.synced)
      .disabled(!session.synced)
      .padding(.top, WSTokens.Space.md)
      .padding(.bottom, WSTokens.Space.md)
    }
    .pageGutter(WSTokens.Space.xl)
    .frame(maxWidth: WSTokens.Screen.sheet, maxHeight: .infinity, alignment: .topLeading)
    .frame(maxWidth: .infinity)
    .onAppear { appeared = true }
    .task {
      // A later sign-in brings no name from Apple, so the profile is waited for, a little.
      let deadline = Date.now.addingTimeInterval(2.5)
      while session.firstName == nil, !profileSettled, Date.now < deadline {
        try? await Task.sleep(for: .milliseconds(100))
      }
      name = session.firstName
      greeted = true
      session.reveal(from: .now.addingTimeInterval(Cue.steps - Cue.greeting), every: Cue.step)
    }
  }
}

/// A step done: its title, what it found, and its mark. Shown only once settled, so it never
/// changes size on the screen.
private struct StepRow: View {
  let step: SyncStep

  var body: some View {
    HStack(alignment: .center, spacing: WSTokens.Space.md) {
      VStack(alignment: .leading, spacing: 2) {
        Text(step.kind.title)
          .role(WSTokens.Role.label)
          .foregroundStyle(WSTokens.Color.ink1)
        if let detail {
          Text(detail)
            .role(WSTokens.Role.subhead)
            .foregroundStyle(WSTokens.Color.ink3)
        }
      }
      Spacer(minLength: 0)
      mark.frame(width: WSTokens.Icon.lg, height: WSTokens.Icon.lg)
    }
    .accessibilityElement(children: .combine)
  }

  private var detail: String? {
    switch step.state {
    case .done(let found): found
    case .failed: String(localized: "Not reached. It will try again later.")
    case .waiting, .working, .empty: nil
    }
  }

  @ViewBuilder private var mark: some View {
    if case .failed = step.state {
      Image(systemName: "exclamationmark.circle").foregroundStyle(WSTokens.Color.ink3)
    } else {
      Image(systemName: "checkmark.circle.fill").foregroundStyle(WSTokens.Color.success)
    }
  }
}

#Preview { ArrivalView {}.background(WSTokens.Color.page).previewEnvironment() }
