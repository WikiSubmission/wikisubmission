import Foundation

/// A sura recited verse by verse, as the site's reader recites it (`apps/web/lib/recitations.ts`):
/// the Basmalah, verse 0, first where the sura opens with one, then every verse; at its end the
/// next sura, or the same again when the person has it repeat, and after the last sura nothing.
@MainActor
enum Recitation {
  /// Plays sura `chapter` from `verse` in the reciter the settings name. Verse 1 starts at the
  /// Basmalah where there is one, as the site's play button does.
  static func play(_ chapter: Int, from verse: Int = 1, includeOpening: Bool = true, on player: Player) {
    let items = items(for: chapter)
    let start = includeOpening && verse == 1 && Catalog.shared.chapter(chapter)?.opensWithBasmalah == true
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

  /// The suras a recitation still being recorded has any verse of, each with the verses it has,
  /// in order, its Basmalah as verse 0 (`quran_recorded`).
  struct Recorded: Decodable, Identifiable, Hashable {
    let chapterNumber: Int
    let verses: [Int]
    var id: Int { chapterNumber }

    /// The numbered verses among them, which a count of the sura's verses is set against.
    var numbered: Int { verses.count(where: { $0 > 0 }) }

    enum CodingKeys: String, CodingKey {
      case chapterNumber = "chapter_number"
      case verses
    }
  }

  /// What a recitation has recorded so far, sura by sura. Nothing for one not published.
  static func recorded(_ reciter: String) async throws -> [Recorded] {
    try await Backend.client.rpc("quran_recorded", params: ["p_reciter": reciter]).execute().value
  }

  private static var recent: (voice: String, expires: Date, rows: [Recorded])?

  /// An unavailable list leaves playback alone. Browse All always reads afresh.
  static func missing(_ key: VerseKey, reciter: String) async -> Bool {
    let rows: [Recorded]
    if let recent, recent.voice == reciter, recent.expires > Date() {
      rows = recent.rows
    } else {
      guard let found = try? await recorded(reciter) else { return false }
      rows = found
      recent = (reciter, Date().addingTimeInterval(60), found)
    }
    return !rows.contains { $0.chapterNumber == key.chapter && $0.verses.contains(key.verse) }
  }

  /// Plays only the verses recorded, from sura `chapter` (the first recorded where nil) on through
  /// every recorded sura after it, so a recitation in progress is heard without its gaps. Returns
  /// the verse it starts at, its sura's opening where that is the Basmalah, for the reader to open.
  @discardableResult
  static func playRecorded(_ suras: [Recorded], from chapter: Int? = nil, on player: Player) -> VerseKey? {
    let start = chapter.flatMap { c in suras.firstIndex { $0.chapterNumber == c } } ?? 0
    guard suras.indices.contains(start) else { return nil }
    var rest = Array(suras[(start + 1)...])
    let first = suras[start]
    sura = first.chapterNumber
    player.play(items(for: first.chapterNumber, only: first.verses), then: {
      guard !rest.isEmpty else { return nil }
      let next = rest.removeFirst()
      sura = next.chapterNumber
      return items(for: next.chapterNumber, only: next.verses)
    })
    return VerseKey(chapter: first.chapterNumber, verse: max(1, first.verses.first ?? 1))
  }

  /// A sura's verses as the player's items, or only those named in `only`.
  static func items(for chapter: Int, only: [Int]? = nil) -> [Player.Item] {
    guard let sura = Catalog.shared.chapter(chapter) else { return [] }
    let reciter = ReaderSettings.shared.reciter
    let voice = Catalog.shared.reciter(reciter)?.shown ?? ""
    let partial = Catalog.shared.reciter(reciter)?.isInProgress == true
    let first = sura.opensWithBasmalah ? 0 : 1
    let verses = only?.filter { (first...sura.verseCount).contains($0) } ?? Array(first...sura.verseCount)
    return verses.map { verse in
      let key = VerseKey(chapter: chapter, verse: verse)
      return Player.Item(
        id: key.description, title: "Verse \(key)", subtitle: voice,
        url: QuranAPI.recitation(key, reciter: reciter), album: "Sura \(chapter)",
        // The sura's cover is every one of its verses' artwork, as an album's is its tracks'.
        artwork: Covers.url("sura-\(chapter)"), skipsWhenMissing: partial ? true : nil,
        checkReciter: partial && only == nil ? reciter : nil
      )
    }
  }
}
