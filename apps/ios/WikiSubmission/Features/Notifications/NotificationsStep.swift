import SwiftUI
import UserNotifications
import WSTokens

/// The onboarding's step for notifications, for everyone, signed in or not: what can come, each
/// group a switch, on unless turned off, as the site's Notifications page has them, then the one
/// ask. Where iOS already allows them (the old app was allowed, and the permission stays with the
/// app), it says so and keeps the switches, which start fresh, as every choice does; where iOS has
/// them off, it says where to turn them on. The city comes before it (`CityStep`).
struct NotificationsStep: View {
  let done: () -> Void
  @Environment(Session.self) private var session
  @State private var choices = Notifications.shared.choices
  /// The switches as they stood when the step opened: the account's own when signed in.
  @State private var opening = Notifications.shared.choices
  @State private var status = Notifications.shared.status
  @State private var working = false
  @Environment(\.openURL) private var openURL
  @State private var appeared = false

  private enum Cue {
    static let title = 0.4
    static let rows = 0.9
    static let step = 0.22
  }

  private var allowed: Bool { [.authorized, .provisional, .ephemeral].contains(status) }
  private var off: Bool { status == .denied }

  private var needsCity: Bool {
    !off && LocalStore.shared.contents.place == nil && NotifyGroup.welcomed.contains { $0.needsCity && choices[$0] == true }
  }

  private var lead: LocalizedStringKey {
    if allowed { return "Notifications are on. Choose what reaches you." }
    if off { return "Notifications are off for WikiSubmission. Turn them on in iOS Settings to choose what reaches you." }
    return "Choose what reaches you. Settings changes it any time."
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
            Text("Notifications")
              .role(WSTokens.Role.display)
              .foregroundStyle(WSTokens.Color.ink1)
            Text(lead)
              .role(WSTokens.Role.lead)
              .foregroundStyle(WSTokens.Color.ink2)
          }
          .entering(appeared, after: Cue.title)
          // The groups as the welcome sets its rooms: each symbol bare on the backdrop, no card or
          // tile behind it, its words beside it, and its switch.
          VStack(spacing: WSTokens.Space.md) {
            ForEach(Array((off ? [] : NotifyGroup.welcomed).enumerated()), id: \.element) { index, group in
              Toggle(isOn: binding(for: group)) {
                HStack(alignment: .top, spacing: WSTokens.Space.md) {
                  Image(systemName: group.symbol)
                    .font(.title3)
                    .foregroundStyle(WSTokens.Color.ink1)
                    .frame(width: WSTokens.Space.xl)
                    .accessibilityHidden(true)
                  VStack(alignment: .leading, spacing: 2) {
                    Text(group.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
                    Text(group.detail).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
                  }
                }
              }
              .tint(WSTokens.Color.tinted)
              .frame(minHeight: WSTokens.Space.hit)
              .entering(appeared, after: Cue.rows + Double(index) * Cue.step)
            }
          }
          if needsCity {
            Text("Prayer times and fasting are timed for your city, which Practices and Settings set.")
              .role(WSTokens.Role.caption)
              .foregroundStyle(WSTokens.Color.ink3)
              .transition(.opacity)
              // After the last row, in the same step, as everything here enters.
              .entering(appeared, after: Cue.rows + Double(NotifyGroup.welcomed.count) * Cue.step)
          }
        }
        .padding(.top, WSTokens.Space.xl)
        .padding(.bottom, WSTokens.Space.md)
        .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: needsCity)
      }
      .scrollIndicators(.hidden)
      // Room either side for what draws past its frame (a switch's glass, a card's edge), so the
      // scroll's bounds at the page's margin never trim it; the content keeps its place.
      .contentMargins(.horizontal, WSTokens.Space.sm, for: .scrollContent)
      .bareScrollEdges()
      .padding(.horizontal, -WSTokens.Space.sm)
      .scrollBounceBehavior(.basedOnSize)

      VStack(spacing: WSTokens.Space.sm) {
        if allowed {
          Button {
            Task { await keep() }
          } label: {
            BusyLabel(title: "Continue", busy: working)
          }
          .primaryAction()
          .disabled(working)
        } else if off {
          Button(action: done) {
            Text("Continue").frame(maxWidth: .infinity)
          }
          .primaryAction()
          Button {
            if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
          } label: {
            Text("Open Settings").frame(maxWidth: .infinity)
          }
          .glassAction()
        } else {
          Button {
            Task { await turnOn() }
          } label: {
            BusyLabel(title: "Turn on notifications", busy: working)
          }
          .primaryAction()
          .disabled(working || !choices.values.contains(true))
          Button(action: done) {
            Text("Not now").frame(maxWidth: .infinity)
          }
          .glassAction()
          .disabled(working)
        }
      }
      .padding(.vertical, WSTokens.Space.md)
      .entering(appeared, after: Cue.rows + Double(NotifyGroup.welcomed.count + 1) * Cue.step)
    }
    .pageGutter(WSTokens.Space.xl)
    .frame(maxWidth: WSTokens.Screen.sheet, maxHeight: .infinity, alignment: .topLeading)
    .frame(maxWidth: .infinity)
    .onAppear { appeared = true }
    // Signed in, the switches start from the account's preferences, so turning on changes nothing
    // the person did not change here.
    .task {
      await Notifications.shared.refreshStatus()
      status = Notifications.shared.status
      if session.user != nil, let account = await Notifications.shared.accountChoices() {
        choices = account.choices
        opening = account.choices
      }
    }
  }

  private func binding(for group: NotifyGroup) -> Binding<Bool> {
    Binding(
      get: { choices[group] ?? true },
      set: { choices[group] = $0 }
    )
  }

  /// The groups to write: signed in, only what changed here; a guest's device has none of its
  /// choices yet.
  private var changed: Set<NotifyGroup> {
    session.user != nil ? Set(NotifyGroup.welcomed.filter { choices[$0] != opening[$0] }) : Set(NotifyGroup.welcomed)
  }

  /// Keeps the choices, then asks iOS. Whatever the answer, the onboarding goes on.
  private func turnOn() async {
    working = true
    defer { working = false }
    await Notifications.shared.choose(choices, changed: changed)
    _ = await Notifications.shared.requestPermission()
    done()
  }

  /// iOS already allows them: the choices alone are kept.
  private func keep() async {
    working = true
    defer { working = false }
    await Notifications.shared.choose(choices, changed: changed)
    done()
  }
}

#Preview { NotificationsStep {}.background(WSTokens.Color.page).previewEnvironment() }
