// Compiled into the app and the Prayer times widget (`project.yml`): the one place both name the
// App Group, its key, the widget's kind and where a tap on it opens.
import Foundation

/// The kept place as the app hands it to the Prayer times widget: JSON of a `PracticePlace` in
/// the App Group's defaults, which the app writes whenever the place changes (`LocalStore`) and
/// the widget reads to work out the day itself, offline, with `PrayerDay`. No place, no key.
enum WidgetPlace {
  /// The App Group both the app and the widget are entitled to (`project.yml`).
  static let group = "group.com.motoread.QuranicLabs"
  static let key = "ws.widget.place"
  /// The widget's kind, which the app asks WidgetKit about for the tip (`PrayerWidgetTip`).
  static let kind = "PrayerTimes"
  /// What a tap on the widget opens: the Practices room, through the app's own link handling
  /// (`Route(path:)` maps `/practices`).
  static let practices = URL(string: "https://wikisubmission.org/practices")!

  /// The App Group's defaults, opened once and reused when a prayer schedule reads the
  /// afternoon's method.
  /// Unchecked: `UserDefaults` is documented as safe to use from any thread, though not marked
  /// `Sendable`.
  nonisolated(unsafe) static let defaults = UserDefaults(suiteName: group)

  static func read() -> PracticePlace? {
    guard let data = defaults?.data(forKey: key) else { return nil }
    return try? JSONDecoder().decode(PracticePlace.self, from: data)
  }

  /// Whether the afternoon is at the midpoint between noon and sunset (`MIDPOINT_PREFERENCE`), kept
  /// beside the place so the app's times and the widget's agree; `PrayerSchedule` reads it.
  static let midpointKey = "ws.widget.midpoint"

  static var midpoint: Bool { defaults?.bool(forKey: midpointKey) ?? false }

  /// Writes the afternoon's method; true when that changed what the widget reads.
  @discardableResult
  static func write(midpoint: Bool) -> Bool {
    guard let defaults, self.midpoint != midpoint else { return false }
    defaults.set(midpoint, forKey: midpointKey)
    return true
  }

  /// Writes the place, or removes it for nil; true when that changed what the widget reads.
  @discardableResult
  static func write(_ place: PracticePlace?) -> Bool {
    guard let defaults, read() != place else { return false }
    if let place, let data = try? JSONEncoder().encode(place) {
      defaults.set(data, forKey: key)
    } else {
      defaults.removeObject(forKey: key)
    }
    return true
  }
}
