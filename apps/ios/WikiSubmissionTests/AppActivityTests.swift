import Foundation
import Testing
@testable import WikiSubmission

@MainActor
struct AppActivityTests {
  @Test func pauseAndUnknownSettingSkipReports() async {
    let suite = UUID().uuidString
    let defaults = UserDefaults(suiteName: suite)!
    defer { defaults.removePersistentDomain(forName: suite) }
    let activity = AppActivity()
    var reports: [Int] = []
    for (day, setting) in [(100, true), (101, nil), (102, false)] as [(Int, Bool?)] {
      await activity.count(day: day, defaults: defaults, paused: { setting }) { gap in
        reports.append(gap)
        return day
      }
    }
    #expect(reports == [31])
    #expect(defaults.integer(forKey: Preferences.Key.appActivityDay(for: .open)) == 102)
  }

  @Test func independentDaysAcrossLaunches() async {
    let suite = UUID().uuidString
    let defaults = UserDefaults(suiteName: suite)!
    defer { defaults.removePersistentDomain(forName: suite) }
    var sent: [AppActivity.Kind] = []
    for day in [100, 100, 101, 102] {
      let activity = AppActivity()
      for kind in AppActivity.Kind.allCases {
        await activity.count(day: day, defaults: defaults, kind: kind, paused: { kind == .search ? nil : kind == .reading }) { _ in
          sent.append(kind)
          return day + 1
        }
      }
    }
    #expect(sent == [.open, .listening, .open, .listening])
  }

  @Test func countsOnlyOnceAfterSuccess() async {
    let suite = UUID().uuidString
    let defaults = UserDefaults(suiteName: suite)!
    defer { defaults.removePersistentDomain(forName: suite) }
    let activity = AppActivity()
    var gaps: [Int] = []
    await activity.count(day: 100, defaults: defaults, paused: { false }) { _ in throw URLError(.notConnectedToInternet) }
    await activity.count(day: 100, defaults: defaults, paused: { false }) { gap in
      await activity.count(day: 100, defaults: defaults, paused: { false }) { _ in Issue.record("Duplicate report"); return 100 }
      gaps.append(gap)
      return 100
    }
    for day in [100, 101, 108, 138, 200] {
      await AppActivity().count(day: day, defaults: defaults, paused: { false }) { gap in
        gaps.append(gap)
        return day
      }
    }
    #expect(gaps == [31, 1, 7, 30, 31])
  }
}
