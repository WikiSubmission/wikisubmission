// Compiled into the app and the Prayer times widget (`project.yml`), so both work out a day the
// same way. Foundation and adhan only: nothing here may reach for the app's own types.
import Adhan
import Foundation

/// A place the practices are worked out for: a city's coordinates and clock, as the site keeps
/// one (`PracticePlace`), and a row of `practice_places`.
struct PracticePlace: Codable, Hashable, Sendable {
  var label: String
  var latitude: Double
  var longitude: Double
  var timeZone: String

  enum CodingKeys: String, CodingKey {
    case label, latitude, longitude
    case timeZone = "time_zone"
  }
}

/// A calendar day as "2026-02-18", in a place's zone, as the site counts days (`dateAt`).
enum CalendarDay {
  static func at(_ instant: Date, in zone: TimeZone) -> String {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    let c = calendar.dateComponents([.year, .month, .day], from: instant)
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
  }

  static func components(_ day: String) -> DateComponents {
    let parts = day.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return DateComponents() }
    return DateComponents(year: parts[0], month: parts[1], day: parts[2])
  }

  /// Noon of the day in UTC, the instant the site reckons a calendar day by.
  static func noon(_ day: String) -> Date {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: "UTC")!
    var c = components(day)
    c.hour = 12
    return calendar.date(from: c) ?? .now
  }

  static func adding(_ days: Int, to day: String) -> String {
    let date = noon(day).addingTimeInterval(Double(days) * 86400)
    return at(date, in: TimeZone(identifier: "UTC")!)
  }

  static func between(_ from: String, _ to: String) -> Int {
    Int((noon(to).timeIntervalSince(noon(from)) / 86400).rounded())
  }

  /// How long from one day to a later one as a person says it: "12 days" within a month, else
  /// "3 months, 8 days" or "1 month", counted by the calendar's months, so a hundred days reads
  /// as the months they are.
  static func span(_ from: String, _ to: String) -> String {
    let days = between(from, to)
    func count(_ n: Int, _ one: String, _ many: String) -> String { n == 1 ? "1 \(one)" : "\(n) \(many)" }
    guard days > 31 else { return count(days, String(localized: "day"), String(localized: "days")) }
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: "UTC")!
    let c = calendar.dateComponents([.month, .day], from: noon(from), to: noon(to))
    let months = count(c.month ?? 0, String(localized: "month"), String(localized: "months"))
    guard let rest = c.day, rest > 0 else { return months }
    return "\(months), \(count(rest, String(localized: "day"), String(localized: "days")))"
  }

  /// "Wednesday, February 18", or with its year.
  static func label(_ day: String, year: Bool = false, short: Bool = false) -> String {
    let date = noon(day)
    var style = Date.FormatStyle(timeZone: TimeZone(identifier: "UTC")!)
    style = short ? style.weekday(.abbreviated).month(.abbreviated).day() : style.weekday(.wide).month(.wide).day()
    if year { style = style.year() }
    return date.formatted(style)
  }
}

/// The day's prayers for a place, worked out on the device with the same method as
/// `packages/practices` (`CalculationMethod.Karachi()`), so the app and the site agree to the
/// minute and the app needs no network for them. Civil days are aligned at solar noon, as the
/// site aligns them, so a place across the date line reads right.
struct PrayerSchedule {
  enum Event: String, CaseIterable, Identifiable {
    case dawn, sunrise, noon, afternoon, sunset, night
    var id: Self { self }

    /// `PRAYER_LABELS` in the shared contract.
    var label: String {
      switch self {
      case .dawn: String(localized: "Dawn")
      case .sunrise: String(localized: "Sunrise")
      case .noon: String(localized: "Noon")
      case .afternoon: String(localized: "Afternoon")
      case .sunset: String(localized: "Sunset")
      case .night: String(localized: "Night")
      }
    }

