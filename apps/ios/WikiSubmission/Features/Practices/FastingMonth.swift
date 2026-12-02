import Foundation

/// The month of fasting at a place, counted as Masjid Tucson counts it and as the site works it
/// out (`packages/practices/src/fasting.ts`): the new moon nearest twelve lunations a year from
/// 2026's opens it; a lunar day begins at sunset, so a new moon born before the place's sunset
/// makes the next day the first fast, and one born after it the day after that; the last fast is
/// the day of the next new moon if it is born before that day's sunset, the day after if not.
/// The Night of Destiny, the 27th night, begins at sunset on the 26th fast.
struct FastingMonth {
  struct Day: Identifiable {
    let date: String
    let dawn: Date?
    let sunset: Date?
    var id: String { date }

    /// Dawn to sunset, "13h 2m".
    var length: String? {
      guard let dawn, let sunset else { return nil }
      return Clock.span(sunset.timeIntervalSince(dawn))
    }
  }

  let first: String
  let last: String
  let nightOfDestiny: String
  let days: [Day]

  /// The new moon that opened the month in 2026: 17 February, 12:01 UTC.
  private static let anchor = Date(timeIntervalSince1970: 1_771_329_660)
  /// The mean lunation; twelve make the lunar year.
  private static let lunation = 29.530588853 * 86400

  /// The month that opens with the new moon `years` lunar years after 2026's. Nil outside 2000 to 2100.
  static func of(_ place: PracticePlace, years: Int) -> FastingMonth? {
    guard let zone = TimeZone(identifier: place.timeZone) else { return nil }
    let opening = NewMoon.nearest(anchor.addingTimeInterval(Double(years) * 12 * lunation))
    let closing = NewMoon.nearest(opening.addingTimeInterval(lunation))
    func bornBeforeSunset(_ moon: Date) -> (date: String, before: Bool) {
      let date = CalendarDay.at(moon, in: zone)
      let sunset = PrayerSchedule(place: place, day: date)?.times[.sunset]
      // Where the sun does not set that day, the new moon counts as before it.
      return (date, sunset.map { moon < $0 } ?? true)
    }
    let start = bornBeforeSunset(opening)
    let end = bornBeforeSunset(closing)
    let first = CalendarDay.adding(start.before ? 1 : 2, to: start.date)
    let last = end.before ? end.date : CalendarDay.adding(1, to: end.date)
    guard first >= "2000-01-01", last <= "2100-12-31" else { return nil }
    let count = CalendarDay.between(first, last) + 1
    let days = (0..<count).map { i -> Day in
      let date = CalendarDay.adding(i, to: first)
      let schedule = PrayerSchedule(place: place, day: date)
      return Day(date: date, dawn: schedule?.times[.dawn], sunset: schedule?.times[.sunset])
    }
    return FastingMonth(first: first, last: last, nightOfDestiny: CalendarDay.adding(25, to: first), days: days)
  }

  /// The month under way at a place, or the next once its last fast has passed. Worked out once
  /// for a place, a day and the afternoon's method, then kept: finding it builds a schedule for
  /// every day of up to four months, and Practices asks on every redraw (each minute, each letter
  /// of its head as it is typed).
  static func current(_ place: PracticePlace, now: Date) -> FastingMonth? {
    guard let zone = TimeZone(identifier: place.timeZone) else { return nil }
    let today = CalendarDay.at(now, in: zone)
    let key = "\(place.id)|\(today)|\(WidgetPlace.midpoint)"
    if let kept = memo.withLock({ $0 }), kept.key == key { return kept.month }
    let around = Int((now.timeIntervalSince(anchor) / (12 * lunation)).rounded(.down))
    let found = ((around - 1)...(around + 2)).lazy
      .compactMap { of(place, years: $0) }
      .first { $0.last >= today }
    memo.withLock { $0 = (key, found) }
    return found
  }

  /// The last month worked out, by its place, day and method.
  private static let memo = LockedValue<(key: String, month: FastingMonth?)?>(nil)

  /// Where today stands in the month (`fastingNow`).
  enum Standing {
    case before(days: Int)
    case fasting(day: Int, of: Int, today: Day, beforeDawn: Bool)
    case broken(day: Int, of: Int, tomorrow: Day?)
  }

  func standing(in zone: TimeZone, now: Date) -> Standing {
    let today = CalendarDay.at(now, in: zone)
    if today < first { return .before(days: CalendarDay.between(today, first)) }
    let index = CalendarDay.between(first, today)
    guard let day = days[safe: index] else { return .before(days: 0) }
    if let sunset = day.sunset, now >= sunset { return .broken(day: index + 1, of: days.count, tomorrow: days[safe: index + 1]) }
    return .fasting(day: index + 1, of: days.count, today: day, beforeDawn: day.dawn.map { now < $0 } ?? false)
  }
}

