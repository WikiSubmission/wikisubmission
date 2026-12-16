import SwiftUI
import UserNotifications
import WSTokens

/// The onboarding's last stage on a first launch, the same for every path: what the phone is now
/// set up with, a row each in the arrival's manner (who is signed in or that they came in as a
/// guest, their religion, the city, the notifications, and the bookmarks when there are some, from
/// the account or the earlier app), then Continue into the app. What was left for later says so,
/// and Settings changes any of it.
struct ReadyStep: View {
  let done: () -> Void
  @Environment(Session.self) private var session
  @State private var appeared = false
  @AppStorage(AIConsent.key) private var aiPermission = ""

  private struct Row: Identifiable {
    let title: LocalizedStringResource
    let detail: String
    let set: Bool
    var id: String { String(localized: title) }
  }

  private var rows: [Row] {
    let store = LocalStore.shared.contents
    var rows: [Row] = []
    if session.user != nil {
      rows.append(Row(title: "Account", detail: session.profile?.displayName ?? session.profile?.email ?? session.user?.email ?? "", set: true))
      let religion = session.profile?.religion.flatMap(Religion.init(stored:))
      rows.append(Row(title: "Religion", detail: religion.map { String(localized: $0.label) } ?? String(localized: "Not given"), set: religion != nil))
    } else {
      // Coming in as a guest is a choice made, not a step missed.
      rows.append(Row(title: "Account", detail: String(localized: "Guest. Sign in from Settings any time."), set: true))
    }
    rows.append(Row(title: "City", detail: store.place?.label ?? String(localized: "Not set"), set: store.place != nil))
    let allowed = Notifications.shared.allowed
    let paused = Notifications.shared.paused
    let on = NotifyGroup.welcomed.filter { Notifications.shared.choices[$0] ?? true }
    rows.append(Row(
      title: "Notifications",
      // An account may come back with everything paused, which no switch here says.
      detail: allowed && paused ? String(localized: "Paused") : allowed && !on.isEmpty
        ? on.map { String(localized: $0.title) }.formatted(.list(type: .and))
        : String(localized: "Off"),
      set: allowed && !paused && !on.isEmpty
    ))
    rows.append(Row(
      title: "SubmissionAI",
      // On or Off, plainly: what it is on for is the feature's own to say.
      detail: aiPermission == "allowed" ? String(localized: "On") : String(localized: "Off"),
      set: aiPermission == "allowed"
    ))
    // Only when some came, from the account or the earlier app; none is nothing to report.
    if !store.bookmarks.isEmpty {
      rows.append(Row(title: "Bookmarks", detail: String(localized: "\(store.bookmarks.count) kept"), set: true))
    }
    return rows
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text("Ready")
        .role(WSTokens.Role.display)
        .foregroundStyle(WSTokens.Color.ink1)
        .accessibilityAddTraits(.isHeader)
        .padding(.top, WSTokens.Space.xl)
        .padding(.bottom, WSTokens.Space.lg)
        .entering(appeared, after: 0.4)

      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
            HStack(alignment: .center, spacing: WSTokens.Space.md) {
              VStack(alignment: .leading, spacing: 2) {
                Text(row.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
                Text(row.detail).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
              }
              Spacer(minLength: 0)
              Image(systemName: row.set ? "checkmark.circle.fill" : "circle.dashed")
                .foregroundStyle(row.set ? WSTokens.Color.success : WSTokens.Color.ink3)
                .frame(width: WSTokens.Icon.lg, height: WSTokens.Icon.lg)
            }
            .accessibilityElement(children: .combine)
            .entering(appeared, after: 0.9 + Double(index) * 0.22)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, WSTokens.Space.sm)
      }
      .scrollIndicators(.hidden)
      .scrollBounceBehavior(.basedOnSize)

      Button(action: done) {
        Text("Continue").frame(maxWidth: .infinity)
      }
      // The setup finished, felt as it is.
      .primaryAction(feel: .success)
      .padding(.vertical, WSTokens.Space.md)
      .entering(appeared, after: 0.9 + Double(rows.count) * 0.22)
    }
    .pageGutter(WSTokens.Space.xl)
    .frame(maxWidth: WSTokens.Screen.sheet, maxHeight: .infinity, alignment: .topLeading)
    .frame(maxWidth: .infinity)
    .onAppear { appeared = true }
    .task { await Notifications.shared.refreshStatus() }
  }
}

#Preview { ReadyStep {}.background(WSTokens.Color.page).previewEnvironment() }