    var symbol: String {
      switch self {
      case .dawn: "sun.haze"
      case .sunrise: "sunrise"
      case .noon: "sun.max"
      case .afternoon: "sun.min"
      case .sunset: "sunset"
      case .night: "moon.stars"
      }
    }

    var isPrayer: Bool { self != .sunrise }
    static var prayers: [Event] { allCases.filter(\.isPrayer) }
  }

  /// The civil day, "2026-02-18".
  let day: String
  let times: [Event: Date]

  /// `midpoint` sets the afternoon prayer halfway between noon and sunset (`MIDPOINT_PREFERENCE`),
  /// as the site's `prayerSchedule` does; it is what the person chose unless a caller says.
  init?(place: PracticePlace, day: String, midpoint: Bool = WidgetPlace.midpoint) {
    guard let zone = TimeZone(identifier: place.timeZone) else { return nil }
    let coordinates = Coordinates(latitude: place.latitude, longitude: place.longitude)
    // Karachi's 18 degrees, bounded past 48 degrees north or south by a seventh of the night, as
    // `packages/practices` sets it (`karachi-18-v2`). Adhan's own recommendation looks north only.
    var parameters = CalculationMethod.karachi.params
    parameters.highLatitudeRule = abs(place.latitude) > 48 ? .seventhOfTheNight : .middleOfTheNight
    func calculate(_ day: String) -> PrayerTimes? {
      PrayerTimes(coordinates: coordinates, date: CalendarDay.components(day), calculationParameters: parameters)
    }
    guard var t = calculate(day) else { return nil }
    // The zone can cross the geographical date line: solar noon is held to the civil day asked.
    let noonDay = CalendarDay.at(t.dhuhr, in: zone)
    let shift = CalendarDay.between(noonDay, day)
    if shift != 0, let shifted = calculate(CalendarDay.adding(shift, to: day)) { t = shifted }
    self.day = day
    // The midpoint between noon and sunset, to the minute as the site rounds it. The Karachi
    // method sets the sunset prayer at sunset itself, so the maghrib is the sunset.
    let half = (t.dhuhr.timeIntervalSince1970 + t.maghrib.timeIntervalSince1970) / 2
    let afternoon = midpoint ? Date(timeIntervalSince1970: (half / 60).rounded() * 60) : t.asr
    times = [.dawn: t.fajr, .sunrise: t.sunrise, .noon: t.dhuhr, .afternoon: afternoon, .sunset: t.maghrib, .night: t.isha]
  }

  init?(latitude: Double, longitude: Double, date: Date, timeZone: TimeZone) {
    self.init(
      place: PracticePlace(label: "", latitude: latitude, longitude: longitude, timeZone: timeZone.identifier),
      day: CalendarDay.at(date, in: timeZone)
    )
  }
}

/// One moment of the day: an event and when.
struct PrayerMoment: Equatable {
  let event: PrayerSchedule.Event
  let at: Date
}

/// A day's prayers at a place and, when the day is today, where it stands (`prayerDay`): the
/// event whose time it is (a prayer, or sunrise until noon; before dawn, last night's prayer)
/// and the next prayer, tomorrow's dawn after the night prayer.
struct PrayerDay {
  let day: String
  let today: Bool
  let times: [PrayerSchedule.Event: Date]
  let current: PrayerMoment?
  let next: PrayerMoment?
  /// The moment the present one runs to, whatever it is: sunrise while it is dawn, since sunrise
  /// ends the dawn prayer's time, and otherwise the next prayer. What the head says comes next.
  let upcoming: PrayerMoment?
  let zone: TimeZone

