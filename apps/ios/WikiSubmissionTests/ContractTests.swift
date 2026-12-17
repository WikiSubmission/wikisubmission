import Foundation
import Testing
@testable import WikiSubmission

/// The values the app copies from the shared contract, held to `contract.gen.json`, which
/// `scripts/contract.mjs` writes from the contract's own source (`pnpm check` fails while it is
/// stale), as Android's `ContractTest` reads it: a change there the app has not taken fails here.
@MainActor
struct ContractTests {
  struct Contract: Decodable {
    struct PackContract: Decodable {
      let format: Int
      let ids: [String]
      let tables: [String: [String]]
    }
    struct Sound: Decodable {
      let id: String
      let title: String
    }
    struct Stream: Decodable {
      let key: String
      let group: String
      let `default`: Bool
    }
    struct NotificationContract: Decodable {
      let master: String
      let lead: String
      let sound: String
      let leads: [Int]
      let sounds: [Sound]
      let groups: [String]
      let switchedGroups: [String]
      let streams: [Stream]
    }
    struct Chat: Decodable {
      let maxTurns: Int
      let maxTurnChars: Int
      let maxVerseCards: Int
      let verseLanguages: [String]
    }
    struct PrayerLabel: Decodable {
      let event: String
      let label: String
    }
    let packs: PackContract
    let notifications: NotificationContract
    let chat: Chat
    let prayerLabels: [PrayerLabel]
  }

  private func contract() throws -> Contract {
    let url = URL(fileURLWithPath: #filePath)
      .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
      .appending(path: "packages/db/supabase/functions/_shared/contract/contract.gen.json")
    return try JSONDecoder().decode(Contract.self, from: Data(contentsOf: url))
  }

  @Test func theNotificationKeys() throws {
    let n = try contract().notifications
    #expect(n.master == Notifications.masterKey)
    #expect(n.lead == Notifications.leadKey)
    #expect(n.sound == Notifications.soundKey)
    #expect(n.leads == Notifications.leads)
  }

  @Test func theSounds() throws {
    let sounds = try contract().notifications.sounds.map { "\($0.id) \($0.title)" }
    #expect(sounds == Notifications.sounds.map { "\($0.id) \(String(localized: $0.title))" })
  }

  /// Each group's switches: a switched group's own key, or each of its streams.
  @Test func theGroupsAndTheirKeys() throws {
    let n = try contract().notifications
    #expect(n.groups == NotifyGroup.allCases.map(\.rawValue))
    for group in NotifyGroup.allCases {
      let keys = n.switchedGroups.contains(group.rawValue)
        ? ["notify.\(group.rawValue)"]
        : n.streams.filter { $0.group == group.rawValue }.map { "notify.\($0.key)" }
      #expect(group.keys == keys, "\(group.rawValue)")
    }
    #expect(Notifications.reminderStreams.map(\.key) == NotifyGroup.day.keys)
  }

  /// The streams off until turned on (`default: false`), which the app's switches start from.
  @Test func theStreamsOffByDefault() throws {
    let streams = try contract().notifications.streams
    #expect(Set(streams.filter { !$0.default }.map { "notify.\($0.key)" }) == Notifications.offByDefault)
  }

  @Test func theChatsTurns() throws {
    let chat = try contract().chat
    #expect(chat.maxTurns == AssistantClient.maxTurns)
    #expect(chat.maxTurnChars == AssistantClient.maxTurnChars)
    #expect(chat.maxVerseCards == AiText.maxVerseCards)
    #expect(Set(chat.verseLanguages) == Set(Translation.allCases.map(\.rawValue)))
  }

  @Test func thePacks() throws {
    let packs = try contract().packs
    #expect(packs.ids == Packs.ids)
    #expect(packs.format == Packs.format)
    #expect(packs.tables.mapValues(Set.init) == Packs.tables)
  }

  @Test func thePrayersNames() throws {
    let labels = try contract().prayerLabels.map { "\($0.event) \($0.label)" }
    #expect(labels == PrayerSchedule.Event.allCases.map { "\($0.rawValue) \($0.label)" })
  }
}
