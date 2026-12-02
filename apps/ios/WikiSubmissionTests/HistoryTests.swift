import Foundation
import Testing
@testable import WikiSubmission

/// History's own rules (docs/Features/history.md): the periods it gathers rows under, the window a
/// visit or a search carries on in, how far a visit reaches, and what a guest's device keeps.
struct HistoryTests {
  private let calendar: Calendar = {
    var c = Calendar(identifier: .gregorian)
    c.timeZone = TimeZone(identifier: "America/Los_Angeles")!
    return c
  }()

  /// Noon on a Wednesday, so the days around it are plain.
  private var now: Date { calendar.date(from: DateComponents(year: 2026, month: 11, day: 4, hour: 12))! }

  private func visit(_ ref: String = "2", kind: HistoryKind = .chapter, last: Date) -> Visit {
    Visit(id: UUID(), kind: kind, ref: ref, startedAt: last.addingTimeInterval(-60), lastAt: last, seconds: 60)
  }

  @Test func theNearDaysByNameThenEachMonth() {
    let day: TimeInterval = 86_400
    #expect(HistoryPeriod.of(now.addingTimeInterval(-3600), now: now, calendar: calendar) == .today)
    #expect(HistoryPeriod.of(now.addingTimeInterval(-day), now: now, calendar: calendar) == .yesterday)
    #expect(HistoryPeriod.of(now.addingTimeInterval(-5 * day), now: now, calendar: calendar) == .week)
    #expect(HistoryPeriod.of(now.addingTimeInterval(-20 * day), now: now, calendar: calendar) == .month)
    #expect(HistoryPeriod.of(now.addingTimeInterval(-60 * day), now: now, calendar: calendar) == .older(year: 2026, month: 9))
  }

  /// Rows keep their order, the latest first, each period once.
  @Test func gatheredInOrderEachPeriodOnce() {
    let day: TimeInterval = 86_400
    let visits = [now, now.addingTimeInterval(-3600), now.addingTimeInterval(-day), now.addingTimeInterval(-3 * day)]
      .map { visit(last: $0) }
    let groups = HistoryPeriod.gather(visits, now: now, calendar: calendar, by: \.lastAt)
    #expect(groups.map(\.period) == [.today, .yesterday, .week])
    #expect(groups.map(\.items.count) == [2, 1, 1])
  }

  /// Back within 30 minutes of its last moment is the same visit; past it, a new one; another sura
  /// is never it.
  @Test func aVisitCarriesOnWithinHalfAnHour() {
    let earlier = visit(last: now.addingTimeInterval(-29 * 60))
    #expect(HistoryRules.continuing([earlier], kind: .chapter, ref: "2", at: now)?.id == earlier.id)
    #expect(HistoryRules.continuing([earlier], kind: .chapter, ref: "3", at: now) == nil)
    #expect(HistoryRules.continuing([earlier], kind: .verse, ref: "2", at: now) == nil)
    let older = visit(last: now.addingTimeInterval(-31 * 60))
    #expect(HistoryRules.continuing([older], kind: .chapter, ref: "2", at: now) == nil)
  }

  /// The same words within two minutes, whatever their case, are the same search.
  @Test func theSameWordsWithinTwoMinutes() {
    let search = SearchEntry(id: UUID(), query: "Mercy", scope: "", searchedAt: now.addingTimeInterval(-90))
    #expect(HistoryRules.continuing([search], query: "mercy", at: now)?.id == search.id)
    #expect(HistoryRules.continuing([search], query: "mercy", at: now.addingTimeInterval(60)) == nil)
    #expect(HistoryRules.continuing([search], query: "mercy of god", at: now) == nil)
  }

  /// How far only grows, and where it got to follows the furthest.
  @Test func howFarOnlyGrows() {
    var reading = visit(last: now)
    reading.reach(progress: 0.4, reached: "114")
    reading.reach(progress: 0.1, reached: "29")
    #expect(reading.progress == 0.4 && reading.reached == "114")
    reading.reach(progress: 0.97, reached: "280")
    // It began at verse 29, past the sura's opening, so reaching the end is not the whole sura.
    #expect(!reading.isFinished(verses: 286) && reading.reached == "280")
    var work = visit("a-work", kind: .work, last: now)
    work.reach(progress: nil, reached: "page:34")
    #expect(work.reached == "page:34" && work.progress == nil)
  }

