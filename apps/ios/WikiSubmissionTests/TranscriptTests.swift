import Testing
@testable import WikiSubmission

/// Which line of a transcript is being said, as Now Playing lights it.
struct TranscriptTests {
  private let cues = [0.0, 13, 20, 31].enumerated().map { TranscriptCue(position: $0.offset, body: "line \($0.offset)", start: $0.element) }

  @Test func theLastLineToHaveStarted() {
    #expect(TranscriptCue.current(in: cues, at: 0) == 0)
    #expect(TranscriptCue.current(in: cues, at: 12.9) == 0)
    #expect(TranscriptCue.current(in: cues, at: 13) == 1)
    #expect(TranscriptCue.current(in: cues, at: 25) == 2)
    #expect(TranscriptCue.current(in: cues, at: 400) == 3)
  }

  /// Before the first line starts, or with no transcript, no line is lit.
  @Test func noneBeforeTheFirstOrWithoutAny() {
    let late = [TranscriptCue(position: 0, body: "late", start: 5)]
    #expect(TranscriptCue.current(in: late, at: 2) == nil)
    #expect(TranscriptCue.current(in: [], at: 2) == nil)
  }
}
