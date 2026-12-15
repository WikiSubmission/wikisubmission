import Observation
import SwiftUI
import WSTokens

/// What SubmissionAI allows today: messages and deeper answers, how many are used, and when the
/// day turns. An account's is read from the database (`my_ai_allowance`); a guest's is counted by
/// their address, which only the ai service sees, so it is read there (`?task=allowance`), in the
/// same shape. Shared between Settings, which shows it among the account's facts, and the chat,
/// whose bar shows how close the limit is.
@MainActor @Observable
final class AllowanceStore {
  static let shared = AllowanceStore()

  struct Allowance: Decodable, Hashable {
    let messages: Int
    let deeper: Int
    let messagesUsed: Int
    let deeperUsed: Int
    let resetsAt: String?

    var messagesLeft: Int { max(0, messages - messagesUsed) }
    /// Deeper answers left, never more than the messages left, since each is a message too.
    var deeperLeft: Int { min(messagesLeft, max(0, deeper - deeperUsed)) }
    var resets: Date? { resetsAt.flatMap(ISO8601DateFormatter.parse) }

    /// How much of the day's messages is left, 0 to 1.
    var share: Double { messages > 0 ? Double(messagesLeft) / Double(messages) : 0 }

    /// How near the limit is, by what is left: ample, running low, nearly out.
    var level: Level {
      if messagesLeft == 0 || share < 0.2 { .low } else if share < 0.5 { .half } else { .ample }
    }
  }

  /// How near the limit is, each with its own tone in the chat's bar, so the glyph draws the eye
  /// as the day's messages run down.
  enum Level {
    case ample, half, low

    var tone: Color {
      switch self {
      case .ample: WSTokens.Color.success
      case .half: WSTokens.Color.warning
      case .low: WSTokens.Color.danger
      }
    }
  }

  private(set) var allowance: Allowance?
  private(set) var failed = false
  /// Whose allowance was read last, so a guest's is never shown as an account's, or the reverse.
  private(set) var signedIn = false

  func load(signedIn: Bool) async {
    failed = false
    if signedIn != self.signedIn { allowance = nil }
    self.signedIn = signedIn
    do {
      let read: Allowance = signedIn
        ? try await Backend.client.rpc("my_ai_allowance").execute().value
        : try await Self.guest()
      guard signedIn == self.signedIn else { return }
      allowance = read
    } catch {
      guard signedIn == self.signedIn else { return }
      failed = true
    }
  }

  /// A guest's day, from the ai service with the anon key.
  private static func guest() async throws -> Allowance {
    var components = URLComponents(url: AppConfig.aiURL, resolvingAgainstBaseURL: false)!
    components.queryItems = [.init(name: "task", value: "allowance")]
    var request = URLRequest(url: components.url!)
    request.setValue("Bearer \(AppConfig.supabaseAnonKey)", forHTTPHeaderField: "authorization")
    request.setValue(AppConfig.supabaseAnonKey, forHTTPHeaderField: "apikey")
    let (data, response) = try await URLSession.shared.data(for: request)
    guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
    return try JSONDecoder().decode(Allowance.self, from: data)
  }

  /// "in 3h 12m, 5:00 PM EDT", as the dashboard says it (`reset-time.ts`); under an hour, the
  /// minutes alone ("in 5m"), never "0h".
  static func describe(_ date: Date) -> String {
    let seconds = Int(date.timeIntervalSinceNow)
    let hours = seconds / 3600
    let minutes = seconds % 3600 / 60
    let when: String = if seconds <= 0 {
      String(localized: "now")
    } else if seconds < 60 {
      String(localized: "in <1m")
    } else if hours == 0 {
      String(localized: "in \(minutes)m")
    } else {
      String(localized: "in \(hours)h \(minutes)m")
    }
    // On the hour without its minutes, "5 PM PST", as every time is said (`Clock.time`).
    var style = Date.FormatStyle.dateTime.hour().timeZone(.specificName(.short))
    if Clock.saysMinutes(date) { style = style.minute() }
    let time = date.formatted(style)
    return "\(when), \(time)"
  }
}