  /// A visit kept again is the one visit, moved to its place; the device keeps the latest only.
  @Test func keptByIdAndCapped() {
    let first = visit(last: now.addingTimeInterval(-600))
    var list = HistoryRules.upsert(first, into: [], cap: 3)
    var grown = first
    grown.lastAt = now
    grown.seconds = 300
    list = HistoryRules.upsert(grown, into: list, cap: 3)
    #expect(list.count == 1 && list[0].seconds == 300)
    for minutes in 1...5 { list = HistoryRules.upsert(visit("\(minutes)", last: now.addingTimeInterval(Double(-minutes * 60))), into: list, cap: 3) }
    #expect(list.count == 3)
    #expect(list.first?.id == grown.id)
    #expect(list.map(\.lastAt) == list.map(\.lastAt).sorted(by: >))
  }

  /// The references the table takes, and the introduction by its own name.
  @Test func referencesAsTheTableTakesThem() {
    #expect(HistoryKind.chapter.isValid("114") && !HistoryKind.chapter.isValid("115"))
    #expect(HistoryKind.verse.isValid("2:255") && !HistoryKind.verse.isValid("2"))
    #expect(HistoryKind.introduction.isValid("introduction") && !HistoryKind.introduction.isValid("1"))
    #expect(HistoryKind.work.isValid("quran-the-final-testament") && !HistoryKind.work.isValid("Not A Slug"))
    // A look, not a reading: a few seconds on screen, a verse's sheet sooner.
    #expect(HistoryKind.verse.threshold == 2 && HistoryKind.chapter.threshold == 3)
    #expect(HistoryKind.work.threshold == 3 && HistoryKind.appendix.threshold == 3)
  }

  /// A result opened is kept by its page on the site.
  @Test func aRoutesPageOnTheSite() {
    #expect(Route.sura(2, verse: 255).sitePath == "/quran/2?verse=255")
    #expect(Route.appendix(19).sitePath == "/quran/appendices/19")
    #expect(Route.work("a-work", page: 3).sitePath == "/library/work/a-work?page=3")
    #expect(Route.bookmarks.sitePath == nil)
  }

  /// The site's History page opens the app's, on the searches where it names them.
  @Test func theHistoryPage() {
    #expect(Route(path: "/quran/history") == .history())
    #expect(Route(path: "/quran/history?view=searches") == .history(searches: true))
    #expect(Route.history().room == .quran)
  }

  @Test func aSuraReadsAsTheVersesFromWhereItBegan() {
    var visit = Visit(id: UUID(), kind: .chapter, ref: "2", startedAt: .now, lastAt: .now, seconds: 60)
    visit.reach(progress: 0.11, reached: "30")
    visit.reach(progress: 0.04, reached: "12")
    visit.reach(progress: 0.14, reached: "40")
    #expect(visit.verseRange == "2:12-40")
    var one = Visit(id: UUID(), kind: .chapter, ref: "36", startedAt: .now, lastAt: .now, seconds: 5)
    one.reach(progress: 0.1, reached: "8")
    #expect(one.verseRange == "36:8")
    #expect(Visit.earlier("page:3", "page:1") == "page:3")
  }

  /// A sura is finished only when read from its opening to its end: a range near the end that
  /// reaches the last verse is not the whole sura.
  @Test func finishedOnlyFromTheOpening() {
    func read(_ from: Int, _ to: Int, of verses: Int) -> Visit {
      var visit = Visit(id: UUID(), kind: .chapter, ref: "2", startedAt: .now, lastAt: .now, seconds: 600)
      visit.reach(progress: Double(from) / Double(verses), reached: "\(from)")
      visit.reach(progress: Double(to) / Double(verses), reached: "\(to)")
      return visit
    }
    #expect(read(1, 286, of: 286).isFinished(verses: 286))
    // Within the opening twentieth: ceil(286 / 20) is 15.
    #expect(read(12, 286, of: 286).isFinished(verses: 286))
    #expect(!read(16, 286, of: 286).isFinished(verses: 286))
    #expect(!read(280, 286, of: 286).isFinished(verses: 286))
    // A short sura's opening is its first verse.
    #expect(read(1, 7, of: 7).isFinished(verses: 7))
    #expect(!read(2, 7, of: 7).isFinished(verses: 7))
    // Without its count, or where it began, a sura is not finished.
    #expect(!read(1, 286, of: 286).isFinished(verses: nil))
    var appendix = Visit(id: UUID(), kind: .appendix, ref: "1", startedAt: .now, lastAt: .now, seconds: 60)
    appendix.reach(progress: 0.97, reached: nil)
    #expect(appendix.isFinished(verses: nil))
  }
}
