import Foundation

/// Where the kept city's prayers stand now, for the badge on the Practices tab: how long until the
/// next prayer, or Now once one's time has just begun.
struct PrayerStanding {
  let until: TimeInterval
  /// How long ago the prayer whose time it is began; none between sunrise and noon, which is no
  /// prayer's time.
  private let since: TimeInterval?

  /// How long a prayer's time reads as Now once it has begun.
  private static let fresh: TimeInterval = 5 * 60

  init?(place: PracticePlace, now: Date) {
    guard let day = PrayerDay(place: place, now: now), let next = day.next else { return nil }
    until = next.at.timeIntervalSince(now)
    since = day.current.flatMap { $0.event.isPrayer ? now.timeIntervalSince($0.at) : nil }
  }

  /// Whether a prayer's time has just begun.
  var isNow: Bool { since.map { $0 < Self.fresh } ?? false }

  /// The badge's words, kept compact: "Now", else within the hour "23m", "4m"; none while the next
  /// prayer is an hour or more away, so the badge comes only as one nears.
  var badge: String? {
    if isNow { return String(localized: "Now") }
    return until < 3600 ? Clock.span(until) : nil
  }
}
