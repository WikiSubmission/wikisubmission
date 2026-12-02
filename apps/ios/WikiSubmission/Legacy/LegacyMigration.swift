import Foundation
import Security
import UserNotifications

/// The app replaces the old one under the same bundle id, and is a fresh start from it. A
/// returning person's phone still holds the old app's defaults, its SwiftData store of Quran text,
/// its CSV caches, an anonymous Supabase session in the keychain and its notifications. On the
/// first launch this sets aside the two things worth offering, their Quran bookmarks, which were
/// real effort, and the city their prayer times were for, in the shapes the backend keeps
/// (`EarlierApp`), for the onboarding to offer; carries the old reader's words, Arabic and
/// transliteration switches where they were turned; then it removes everything else the old app
/// left. Other settings,
/// notification choices and the rest are set again, and an account keeps them from then on. The old app's `onboarded` goes with the rest, so a returning person sees the welcome as a
/// new one does. It runs on the first launch (`ws.storeVersion` marks it done), and again whenever
/// the old app has run since, installed over this one and back: what it left is offered and
/// swept the same way, the person is signed out of the session it may have written, and the
/// onboarding shows again, so its steps carry what the old app held. When what is worth offering
/// cannot be written, nothing is removed and the run is not marked done, so the next launch tries
/// again rather than losing the bookmarks for good.
@MainActor
enum LegacyMigration {
  /// `hold` writes what is offered (`EarlierApp.write`); `restore` takes the old reader's choices
  /// (`ReaderSettings.adopt`). `touchesDevice` false leaves the keychain, the old app's files and
  /// the notifications alone, so a test runs it without the simulator's.
  static func run(
    defaults: UserDefaults = .standard,
    bundleID: String? = Bundle.main.bundleIdentifier,
    hold: (EarlierApp) throws -> Void = EarlierApp.write,
    restore: (ReaderSettings.EarlierChoices) -> Void = { ReaderSettings.shared.adopt($0) },
    adoptMidpoint: () -> Void = {
      LocalStore.shared.update { $0.midpoint = true }
      Notifications.queue(Notifications.midpointKey)
    },
    touchesDevice: Bool = true
  ) {
    let old = bundleID.flatMap { defaults.persistentDomain(forName: $0) } ?? [:]
    let firstRun = defaults.integer(forKey: Preferences.Key.storeVersion) < Preferences.storeVersion
    let returned = !firstRun && oldAppRan(in: old)
    guard firstRun || returned else { return }
    // A fresh install starts signed out, from the old app or from an earlier install of this one;
    // so does a return from the old app, which may have left its own anonymous session.
    if touchesDevice { removeSession() }

    if !old.isEmpty {
      // Held, not kept: the onboarding asks before any of it becomes the person's.
      let found = earlier(from: old)
      if !found.isEmpty {
        do { try hold(found) } catch { return }
      }
      // Carried outright, not offered: they were how the person read, and a toggle undoes them.
      let choices = readerChoices(from: old)
      if !choices.isEmpty { restore(choices) }
      // So is the old app's switch for the afternoon at the midpoint, off unless it was turned.
      if usedMidpoint(old) { adoptMidpoint() }
      if touchesDevice {
        removeOldFiles()
        // Every generic password only before this app has written its own; on a return its items
        // (the notification record's secret) stay.
        if firstRun { removeKeychainItems() }
        let center = UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()
        center.removeAllDeliveredNotifications()
      }
    }
    // The sweep runs before anything of this app has written, so every key not of this app is the
    // old app's, including ones this file does not know.
    for key in old.keys where !key.hasPrefix("ws.") { defaults.removeObject(forKey: key) }
    defaults.set(Preferences.storeVersion, forKey: Preferences.Key.storeVersion)
    // Back from the old app: the onboarding again, with what it held to offer.
    if returned { defaults.set(false, forKey: Preferences.Key.onboarded) }
  }

