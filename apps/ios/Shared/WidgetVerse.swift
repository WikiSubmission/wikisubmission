// Compiled into the app and the widgets (`project.yml`): the one place both name what the Verse
// of the day widget shows, its keys in the App Group, its kind and where a tap on it opens.
import Foundation

/// A verse as the app hands it to the widget: its key ("2:255"), its words in the reader's
/// translation, plain, and its citation ("The Heifer, 2:255").
struct WidgetVerse: Codable, Hashable {
  let key: String
  let text: String
  let citation: String
}

/// What the app shares for the widget: the day it was written for (UTC, as the daily run dates
/// its verse), the day's verse with its theme where the run wrote one, the translation the words
/// are in, and a pool of verses drawn from the whole book for Another verse, which the widget
/// draws from without the app.
struct WidgetVerses: Codable {
  let date: String
  let translation: String
  let theme: String?
  let today: WidgetVerse?
  let pool: [WidgetVerse]
}

/// The verses in the App Group's defaults, which the app writes as the Quran's front loads and
/// once a launch (`VerseWidgetShare`), and the widget reads. Another verse is kept apart with
/// the day it was drawn on, so each day opens on the day's verse again, as the Quran tab does.
enum WidgetVerseStore {
  static let key = "ws.widget.verses"
  static let drawnKey = "ws.widget.verse.drawn"
  /// The widget's kind, which the app reloads by name once it has written.
  static let kind = "VerseOfTheDay"

  /// The App Group's defaults, opened once (`WidgetPlace.defaults`).
  private static var defaults: UserDefaults? { WidgetPlace.defaults }

  static func read() -> WidgetVerses? {
    guard let data = defaults?.data(forKey: key) else { return nil }
    return try? JSONDecoder().decode(WidgetVerses.self, from: data)
  }

  /// Writes the verses; true when that changed what the widget reads.
  @discardableResult
  static func write(_ verses: WidgetVerses) -> Bool {
    guard let defaults, let data = try? JSONEncoder().encode(verses), defaults.data(forKey: key) != data else { return false }
    defaults.set(data, forKey: key)
    return true
  }

  /// The verse drawn in place of the day's, as "<day>|<key>", so a draw lasts its day alone.
  static func drawn(on day: String) -> String? {
    guard let kept = defaults?.string(forKey: drawnKey) else { return nil }
    let parts = kept.split(separator: "|", maxSplits: 1).map(String.init)
    return parts.count == 2 && parts[0] == day ? parts[1] : nil
  }

  static func draw(_ key: String?, on day: String) {
    if let key { defaults?.set("\(day)|\(key)", forKey: drawnKey) } else { defaults?.removeObject(forKey: drawnKey) }
  }

  /// Today in UTC, as the daily run dates its verse ("2026-11-23").
  static func today(_ now: Date = .now) -> String {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: "UTC") ?? .gmt
    let parts = calendar.dateComponents([.year, .month, .day], from: now)
    return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 1, parts.day ?? 1)
  }

  /// The next UTC midnight after `now`, when the day's verse changes.
  static func nextDay(after now: Date = .now) -> Date {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: "UTC") ?? .gmt
    let start = calendar.startOfDay(for: now)
    return calendar.date(byAdding: .day, value: 1, to: start) ?? now.addingTimeInterval(86_400)
  }

  /// One of the pool drawn for a day, the same all day, as the Quran tab draws one for a day the
  /// run has no verse for: days since the epoch stepped by a prime across the pool.
  static func dayPick(from pool: [WidgetVerse], on day: Date) -> WidgetVerse? {
    guard !pool.isEmpty else { return nil }
    let days = Int(day.timeIntervalSince1970 / 86_400)
    return pool[(days * 7_919) % pool.count]
  }

  /// What a tap on the widget opens: the verse in its sura, through the app's own link handling
  /// (`Route(path:)` maps `/quran/<sura>/<verse>`).
  static func link(_ key: String) -> URL {
    let parts = key.split(separator: ":").map(String.init)
    let path = parts.count == 2 ? "quran/\(parts[0])/\(parts[1])" : "quran"
    return URL(string: "https://wikisubmission.org/")!.appending(path: path)
  }
}
