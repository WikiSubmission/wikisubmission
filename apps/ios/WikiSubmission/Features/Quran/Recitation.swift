import Foundation

/// A sura recited verse by verse, as the site's reader recites it (`apps/web/lib/recitations.ts`):
/// the Basmalah, verse 0, first where the sura opens with one, then every verse; at its end the
/// next sura, or the same again when the person has it repeat, and after the last sura nothing.
@MainActor
enum Recitation {
  /// Plays sura `chapter` from `verse` in the reciter the settings name. Verse 1 starts at the
  /// Basmalah where there is one, as the site's play button does.
  static func play(_ chapter: Int, from verse: Int = 1, on player: Player) {
    let items = items(for: chapter)
    let start = verse == 1 && Catalog.shared.chapter(chapter)?.opensWithBasmalah == true
      ? 0 : items.firstIndex { $0.id == "\(chapter):\(verse)" } ?? 0
    sura = chapter
    player.play(items, from: start, then: following)
  }

  /// The sura being recited, which the next is counted from.
  private static var sura = 1

  /// What follows a sura's end, each sura handing on to the one after it, so a recitation runs on
  /// through the book.
  private static func following() -> [Player.Item]? {
    let next = ReaderSettings.shared.repeats ? sura : sura + 1
    guard next <= 114 else { return nil }
    sura = next
    return items(for: next)
  }

  static func items(for chapter: Int) -> [Player.Item] {
    guard let sura = Catalog.shared.chapter(chapter) else { return [] }
    let reciter = ReaderSettings.shared.reciter
    let voice = Catalog.shared.reciter(reciter)?.shown ?? ""
    let partial = Catalog.shared.reciter(reciter)?.isInProgress == true
    let first = sura.opensWithBasmalah ? 0 : 1
    return (first...sura.verseCount).map { verse in
      let key = VerseKey(chapter: chapter, verse: verse)
      return Player.Item(
        id: key.description, title: "Verse \(key)", subtitle: voice,
        url: QuranAPI.recitation(key, reciter: reciter), album: "Sura \(chapter)",
        // The sura's cover is every one of its verses' artwork, as an album's is its tracks'.
        artwork: Covers.url("sura-\(chapter)"), skipsWhenMissing: partial ? true : nil
      )
    }
  }
}