  /// Keys the old app writes as it runs, any one of which says it has run here since this app
  /// last did. Named, not any key outside `ws.`, since a framework of this app may write its own.
  static let oldKeys: Set<String> = [
    "bookmarks_v2", "bookmarks", "last_read_verse_id", "prayer_times", "prayer_times_location",
    "music_favorites", "quran_search_history", "device_token", "ai_chat_snapshot", "onboarded",
  ]

  /// Whether the old app has run on this phone since this app last swept: its keys in the defaults,
  /// or its SwiftData store, which this app never writes. Pure but for the file's presence.
  static func oldAppRan(in old: [String: Any]) -> Bool {
    if old.keys.contains(where: oldKeys.contains) { return true }
    return FileManager.default.fileExists(atPath: URL.applicationSupportDirectory.appending(path: "default.store").path())
  }

  /// Whether the old app timed the afternoon at the midpoint between noon and sunset: its switch,
  /// `use_midpoint_method_for_asr` (Bool, through the Defaults package, written once turned). Pure.
  static func usedMidpoint(_ old: [String: Any]) -> Bool {
    old["use_midpoint_method_for_asr"] as? Bool == true
  }

  /// What the onboarding offers from the old app's defaults. Pure, so it is tested without a device.
  static func earlier(from old: [String: Any]) -> EarlierApp {
    EarlierApp(bookmarks: bookmarks(from: old), place: place(from: old))
  }

  /// The old app's reader showed the words, the Arabic and the transliteration under three
  /// switches, kept as `word_by_word`, `arabic` and `transliteration` (Bool, off by default,
  /// through the Defaults package, which writes a key only once its switch is turned). A key
  /// present is a choice, on or off; one absent was never touched, and leaves this app's default:
  /// the Arabic shown, the words and the transliteration not. Pure, as `earlier` is.
  static func readerChoices(from old: [String: Any]) -> ReaderSettings.EarlierChoices {
    ReaderSettings.EarlierChoices(
      words: old["word_by_word"] as? Bool, arabic: old["arabic"] as? Bool, transliteration: old["transliteration"] as? Bool)
  }

  // MARK: Bookmarks

  /// `bookmarks_v2` (JSON strings with dates as seconds since 2001) first, then the older
  /// `bookmarks` (ISO 8601 dates), which the old app never removed, deduplicated by key. Each
  /// format filed a bookmark under at most one category, which becomes its tag. Pure, so it is
  /// tested without a device.
  static func bookmarks(from old: [String: Any]) -> [LocalStore.Bookmark] {
    struct Current: Decodable {
      let createdAt: Date
      let key: String
      let category: String?
      let notes: String?
    }
    struct Earlier: Decodable {
      let created_at: String?
      let key: String
      let category: String?
      let notes: String?
    }
    let iso = ISO8601DateFormatter()
    var seen = Set<String>()
    var result: [LocalStore.Bookmark] = []

    // The reference as the table takes it ("2:255", "36"): the old key written again by its
    // numbers, so "02:255" and "036" join the same rows, and the unnumbered opening (verse 0),
    // which the table has no row for, is left behind. A note and a tag are cut to what the
    // table holds.
    func add(key: String, note: String?, category: String?, date: Date) {
      let key = key.trimmingCharacters(in: .whitespaces)
      let kind: LocalStore.Bookmark.Kind
      let ref: String
      if let verse = VerseKey(key), verse.verse >= 1 {
        kind = .verse
        ref = verse.description
      } else if let chapter = Int(key), (1...114).contains(chapter) {
        kind = .chapter
        ref = String(chapter)
      } else {
        return
      }
      guard LocalStore.Bookmark.isValid(kind, ref), seen.insert("\(kind.rawValue) \(ref)").inserted else { return }
      let note = note?.trimmingCharacters(in: .whitespacesAndNewlines).prefix(LocalStore.Bookmark.noteLimit).description
      result.append(.init(
        kind: kind, ref: ref, note: note?.isEmpty == false ? note : nil,
        tags: LocalStore.Bookmark.tidy(category.map { [$0] } ?? []), createdAt: date
      ))
    }

    for b in elements(old["bookmarks_v2"], as: Current.self) {
      add(key: b.key, note: b.notes, category: b.category, date: b.createdAt)
    }
    for b in elements(old["bookmarks"], as: Earlier.self) {
      add(key: b.key, note: b.notes, category: b.category, date: b.created_at.flatMap(iso.date(from:)) ?? .now)
    }
    return result.sorted { $0.createdAt > $1.createdAt }
  }

