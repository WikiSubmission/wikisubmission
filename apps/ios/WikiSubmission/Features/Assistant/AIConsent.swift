import SwiftUI
import WSTokens

enum AIConsent {
  static let key = "ws.ai.permission.v1"
  static func allowed(in defaults: UserDefaults = .standard) -> Bool {
    defaults.string(forKey: key) == "allowed"
  }
  static func requirePermission(in defaults: UserDefaults = .standard) throws {
    guard allowed(in: defaults) else { throw CancellationError() }
  }
}

/// The same choice in onboarding and when revisited from Settings, chat or search: on the backdrop
/// as onboarding stands, which the stage was drawn for, and without the drag indicator, since
/// the choice at its foot is how it closes.
struct AIConsentSheet: View {
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    AIConsentStep { dismiss() }
      .background(alignment: .top) {
        GeometryReader { proxy in
          Backdrop(prominence: 1.3)
            .frame(height: proxy.size.height * 0.6)
        }
        .ignoresSafeArea()
      }
      .pageBackground()
      .presentationDetents([.large])
      .presentationDragIndicator(.hidden)
  }
}

/// SubmissionAI's stage, as Notifications stands (`NotificationsStep`): the name and a line that
/// says what turning it on gives, then what it does and how it keeps a person's privacy, a glyph
/// bare on the backdrop beside each, entering one after another; at the foot, the line that names
/// who processes what is sent, with the privacy policy, and the choice. The same stage opens as a
/// sheet from Settings, chat and search (`AIConsentSheet`).
struct AIConsentStep: View {
  let done: () -> Void
  @State private var appeared = false
  @AppStorage(AIConsent.key) private var permission = ""

  /// When each part enters, in seconds after the stage appears, as Notifications' parts do.
  private enum Cue {
    static let title = 0.4
    static let rows = 0.9
    static let step = 0.22
  }

  private struct Point: Identifiable {
    let symbol: String
    let title: LocalizedStringKey
    let detail: LocalizedStringKey
    var id: String { symbol }
  }

  /// What it does, then how it keeps a person's privacy, each said briefly.
  private static let points: [Point] = [
    Point(symbol: "sparkles", title: "Answers and passages",
          detail: "Ask questions and find passages by meaning, with sources."),
    Point(symbol: "person.crop.circle.badge.xmark", title: "Never your name or email",
          detail: "Account details are never sent."),
    Point(symbol: "lock.shield", title: "Not used to train AI",
          detail: "Providers don't train on what you send."),
  ]

  /// Who processes what is sent, with the privacy policy, set as the welcome sets its agreement.
  private static var disclosure: AttributedString {
    var text = AttributedString(localized: "Your questions and searches are processed by OpenAI and Anthropic. Privacy Policy")
    if let policy = text.range(of: String(localized: "Privacy Policy")) {
      text[policy].link = AppConfig.siteURL.appending(path: "legal/privacy")
    }
    return text
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
            Text("SubmissionAI")
              .role(WSTokens.Role.display)
              .foregroundStyle(WSTokens.Color.ink1)
              .accessibilityAddTraits(.isHeader)
            Text("Turn it on to ask questions and search by meaning.")
              .role(WSTokens.Role.lead)
              .foregroundStyle(WSTokens.Color.ink2)
          }
          .entering(appeared, after: Cue.title)
          VStack(spacing: WSTokens.Space.md) {
            ForEach(Array(Self.points.enumerated()), id: \.element.id) { index, point in
              HStack(alignment: .top, spacing: WSTokens.Space.md) {
                Image(systemName: point.symbol)
                  .font(.title3)
                  .foregroundStyle(WSTokens.Color.ink1)
                  .frame(width: WSTokens.Space.xl)
                  .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                  Text(point.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
                  Text(point.detail).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
              }
              .frame(minHeight: WSTokens.Space.hit)
              .accessibilityElement(children: .combine)
              .entering(appeared, after: Cue.rows + Double(index) * Cue.step)
            }
          }
        }
        .padding(.top, WSTokens.Space.xl)
        .padding(.bottom, WSTokens.Space.md)
      }
      .scrollIndicators(.hidden)
      .bareScrollEdges()
      .scrollBounceBehavior(.basedOnSize)

      VStack(spacing: WSTokens.Space.sm) {
        Button { choose("allowed") } label: {
          Text("Enable AI").frame(maxWidth: .infinity)
        }
        .primaryAction()
        Button { choose("declined") } label: {
          Text("Not now").frame(maxWidth: .infinity)
        }
        .glassAction()
        Text(Self.disclosure)
          .role(WSTokens.Role.caption)
          .foregroundStyle(WSTokens.Color.ink3)
          .tint(WSTokens.Color.accent)
          .multilineTextAlignment(.center)
      }
      .padding(.vertical, WSTokens.Space.md)
      .entering(appeared, after: Cue.rows + Double(Self.points.count) * Cue.step)
    }
    .pageGutter(WSTokens.Space.xl)
    .frame(maxWidth: WSTokens.Screen.sheet, maxHeight: .infinity, alignment: .topLeading)
    .frame(maxWidth: .infinity)
    .onAppear { appeared = true }
  }

  private func choose(_ value: String) {
    permission = value
    done()
  }
}