/// The instant of a new moon, by Meeus (Astronomical Algorithms, chapter 49), within a minute or
/// two of the ephemeris, which is what the site's `astronomy-engine` gives it.
enum NewMoon {
  /// The new moon nearest `estimate`, which is within a day of one.
  static func nearest(_ estimate: Date) -> Date {
    let jd = estimate.timeIntervalSince1970 / 86400 + 2_440_587.5
    let k = ((jd - 2_451_550.09766) / 29.530588861).rounded()
    return at(k: k)
  }

  static func at(k: Double) -> Date {
    let t = k / 1236.85
    let jde = 2_451_550.09766 + 29.530588861 * k + 0.00015437 * t * t - 0.000000150 * pow(t, 3) + 0.00000000073 * pow(t, 4)
    let e = 1 - 0.002516 * t - 0.0000074 * t * t
    let rad = Double.pi / 180
    let m = (2.5534 + 29.10535670 * k - 0.0000014 * t * t - 0.00000011 * pow(t, 3)) * rad
    let mp = (201.5643 + 385.81693528 * k + 0.0107582 * t * t + 0.00001238 * pow(t, 3) - 0.000000058 * pow(t, 4)) * rad
    let f = (160.7108 + 390.67050284 * k - 0.0016118 * t * t - 0.00000227 * pow(t, 3) + 0.000000011 * pow(t, 4)) * rad
    let omega = (124.7746 - 1.56375588 * k + 0.0020672 * t * t + 0.00000215 * pow(t, 3)) * rad
    var c = -0.40720 * sin(mp) + 0.17241 * e * sin(m) + 0.01608 * sin(2 * mp) + 0.01039 * sin(2 * f)
    c += 0.00739 * e * sin(mp - m) - 0.00514 * e * sin(mp + m) + 0.00208 * e * e * sin(2 * m)
    c += -0.00111 * sin(mp - 2 * f) - 0.00057 * sin(mp + 2 * f) + 0.00056 * e * sin(2 * mp + m)
    c += -0.00042 * sin(3 * mp) + 0.00042 * e * sin(m + 2 * f) + 0.00038 * e * sin(m - 2 * f)
    c += -0.00024 * e * sin(2 * mp - m) - 0.00017 * sin(omega) - 0.00007 * sin(mp + 2 * m)
    c += 0.00004 * sin(2 * mp - 2 * f) + 0.00004 * sin(3 * m) + 0.00003 * sin(mp + m - 2 * f)
    c += 0.00003 * sin(2 * mp + 2 * f) - 0.00003 * sin(mp + m + 2 * f) + 0.00003 * sin(mp - m + 2 * f)
    c += -0.00002 * sin(mp - m - 2 * f) - 0.00002 * sin(3 * mp + m) + 0.00002 * sin(4 * mp)
    let planetary: [(Double, Double, Double, Double)] = [
      (0.000325, 299.77, 0.107408, -0.009173), (0.000165, 251.88, 0.016321, 0), (0.000164, 251.83, 26.651886, 0),
      (0.000126, 349.42, 36.412478, 0), (0.000110, 84.66, 18.206239, 0), (0.000062, 141.74, 53.303771, 0),
      (0.000060, 207.14, 2.453732, 0), (0.000056, 154.84, 7.306860, 0), (0.000047, 34.52, 27.261239, 0),
      (0.000042, 207.19, 0.121824, 0), (0.000040, 291.34, 1.844379, 0), (0.000037, 161.72, 24.198154, 0),
      (0.000035, 239.56, 25.513099, 0), (0.000023, 331.55, 3.592518, 0),
    ]
    for (coefficient, a, b, cc) in planetary { c += coefficient * sin((a + b * k + cc * t * t) * rad) }
    // Terrestrial Time to UTC: about 69 seconds in this century.
    let unix = (jde + c - 2_440_587.5) * 86400 - 69
    return Date(timeIntervalSince1970: unix)
  }
}

/// A value kept behind a lock, for a cache read from any thread.
final class LockedValue<Value>: @unchecked Sendable {
  private var value: Value
  private let lock = NSLock()

  init(_ value: Value) { self.value = value }

  func withLock<T>(_ body: (inout Value) -> T) -> T {
    lock.lock()
    defer { lock.unlock() }
    return body(&value)
  }
}