  // MARK: Prayer place

  /// The place the old app last worked prayer times out for, from its cached response, which
  /// carries coordinates and the clock; the free text the person typed is not enough on its own.
  /// Becomes a row of `practice_places`.
  static func place(from old: [String: Any]) -> PracticePlace? {
    struct Response: Decodable {
      struct Coordinates: Decodable {
        let latitude: Double
        let longitude: Double
      }
      let location_string: String?
      let city: String?
      let local_timezone_id: String?
      let coordinates: Coordinates
    }
    guard let r = elements(old["prayer_times"], as: Response.self).first,
      (-90...90).contains(r.coordinates.latitude), (-180...180).contains(r.coordinates.longitude)
    else { return nil }
    let typed = (old["prayer_times_location"] as? String)?.trimmingCharacters(in: .whitespaces)
    let label = [r.city, r.location_string, typed]
      .compactMap { $0?.trimmingCharacters(in: .whitespaces) }
      .first { !$0.isEmpty } ?? String(localized: "Your city")
    let zone = r.local_timezone_id.flatMap { TimeZone(identifier: $0) }?.identifier ?? TimeZone.current.identifier
    return .init(label: label, latitude: r.coordinates.latitude, longitude: r.coordinates.longitude, timeZone: zone)
  }

  // MARK: Decoding what Defaults stored

  /// The old app stored a Codable value as a JSON string, an array of them as an array of JSON
  /// strings, and occasionally as Data; this reads each.
  static func elements<T: Decodable>(_ value: Any?, as type: T.Type) -> [T] {
    let decoder = JSONDecoder()
    func one(_ item: Any) -> [T] {
      let data: Data? = (item as? String).map { Data($0.utf8) } ?? item as? Data
      guard let data else { return [] }
      if let single = try? decoder.decode(T.self, from: data) { return [single] }
      return (try? decoder.decode([T].self, from: data)) ?? []
    }
    if let array = value as? [Any] { return array.flatMap(one) }
    return value.map(one) ?? []
  }

  // MARK: Cleanup

  private static func removeOldFiles() {
    let fm = FileManager.default
    let support = URL.applicationSupportDirectory
    for name in ["default.store", "default.store-wal", "default.store-shm"] {
      try? fm.removeItem(at: support.appending(path: name))
    }
    try? fm.removeItem(at: URL.cachesDirectory.appending(path: "QuranData"))
    if let tmp = try? fm.contentsOfDirectory(at: fm.temporaryDirectory, includingPropertiesForKeys: nil) {
      for file in tmp where file.lastPathComponent.hasPrefix("QuranBookmarks-") { try? fm.removeItem(at: file) }
    }
  }

  /// The session the Supabase SDK keeps under its own keychain service. iOS keeps an app's keychain
  /// items when the app is deleted, and the defaults that mark this launch as the first go with
  /// it, so without this a reinstall would sign the person straight back in to the account of the
  /// install before. The app's own items (`Keychain`, the notification record's secret) stay, so a
  /// reinstall proves its record rather than leaving a muted one behind.
  private static func removeSession() {
    SecItemDelete([kSecClass: kSecClassGenericPassword, kSecAttrService: "supabase.gotrue.swift"] as CFDictionary)
  }

  /// The old app kept only its anonymous Supabase session in the keychain, as generic passwords
  /// in the app's own group. This app has written none yet when it runs.
  private static func removeKeychainItems() {
    SecItemDelete([kSecClass: kSecClassGenericPassword] as CFDictionary)
  }
}
