import Foundation
import StudyKit

/// How the old app's rows are named in StudyKit's terms.
enum EarlierAddress {
  /// A row of `Words` that is a word of the Quran. The old app kept other rows in the table, a
  /// root's commentary among them, under sura 0 or word 0.
  static func word(chapter: Int, verse: Int, number: Int) -> WordKey? {
    guard (1...114).contains(chapter), verse >= 0, number >= 1 else { return nil }
    return WordKey(chapter: chapter, verse: verse, index: number)
  }

  static func verse(chapter: Int, verse: Int) -> VerseRef? {
    guard (1...114).contains(chapter), verse >= 0 else { return nil }
    return VerseRef(chapter: chapter, verse: verse)
  }

  /// The old app's flag on a word: 1 for a right answer, 2 for a wrong one, 0 for none yet.
  static func mark(_ flag: Int?) -> Mark? {
    switch flag {
    case 1: .known
    case 2: .missed
    default: nil
    }
  }

  /// When a verse was bookmarked. The old app wrote the seconds since 1970 as text; a bookmark
  /// with no time it can read sorts as the oldest.
  static func bookmarked(_ stamp: String?) -> Date {
    guard let stamp, let seconds = Double(stamp), seconds > 0 else { return Date(timeIntervalSince1970: 0) }
    return Date(timeIntervalSince1970: seconds)
  }
}