/// SubmissionAI in Settings, one section shown whole once it is ready rather than a spinner
/// beneath it: Turn on SubmissionAI, which opens the same stage as onboarding (`AIConsentSheet`),
/// or while it is on the day's allowance (`AllowanceCards`) in a section of its own over Chats (a
/// signed-in reader's) and Turn off SubmissionAI; beneath, when the allowance turns, since what is
/// sent and to whom is said where the chat opens. With AI off there
/// is nothing to read, so it shows at once. The button's section always stands, its rows and words
/// waiting until ready. Settings loads the allowance and raises the sheet (`turnOn`), since a
/// section with no rows yet is never drawn.
struct AIConsentSettings: View {
  let signedIn: Bool
  let turnOn: () -> Void
  /// Opens Chats, a signed-in reader's kept conversations, from over the button that turns it off.
  var chats: (() -> Void)?
  @AppStorage(AIConsent.key) private var permission = ""
  @State private var confirmingOff = false
  private let store = AllowanceStore.shared

  private var on: Bool { permission == "allowed" }
  /// Ready once the allowance is read or could not be, or when there is none to read.
  private var ready: Bool { !on || store.allowance != nil || store.failed }

  var body: some View {
    // The day's usage as a section of its own, standing on the page over the button's group, so
    // neither is cut by the other's rounding.
    if ready, on {
      Section {
        if let allowance = store.allowance {
          AllowanceCards(allowance: allowance, signedIn: signedIn)
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets())
        } else {
          EmptyState("Usage could not be read.") {
            Button("Try again") { Task { await store.load(signedIn: signedIn) } }
              .glassAction(size: .small)
          }
          .emptyRow()
        }
      } header: {
        Text("SubmissionAI")
      }
      // Close over the button it belongs with.
      .listSectionSpacing(WSTokens.Space.sm)
    }
    Section {
      if ready {
        if on {
          if signedIn, let chats {
            Button(action: chats) {
              Label("Chats", systemImage: "bubble.left.and.bubble.right")
            }
          }
          Button("Turn off SubmissionAI", role: .destructive) { confirmingOff = true }
            .confirmationDialog("Turn off SubmissionAI?", isPresented: $confirmingOff, titleVisibility: .visible) {
              Button("Turn off", role: .destructive) {
                withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { permission = "declined" }
              }
              Button("Cancel", role: .cancel) {}
            } message: {
              Text("Chat and search by meaning stop on this device. Turn it on again any time.")
            }
        } else {
          Button("Turn on SubmissionAI", action: turnOn)
        }
      }
    } header: {
      if ready, !on { Text("SubmissionAI") }
    } footer: {
      if ready, on, let resets = store.allowance?.resets {
        Text(signedIn ? "Usage resets \(AllowanceStore.describe(resets))." : "Usage resets \(AllowanceStore.describe(resets)). Sign in for more.")
      }
    }
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: ready)
  }

}
