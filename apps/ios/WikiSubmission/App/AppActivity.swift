import Foundation
import Supabase

/// One successful report of each kind per installation per UTC day, even across sign-in.
@MainActor
final class AppActivity {
  enum Kind: String, CaseIterable { case open, reading, search, listening }

  static let shared = AppActivity()
  private var sending: Set<Kind> = []

  func report(_ kind: Kind) {
    // A foreground report may precede account restoration. The account check below still applies.
    guard Connection.shared.online, kind == .open || !History.shared.paused else { return }
    let user = Backend.client.auth.currentUser?.id
    let day = Int(Date.now.timeIntervalSince1970 / 86400)
    Task {
      await count(day: day, defaults: .standard, kind: kind, paused: {
        await History.shared.pausedForActivity(user: user)
      }) { gap in
        var fields: [String: AnyJSON] = [
          "p_platform": .string("ios"), "p_signed_in": .bool(user != nil),
        ]
        if kind == .open {
          fields["p_gap"] = .integer(gap)
          return try await Backend.reader.rpc("count_app_open", params: fields).execute().value
        }
        fields["p_activity"] = .string(kind.rawValue)
        return try await Backend.reader.rpc("count_app_action", params: fields).execute().value
      }
    }
  }

  func count(day: Int, defaults: UserDefaults, kind: Kind = .open, paused: () async -> Bool?, send: (Int) async throws -> Int) async {
    let key = Preferences.Key.appActivityDay(for: kind)
    let last = defaults.integer(forKey: key)
    guard day > last, sending.insert(kind).inserted else { return }
    defer { sending.remove(kind) }
    guard await paused() == false else { return }
    let gap = last > 0 ? min(day - last, 31) : 31
    if let counted = try? await send(gap) {
      defaults.set(max(day, counted), forKey: key)
    }
  }
}
