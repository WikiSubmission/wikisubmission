import Foundation
import WidgetKit

/// What the Verse of the day widget shows, handed to it through the App Group
/// (`WidgetVerseStore`): the day's verse with its theme, as the Quran tab's card has them, in the
/// reader's translation, and a pool of verses drawn from the whole book for the widget's Another
/// verse, which it draws from on its own. Written as the Quran's front loads and once a launch,
/// and only once a day in one translation, so the pool holds still through the day and a verse
/// the widget drew stays in it; the day the run has no verse for gets one drawn for the day, as
/// the tab does (`Suggestions.random`).
@MainActor
enum VerseWidgetShare {
  /// How many the widget draws among; forty days of Another verse before one comes round.
  static let poolSize = 40

  static func update() async {
    let translation = ReaderSettings.shared.primary
    let date = Suggestions.todayUTC()
    if let kept = WidgetVerseStore.read(), kept.date == date, kept.translation == translation.rawValue { return }
    await Catalog.shared.load()
    await Suggestions.shared.load()
    guard let chapters = Catalog.shared.chapters.value, !chapters.isEmpty else { return }
    let run = Suggestions.shared.today
    let todayKey = run?.key ?? Suggestions.random(from: chapters, day: .now)
    var keys: [VerseKey] = []
    // Each as likely as any, none twice and never the day's own; the book is long enough that
    // forty draws find forty in a few tries more.
    for _ in 0..<(poolSize * 4) where keys.count < poolSize {
      guard let key = Suggestions.random(from: chapters), key != todayKey, !keys.contains(key) else { continue }
      keys.append(key)
    }
    guard let found = try? await SearchService.verses([todayKey].compactMap { $0 } + keys, in: translation) else { return }
    let made = { (v: Verse) -> WidgetVerse in
      let sura = Catalog.shared.chapter(v.chapterNumber)?.title(in: translation) ?? "Sura \(v.chapterNumber)"
      return WidgetVerse(key: v.key.description, text: v.plain(translation), citation: "\(sura), \(v.key.description)")
    }
    let today = todayKey.flatMap { key in found.first { $0.key == key } }.map(made)
    let pool = found.filter { $0.key != todayKey }.map(made)
    let verses = WidgetVerses(date: date, translation: translation.rawValue, theme: run?.theme, today: today, pool: pool)
    if WidgetVerseStore.write(verses) { WidgetCenter.shared.reloadTimelines(ofKind: WidgetVerseStore.kind) }
  }
}
