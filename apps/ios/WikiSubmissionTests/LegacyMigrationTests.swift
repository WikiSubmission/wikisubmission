import Foundation
import Testing
@testable import WikiSubmission

/// The old app's defaults, as its Defaults package stored them: Codable values as JSON strings,
/// dates as seconds since 2001.
@MainActor
struct LegacyMigrationTests {
  let old: [String: Any] = [
    "bookmarks_v2": [
      #"{"createdAt":800000000,"type":"verse","key":"2:255","notes":"  The throne  "}"#,
      #"{"createdAt":810000000,"type":"chapter","key":"36","category":"  Fridays  "}"#,
      #"{"createdAt":820000000,"type":"verse","key":"999:1"}"#,
    ],
    "bookmarks": [
      #"{"created_at":"2024-01-01T00:00:00Z","type":"verse","key":"2:255"}"#,
      #"{"created_at":"2024-02-01T00:00:00Z","type":"verse","key":"1:1","category":""}"#,
    ],
    "last_read_verse_id": "18:10",
    "arabic": true,
    "subtitles": false,
    "music_favorites": ["https://cdn.example/a.mp3"],
    "quran_search_history": ["mercy", "nineteen"],
    "prayer_times": #"{"location_string":"tucson","city":"Tucson","local_timezone_id":"America/Phoenix","coordinates":{"latitude":32.2,"longitude":-110.9}}"#,
    "device_token": "abc",
    "ai_chat_snapshot": Data("{}".utf8),
  ]

  /// The old app's switch for the afternoon at the midpoint carries over only where it was turned.
  @Test func carriesTheMidpointOnlyWhereItWasTurned() {
    #expect(LegacyMigration.usedMidpoint(["use_midpoint_method_for_asr": true]))
    #expect(!LegacyMigration.usedMidpoint(["use_midpoint_method_for_asr": false]))
    #expect(!LegacyMigration.usedMidpoint([:]))
  }

  @Test func keepsBookmarksDeduplicatedAndValid() {
    let bookmarks = LegacyMigration.bookmarks(from: old)
    #expect(bookmarks.map(\.ref) == ["36", "2:255", "1:1"])
    #expect(bookmarks.map(\.kind) == [.chapter, .verse, .verse])
    #expect(bookmarks.first { $0.ref == "2:255" }?.note == "The throne")
  }

  /// The old app's one category a bookmark becomes its tag; an empty one is none.
  @Test func keepsTheCategoryAsATag() {
    let bookmarks = LegacyMigration.bookmarks(from: old)
    #expect(bookmarks.first { $0.ref == "36" }?.tags == ["Fridays"])
    #expect(bookmarks.first { $0.ref == "1:1" }?.tags == [])
    #expect(bookmarks.first { $0.ref == "2:255" }?.tags == [])
  }

  /// Tags are tidied as the table tidies them, and a bookmark kept before tags reads as untagged.
  @Test func tidiesTagsAndReadsOldBookmarks() throws {
    #expect(LocalStore.Bookmark.tidy(["  Night   prayer ", "night PRAYER", "", "Mercy"]) == ["Night prayer", "Mercy"])
    #expect(LocalStore.Bookmark.tidy((0..<12).map { "t\($0)" }).count == 10)
    let old = #"{"kind":"verse","ref":"2:255","created_at":"2026-01-01T00:00:00Z"}"#
    let bookmark = try JSONDecoder.store.decode(LocalStore.Bookmark.self, from: Data(old.utf8))
    #expect(bookmark.tags == [])
  }

  /// The rows go to the backend as they are: a future `bookmarks` table and `practice_places`.
  @Test func storesInTheBackendsShapes() throws {
    var contents = LocalStore.Contents()
    contents.bookmarks = [.verse(VerseKey(chapter: 2, verse: 255), at: Date(timeIntervalSince1970: 0))]
    contents.place = .init(label: "Tucson", latitude: 32.2, longitude: -110.9, timeZone: "America/Phoenix")
    let json = try JSONSerialization.jsonObject(with: JSONEncoder.store.encode(contents)) as? [String: Any]
    let bookmark = (json?["bookmarks"] as? [[String: Any]])?.first
    #expect(bookmark?["kind"] as? String == "verse")
    #expect(bookmark?["ref"] as? String == "2:255")
    #expect(bookmark?["created_at"] as? String == "1970-01-01T00:00:00Z")
    #expect((json?["place"] as? [String: Any])?["time_zone"] as? String == "America/Phoenix")
  }

  /// The prayer city becomes a row of `practice_places`: its name, where it is and its clock.
  @Test func offersThePrayerCity() {
    let place = LegacyMigration.earlier(from: old).place
    #expect(place?.label == "Tucson")
    #expect(place?.latitude == 32.2)
    #expect(place?.longitude == -110.9)
    #expect(place?.timeZone == "America/Phoenix")
  }

