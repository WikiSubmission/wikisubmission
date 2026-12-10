import Foundation
import Testing
@testable import WikiSubmission

/// The chip over a gathering saying how long until it meets (`untilWords`), as the site's tests
/// hold it (`time.test.ts`).
struct CommunityUntilTests {
  private static let angeles = TimeZone(identifier: "America/Los_Angeles")!
  private static let utc = TimeZone(identifier: "UTC")!

  private static func at(_ iso: String) -> Date {
    try! Date(iso, strategy: .iso8601)
  }

  private static func words(_ starts: String, from now: String, zone: TimeZone = angeles, repeats: Bool = false) -> String {
    Community.Meetup.untilWords(at(starts), now: at(now), zone: zone, repeats: repeats)
  }

  /// From 6:29 AM on a Thursday in Los Angeles, Friday at noon, Saturday at 6:30 PM and Sunday at
  /// 1 PM: by the hours the last two both rounded to three days.
  @Test func countsDaysByTheCalendar() {
    let now = "2026-12-10T14:29:00Z"
    #expect(Self.words("2026-12-11T20:00:00Z", from: now) == "In 1 day")
    #expect(Self.words("2026-12-13T02:30:00Z", from: now) == "In 2 days")
    #expect(Self.words("2026-12-13T21:00:00Z", from: now) == "In 3 days")
  }

  /// Thursday at 8 PM to Saturday at 10 AM is two days on the community's clock, one on UTC's.
  @Test func countsOnTheCommunitysClock() {
    let evening = "2026-12-11T04:00:00Z"
    #expect(Self.words("2026-12-12T18:00:00Z", from: evening, repeats: true) == "Next in 2 days")
    #expect(Self.words("2026-12-12T18:00:00Z", from: evening, zone: Self.utc, repeats: true) == "Next in 1 day")
  }

  @Test func withinTheDayCountsTheHoursAndMinutes() {
    let evening = "2026-12-11T04:00:00Z"
    #expect(Self.words("2026-12-11T06:00:00Z", from: evening) == "In 2 hours")
    #expect(Self.words("2026-12-11T04:25:00Z", from: evening) == "In 25 minutes")
    #expect(Self.words("2026-12-11T03:59:00Z", from: evening) == "Now")
  }

  @Test func pastAFortnightCountsWeeksThenMonths() {
    let now = "2026-11-12T12:00:00Z"
    #expect(Self.words("2026-12-02T12:00:00Z", from: now, zone: Self.utc) == "In 3 weeks")
    #expect(Self.words("2027-02-10T12:00:00Z", from: now, zone: Self.utc) == "In 3 months")
  }
}