/// The allowance as cards, as the dashboard's `ToneBanner`s: messages left and, for an account,
/// deeper answers left, each the figure large, its name, the meter of what is left, and the day's
/// whole. A guest is never given a deeper answer, so theirs is not shown.
struct AllowanceCards: View {
  let allowance: AllowanceStore.Allowance
  let signedIn: Bool

  var body: some View {
    HStack(spacing: WSTokens.Space.sm) {
      tile(String(localized: "Messages left"), value: allowance.messagesLeft, of: allowance.messages, tone: WSTokens.Color.tileIndigo)
      if signedIn, allowance.deeper > 0 {
        tile(String(localized: "Deeper answers left"), value: allowance.deeperLeft, of: allowance.deeper, tone: WSTokens.Color.tilePlum)
      }
    }
  }

  private func tile(_ name: String, value: Int, of max: Int, tone: Color) -> some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    return VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        Text("\(value)").role(WSTokens.Role.numeral).monospacedDigit()
        Text(name).role(WSTokens.Role.subhead).lineLimit(2)
        Capsule().fill(WSTokens.Color.accentInk.opacity(0.2))
          .frame(height: WSTokens.Space.xs)
          .overlay(alignment: .leading) {
            GeometryReader { proxy in
              Capsule().fill(WSTokens.Color.accentInk)
                .frame(width: proxy.size.width * (max > 0 ? CGFloat(min(value, max)) / CGFloat(max) : 0))
            }
          }
          .accessibilityHidden(true)
      }
      Text("of \(max) today").role(WSTokens.Role.labelSm).frame(maxWidth: .infinity, alignment: .trailing)
    }
    .foregroundStyle(WSTokens.Color.accentInk)
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(tone, in: shape)
    .accessibilityElement(children: .combine)
    .accessibilityLabel("\(name): \(value) of \(max) today")
  }
}

/// The allowance from the chat's bar, in a sheet: the same cards, a line on what a limit means,
/// and when the day turns. A guest is offered the way in beneath that line, as History and
/// Bookmarks offer it under theirs: the app's tinted Sign in, raising the sign-in sheet over this
/// one. Both lower as soon as an account is in, so the arrival, which stands over the rooms and
/// under any sheet, is never covered.
struct UsageSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(Session.self) private var session
  let signedIn: Bool
  private let store = AllowanceStore.shared
  @State private var signingIn = false

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.md) {
          if let allowance = store.allowance {
            AllowanceCards(allowance: allowance, signedIn: signedIn)
            if let resets = allowance.resets {
              Text("Resets \(AllowanceStore.describe(resets)).")
                .role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
            }
            Text(signedIn
              ? "Each account has a day's worth of messages, a few of them deeper answers. When they run out, the chat waits for the next day."
              : "Guests have a few messages a day. Signing in gives more.")
              .role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
            if !signedIn {
              Button("Sign in") { signingIn = true }.tintedAction(size: .small)
            }
          } else if store.failed {
            EmptyState("Usage could not be read.") {
              Button("Try again") { Task { await store.load(signedIn: signedIn) } }
                .glassAction(size: .small)
            }
          } else {
            ThinkingStar()
              .frame(maxWidth: .infinity)
              .padding(.top, WSTokens.Space.xl)
          }
        }
        // The column fills the sheet whatever it holds: sized to the star alone while the usage
        // loads, the page shrank to a strip down the sheet's middle.
        .frame(maxWidth: .infinity, alignment: .leading)
        .pageMargins()
        .padding(.vertical, WSTokens.Space.md)
      }
      .pageBackground()
      .navigationTitle("Usage")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
      }
    }
    .presentationDetents([.medium])
    .sheet(isPresented: $signingIn) {
      SignInSheet(reason: String(localized: "Sign in for more messages a day.")).environment(session)
    }
    // Lowered with the sign-in sheet over it the moment an account is in (`SignInSheet`): left
    // up, it stood over the arrival, which is drawn over the rooms and not as a sheet.
    .onChange(of: session.user?.id) { _, id in
      if id != nil { dismiss() }
    }
    .task { await store.load(signedIn: signedIn) }
  }
}