  @Test func offersNoCityWithoutCoordinates() {
    #expect(LegacyMigration.place(from: ["prayer_times_location": "Tucson"]) == nil)
    #expect(LegacyMigration.place(from: ["prayer_times": #"{"city":"Nowhere","coordinates":{"latitude":120,"longitude":0}}"#]) == nil)
  }

  @Test func keepsNothingFromAnEmptyPhone() {
    #expect(LegacyMigration.bookmarks(from: [:]).isEmpty)
    #expect(LegacyMigration.earlier(from: [:]).isEmpty)
  }

  @Test func sweepsEveryOldKeyAndRunsOnce() throws {
    let suite = "LegacyMigrationTests.\(UUID().uuidString)"
    let defaults = try #require(UserDefaults(suiteName: suite))
    defer { defaults.removePersistentDomain(forName: suite) }
    defaults.set("abc", forKey: "device_token")
    defaults.set(["x"], forKey: "completed_migrations")
    defaults.set(true, forKey: "arabic")
    defaults.set(true, forKey: "onboarded")

    var restored: ReaderSettings.EarlierChoices?
    LegacyMigration.run(defaults: defaults, bundleID: suite, restore: { restored = $0 }, touchesDevice: false)
    #expect(defaults.object(forKey: "device_token") == nil)
    #expect(defaults.object(forKey: "completed_migrations") == nil)
    #expect(defaults.object(forKey: "arabic") == nil)
    // A fresh start but for how the reader looked: the Arabic switch is carried, the rest of the
    // old settings are not, and the welcome shows to everyone, whatever the old app's own
    // `onboarded` said.
    #expect(restored == ReaderSettings.EarlierChoices(arabic: true, transliteration: nil))
    #expect(defaults.object(forKey: "ws.reader.settings") == nil)
    #expect(defaults.object(forKey: Preferences.Key.onboarded) == nil)
    #expect(defaults.integer(forKey: Preferences.Key.storeVersion) == Preferences.storeVersion)

    defaults.set(true, forKey: "arabic")
    restored = nil
    LegacyMigration.run(defaults: defaults, bundleID: suite, restore: { restored = $0 }, touchesDevice: false)
    #expect(defaults.bool(forKey: "arabic"))
    #expect(restored == nil)
  }

  /// The old reader's two switches: a key present is a choice, on or off; one absent, or a value
  /// of another kind, was never touched and leaves this app's default.
  @Test func readsTheOldReadersChoices() {
    #expect(LegacyMigration.readerChoices(from: old) == .init(arabic: true, transliteration: nil))
    #expect(LegacyMigration.readerChoices(from: ["transliteration": true, "arabic": false]) == .init(arabic: false, transliteration: true))
    #expect(LegacyMigration.readerChoices(from: ["word_by_word": true]) == .init(words: true))
    #expect(LegacyMigration.readerChoices(from: ["transliteration": "true"]).isEmpty)
    #expect(LegacyMigration.readerChoices(from: [:]).isEmpty)
  }

  /// The choices over what is already shown: the Arabic (this app's default) hidden when the old
  /// app's switch was off; what was turned on first, words then Arabic then transliteration,
  /// ahead of any translation; an untouched switch changes nothing.
  @Test func takesTheOldReadersChoicesOverTheDefaults() {
    typealias C = ReaderSettings.EarlierChoices
    #expect(ReaderSettings.applying(C(arabic: false), to: [.arabic]) == [])
    #expect(ReaderSettings.applying(C(transliteration: true), to: [.arabic]) == [.arabic, .transliteration])
    #expect(ReaderSettings.applying(C(arabic: true, transliteration: true), to: [.translation(.french)]) == [.arabic, .transliteration, .translation(.french)])
    #expect(ReaderSettings.applying(C(transliteration: false), to: [.arabic, .transliteration]) == [.arabic])
    #expect(ReaderSettings.applying(C(transliteration: true), to: [.translation(.french)]) == [.transliteration, .translation(.french)])
    #expect(ReaderSettings.applying(C(), to: [.arabic, .translation(.french)]) == [.arabic, .translation(.french)])
    #expect(ReaderSettings.applying(C(words: true), to: [.arabic]) == [.words, .arabic])
    #expect(ReaderSettings.applying(C(words: true, arabic: false, transliteration: true), to: [.arabic, .translation(.french)]) == [.words, .transliteration, .translation(.french)])
    #expect(ReaderSettings.applying(C(words: false), to: [.words, .arabic]) == [.arabic])
  }

