import Foundation
import Testing
@testable import WikiSubmission

/// The values the app copies from the shared contract (`packages/db/supabase/functions/_shared/contract`),
/// read from its source as `RouteTests` reads the link list, so a change there the app has not
/// taken fails here.
@MainActor
struct ContractTests {
  /// What `export const <name>` is set to in a contract file, as written.
  private func constant(_ name: String, in file: String) throws -> String {
    let url = URL(fileURLWithPath: #filePath)
      .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
      .appending(path: "packages/db/supabase/functions/_shared/contract/\(file).ts")
    let source = try String(contentsOf: url, encoding: .utf8)
    let pattern = try Regex("export const \(name)(?::[^=]+)? = ([^;]+);")
    let match = try #require(source.firstMatch(of: pattern), "\(name) in \(file).ts")
    return String(try #require(match.output[1].substring))
  }

  /// The quoted strings in a value, in order.
  private func strings(_ value: String) -> [String] {
    value.matches(of: #/"([^"]*)"/#).map { String($0.output.1) }
  }

  /// The whole numbers in a value, in order.
  private func numbers(_ value: String) -> [Int] {
    value.matches(of: #/\d+/#).compactMap { Int($0.output) }
  }

  @Test func theNotificationKeys() throws {
    let master = try constant("MASTER_PREFERENCE", in: "notifications")
    let lead = try constant("LEAD_PREFERENCE", in: "notifications")
    let sound = try constant("SOUND_PREFERENCE", in: "notifications")
    let leads = try constant("PRAYER_LEADS", in: "notifications")
    #expect(strings(master) == [Notifications.masterKey])
    #expect(strings(lead) == [Notifications.leadKey])
    #expect(strings(sound) == [Notifications.soundKey])
    #expect(numbers(leads) == Notifications.leads)
  }

  @Test func theSounds() throws {
    let value = try constant("NOTIFICATION_SOUNDS", in: "notifications")
    let sounds = value.matches(of: #/id: "([^"]+)", title: "([^"]+)"/#).map { "\($0.output.1) \($0.output.2)" }
    #expect(sounds == Notifications.sounds.map { "\($0.id) \(String(localized: $0.title))" })
  }

  /// Each group's switches: a switched group's own key, or each of its streams.
  @Test func theGroupsAndTheirKeys() throws {
    let groups = try constant("STREAM_GROUPS", in: "notifications").matches(of: #/(\w+): \{/#).map { String($0.output.1) }
    #expect(groups == NotifyGroup.allCases.map(\.rawValue))
    let switched = strings(try constant("SWITCHED_GROUPS", in: "notifications"))
    let streams = try constant("STREAMS", in: "notifications")
      .matches(of: #/key: "([^"]+)",\s*group: "([^"]+)"/#).map { (key: String($0.output.1), group: String($0.output.2)) }
    for group in NotifyGroup.allCases {
      let keys = switched.contains(group.rawValue)
        ? ["notify.\(group.rawValue)"]
        : streams.filter { $0.group == group.rawValue }.map { "notify.\($0.key)" }
      #expect(group.keys == keys, "\(group.rawValue)")
    }
    #expect(Notifications.reminderStreams.map(\.key) == NotifyGroup.day.keys)
  }

  /// The streams off until turned on (`default: false`), which the app's switches start from.
  @Test func theStreamsOffByDefault() throws {
    let streams = try constant("STREAMS", in: "notifications")
      .matches(of: #/key: "([^"]+)",[^}]*?default: (true|false)/#).map { (key: String($0.output.1), on: $0.output.2 == "true") }
    #expect(Set(streams.filter { !$0.on }.map { "notify.\($0.key)" }) == Notifications.offByDefault)
  }

  @Test func theChatsTurns() throws {
    let turns = try constant("MAX_TURNS", in: "ai")
    let chars = try constant("MAX_TURN_CHARS", in: "ai")
    #expect(numbers(turns) == [AssistantClient.maxTurns])
    #expect(numbers(chars) == [AssistantClient.maxTurnChars])
  }

  @Test func thePacks() throws {
    let ids = try constant("PACK_IDS", in: "packs")
    let format = try constant("PACK_FORMAT", in: "packs")
    #expect(strings(ids) == Packs.ids)
    #expect(numbers(format) == [Packs.format])
    let tables = try constant("PACK_TABLES", in: "packs")
    let carried = tables.matches(of: #/(?:"([\w-]+)"|(\w+)):\s*\[([^\]]*)\]/#).map { match in
      (String(match.output.1 ?? match.output.2 ?? ""), Set(strings(String(match.output.3))))
    }
    #expect(Dictionary(uniqueKeysWithValues: carried) == Packs.tables)
  }

  @Test func thePrayersNames() throws {
    let value = try constant("PRAYER_LABELS", in: "practices")
    let labels = value.matches(of: #/(\w+): "([^"]+)"/#).map { "\($0.output.1) \($0.output.2)" }
    #expect(labels == PrayerSchedule.Event.allCases.map { "\($0.rawValue) \($0.label)" })
  }
}
