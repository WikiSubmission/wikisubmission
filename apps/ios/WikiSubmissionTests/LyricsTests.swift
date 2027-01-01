import Testing
@testable import WikiSubmission

/// A track's lyrics in the parts their bracketed lines name, as Now Playing sets them.
struct LyricsTests {
  @Test func aLineInBracketsNamesThePartBeneathIt() {
    #expect(Track.lyricsParts("[Verse 1]\nOne\r\nTwo\n\n [ Chorus ] \r\nThree\n\nFour\n") == [
      .init(name: "Verse 1", words: "One\nTwo"),
      .init(name: "Chorus", words: "Three\n\nFour"),
    ])
  }

  @Test func wordsBeforeTheFirstNameStandWithoutOne() {
    #expect(Track.lyricsParts("One\n[Instrumental]\n\n[Outro]\nTwo") == [
      .init(name: nil, words: "One"),
      .init(name: "Instrumental", words: ""),
      .init(name: "Outro", words: "Two"),
    ])
  }

  @Test func otherBracketsAreLeftAsWritten() {
    let words = "One [softly] two\n[]\n(Three)\n[a] and [b]"
    #expect(Track.lyricsParts(words) == [.init(name: nil, words: words)])
    #expect(Track.lyricsParts(" \n").isEmpty)
  }
}