  /// A failed write of what is offered removes nothing and leaves the run undone, so the next
  /// launch tries again with the old app's bookmarks still there.
  @Test func keepsTheOldAppsDataWhenTheOfferCannotBeWritten() throws {
    struct Full: Error {}
    let suite = "LegacyMigrationTests.\(UUID().uuidString)"
    let defaults = try #require(UserDefaults(suiteName: suite))
    defer { defaults.removePersistentDomain(forName: suite) }
    defaults.set([#"{"createdAt":800000000,"type":"verse","key":"2:255"}"#], forKey: "bookmarks_v2")
    defaults.set(true, forKey: "arabic")

    var restored: ReaderSettings.EarlierChoices?
    LegacyMigration.run(defaults: defaults, bundleID: suite, hold: { _ in throw Full() }, restore: { restored = $0 }, touchesDevice: false)
    #expect(defaults.object(forKey: "bookmarks_v2") != nil)
    #expect(defaults.bool(forKey: "arabic"))
    #expect(defaults.integer(forKey: Preferences.Key.storeVersion) == 0)
    // Nothing carried either: the next launch does it all.
    #expect(restored == nil)

    var held: EarlierApp?
    LegacyMigration.run(defaults: defaults, bundleID: suite, hold: { held = $0 }, restore: { restored = $0 }, touchesDevice: false)
    #expect(held?.bookmarks.map(\.ref) == ["2:255"])
    #expect(restored == ReaderSettings.EarlierChoices(arabic: true, transliteration: nil))
    #expect(defaults.object(forKey: "bookmarks_v2") == nil)
    #expect(defaults.integer(forKey: Preferences.Key.storeVersion) == Preferences.storeVersion)
  }

  @Test func runsAgainWhenTheOldAppReturns() throws {
    let suite = "LegacyMigrationTests.\(UUID().uuidString)"
    let defaults = try #require(UserDefaults(suiteName: suite))
    defer { defaults.removePersistentDomain(forName: suite) }
    LegacyMigration.run(defaults: defaults, bundleID: suite, hold: { _ in }, touchesDevice: false)
    defaults.set(true, forKey: Preferences.Key.onboarded)

    // The old app installed over this one and run: its bookmarks are back in the defaults.
    defaults.set([#"{"createdAt":800000000,"type":"verse","key":"2:255"}"#], forKey: "bookmarks_v2")
    LegacyMigration.run(defaults: defaults, bundleID: suite, hold: { _ in }, touchesDevice: false)
    #expect(defaults.object(forKey: "bookmarks_v2") == nil)
    #expect(defaults.bool(forKey: Preferences.Key.onboarded) == false)
  }
}

struct ParsingTests {
  @Test func verseKeys() {
    #expect(VerseKey("2:255") == VerseKey(chapter: 2, verse: 255))
    #expect(VerseKey("2:0") != nil)
    #expect(VerseKey("115:1") == nil)
    #expect(VerseKey("2") == nil)
    #expect(VerseKey("a:b") == nil)
  }

  @Test func footnotes() {
    #expect(Marks.note("±2:255 The throne verse.") == "The throne verse.")
    #expect(Marks.note("Plain") == "Plain")
    #expect(Marks.plain("Mercy±, and more") == "Mercy, and more")
    #expect(Marks.note("±45:6-7 A note.") == "A note.")
    #expect(Marks.note("Say: God is one.") == "Say: God is one.")
  }

  @Test func chatParts() {
    guard case .text("Hi") = AssistantClient.parse(#"{"type":"text","text":"Hi"}"#) else {
      Issue.record("text part")
      return
    }
    guard case .reset = AssistantClient.parse(#"{"type":"reset"}"#) else {
      Issue.record("reset part")
      return
    }
    guard case .done(let text, let sources, _) = AssistantClient.parse(
      #"{"type":"done","text":"A","sources":[{"kind":"verse","label":"2:255","chapter":2,"verse":255}]}"#
    ) else {
      Issue.record("done part")
      return
    }
    #expect(text == "A")
    #expect(sources.first?.chapter == 2)
    #expect(AssistantClient.parse("not json") == nil)
  }
}

/// What submitting a search opens with no search, as the site's search page does.
@MainActor
struct SearchDestinationTests {
  @Test func aVerseKeyOpensItsVerse() {
    #expect(SearchQuery.destination("5:3") == .verse(VerseKey(chapter: 5, verse: 3)))
    #expect(SearchQuery.destination(" 2.255 ") == .verse(VerseKey(chapter: 2, verse: 255)))
    #expect(SearchQuery.destination("1:1 - 7") == .verse(VerseKey(chapter: 1, verse: 1)))
    #expect(SearchQuery.destination("97 5") == .verse(VerseKey(chapter: 97, verse: 5)))
  }

  @Test func aListWithASpacedKeyIsPassages() {
    #expect(SearchQuery.passages("97:5, 25 5")?.map(\.label) == ["97:5", "25:5"])
  }

  @Test func aKeyPastTheSurasEndOpensTheSura() {
    #expect(SearchQuery.destination("9:130") == .sura(9))
  }

  @Test func aSurasNumberOpensTheSura() {
    #expect(SearchQuery.destination("36") == .sura(36))
    #expect(SearchQuery.destination("255") == nil)
  }

  @Test func wordsAndListsAreSearched() {
    #expect(SearchQuery.destination("mercy") == nil)
    #expect(SearchQuery.destination("2:255, 3:18") == nil)
  }
}