  init?(place: PracticePlace, now: Date, on day: String? = nil) {
    guard let zone = TimeZone(identifier: place.timeZone) else { return nil }
    let today = CalendarDay.at(now, in: zone)
    let day = day ?? today
    // From yesterday to tomorrow, so the hours before dawn and after night read right.
    let window = (-1...1).compactMap { PrayerSchedule(place: place, day: CalendarDay.adding($0, to: today)) }
    let events = window.flatMap { schedule in
      PrayerSchedule.Event.allCases.compactMap { event in schedule.times[event].map { PrayerMoment(event: event, at: $0) } }
    }.sorted { $0.at < $1.at }
    let current = events.last { $0.at <= now }
    let next = events.first { $0.event.isPrayer && $0.at > now }
    let upcoming = events.first { $0.at > now }
    guard let shown = day == today ? window.first(where: { $0.day == today }) : PrayerSchedule(place: place, day: day) else { return nil }
    self.day = day
    self.today = day == today
    self.times = shown.times
    self.current = day == today ? current : nil
    self.next = next
    self.upcoming = upcoming
    self.zone = zone
  }

  /// Whether the next prayer falls on another day than the one shown.
  var nextIsTomorrow: Bool {
    guard let next else { return false }
    return CalendarDay.at(next.at, in: zone) != day
  }
}

extension PrayerDay {
  /// Where the day stands and what comes next, as Practices' head and the widget say it: "It's
  /// noon." (or "The sun is up." between sunrise and noon), then "Afternoon in 2h 5m."; at dawn,
  /// "Sunrise in 45m.", the end of the dawn prayer's time (`upcoming`).
  func standing(next: PrayerMoment, now: Date) -> (lead: String, rest: String) {
    let lead: String
    if let current, current.event.isPrayer {
      lead = String(localized: "It's \(current.event.label.lowercased()).")
    } else {
      lead = String(localized: "The sun is up.")
    }
    return (lead, String(localized: "\(next.event.label) in \(Clock.span(next.at.timeIntervalSince(now)))."))
  }
}

/// The words the site uses for time (`apps/web/lib/practices.ts`).
enum Clock {
  /// "5:04 AM" on the place's clock, "12 PM" on the hour (`time`).
  static func at(_ date: Date?, in zone: TimeZone) -> String {
    guard let date else { return String(localized: "Unavailable") }
    return time(date, in: zone)
  }

  /// A time of day on a zone's clock, "5:04 AM", and on the hour without its minutes, "12 PM",
  /// as compact as it can be said; the site's `timeOfDay` says it alike.
  static func time(_ date: Date, in zone: TimeZone = .current) -> String {
    saysMinutes(date, in: zone)
      ? date.formatted(Date.FormatStyle(date: .omitted, time: .shortened, timeZone: zone))
      : date.formatted(Date.FormatStyle(timeZone: zone).hour())
  }

  /// Whether a time says its minutes: always but on the hour, and always on a 24 hour clock,
  /// where "13" alone would read as no time at all.
  static func saysMinutes(_ date: Date, in zone: TimeZone = .current) -> Bool {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    return calendar.component(.minute, from: date) != 0 || !twelveHour
  }

  /// Whether the reader's clock names the half of the day (AM and PM) rather than counting to 24.
  private static var twelveHour: Bool {
    (DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: .current) ?? "a").contains("a")
  }

  /// "5h 18m", "1h" on the hour, or "18m", never less than a minute.
  static func span(_ seconds: TimeInterval) -> String {
    let minutes = max(1, Int((abs(seconds) / 60).rounded()))
    let hours = minutes / 60
    guard hours > 0 else { return "\(minutes)m" }
    return minutes % 60 == 0 ? "\(hours)h" : "\(hours)h \(minutes % 60)m"
  }

  /// The zone's short name now: "PDT", or "GMT+3" where it has no letters.
  static func zoneShort(_ zone: TimeZone, at date: Date = .now) -> String {
    zone.abbreviation(for: date) ?? zone.identifier
  }

  /// The zone's long name now: "Mountain Standard Time".
  static func zoneName(_ zone: TimeZone, at date: Date = .now) -> String {
    zone.localizedName(for: zone.isDaylightSavingTime(for: date) ? .daylightSaving : .standard, locale: .current) ?? zone.identifier
  }
}
