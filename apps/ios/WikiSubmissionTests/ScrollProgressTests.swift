import Foundation
import Testing
@testable import WikiSubmission

/// Where the progress bar stands from a scroll's geometry, and the verse it jumps to.
@MainActor struct ScrollProgressTests {
  /// The top under the bar's inset reads 0, the foot 1, halfway a half.
  @Test func theTopTheFootAndHalfway() {
    let top = ScrollReading(offset: -100, content: 2000, container: 800, top: 100, bottom: 0)
    #expect(top.fraction == 0 && top.shown)
    let foot = ScrollReading(offset: 1200, content: 2000, container: 800, top: 100, bottom: 0)
    #expect(foot.fraction == 1)
    let half = ScrollReading(offset: 550, content: 2000, container: 800, top: 100, bottom: 0)
    #expect(half.fraction == 0.5)
  }

  /// A page that fits, or nearly, has nowhere to go; a bounce past either end stays within.
  @Test func aShortPageAndABounce() {
    #expect(!ScrollReading(offset: 0, content: 850, container: 800, top: 0, bottom: 0).shown)
    #expect(ScrollReading(offset: -60, content: 2000, container: 800, top: 0, bottom: 0).fraction == 0)
    #expect(ScrollReading(offset: 1300, content: 2000, container: 800, top: 0, bottom: 0).fraction == 1)
  }

  @Test func theVerseAFractionDown() {
    let verses = (0...7).map { Verse(chapterNumber: 1, verseNumber: $0, arabic: "", transliterated: "", texts: [:]) }
    let text = SuraText(verses: verses, subtitles: [:], footnotes: [:])
    #expect(ReaderView.verse(at: 0, in: text) == 1)
    #expect(ReaderView.verse(at: 1, in: text) == 7)
    #expect(ReaderView.verse(at: 0.5, in: text) == 4)
    #expect(ReaderView.verse(at: 2, in: text) == 7)
  }

  /// A long first verse takes its share of the bar: a third of the way down is still in it.
  @Test func aLongVerseTakesItsShare() {
    let long = String(repeating: "word ", count: 200)
    let verses = (1...4).map { number in
      Verse(chapterNumber: 2, verseNumber: number, arabic: "", transliterated: "", texts: number == 1 ? [.english: long] : [:])
    }
    let text = SuraText(verses: verses, subtitles: [:], footnotes: [:])
    #expect(ReaderView.verse(at: 0.33, in: text) == 1)
    #expect(ReaderView.verse(at: 0.9, in: text) == 3)
  }
}
