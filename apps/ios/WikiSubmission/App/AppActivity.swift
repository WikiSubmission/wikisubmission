import Foundation
import Supabase

/// One foreground report per UTC day, across every window and sign-in change.
/// Only the last day stays on the device. The public client carries no account token.
@MainActor
final class AppActivity {
  static let shared = AppActivity()
  private var sending = false

  func opened() async {
    guard Connection.shared.online else { return }
    let user = Backend.client.auth.currentUser?.id
    await count(day: Int(Date.now.timeIntervalSince1970 / 86400), defaults: .standard, paused: {
      await History.shared.pausedForAppOpen(user: user)
    }) { gap in
      let fields: [String: AnyJSON] = [
        "p_platform": .string("ios"), "p_gap": .integer(gap),
        "p_signed_in": .bool(user != nil),
      ]
      return try await Backend.reader.rpc("count_app_open", params: fields).execute().value
    }
  }

  func count(day: Int, defaults: UserDefaults, paused: () async -> Bool?, send: (Int) async throws -> Int) async {
    let key = Preferences.Key.appActivityDay
    let last = defaults.integer(forKey: key)
    guard !sending, day > last else { return }
    sending = true
    defer { sending = false }
    guard await paused() == false else { return }
    let gap = last > 0 ? min(day - last, 31) : 31
    if let counted = try? await send(gap) {
      defaults.set(max(day, counted), forKey: key)
    }
  }
}
