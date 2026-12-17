import Testing
import UIKit
@testable import WikiSubmission

/// How Explore's front sets its subjects in rows, and what a shuffle of Topics draws.
struct FrontSubjectsTests {
  private static func topics(_ count: Int) -> [LibraryAPI.Topic] {
    (0..<count).map { LibraryAPI.Topic(slug: "t\($0)", title: "T\($0)", positions: 1, works: 0) }
  }

  @Test func aFullShelfStandsInThreeRowsInOrder() {
    let columns = SubjectWall.columns(FrontSubjects.count)
    #expect(columns.count == 16)
    #expect(columns.map { $0[0] } == Array(0..<16))
    #expect(columns.map { $0[1] } == Array(16..<32))
    #expect(columns.map { $0[2] } == Array(32..<48))
  }

  @Test func everySubjectHasOnePlace() {
    for count in 0...FrontSubjects.count {
      #expect(SubjectWall.columns(count).flatMap { $0 }.sorted() == Array(0..<count))
    }
  }

  @Test func tooFewForARowStandInFewer() {
    #expect(SubjectWall.columns(11).allSatisfy { $0.count == 1 })
    #expect(SubjectWall.columns(12).allSatisfy { $0.count == 2 })
    #expect(SubjectWall.columns(18).allSatisfy { $0.count == 3 })
  }

  @Test func onlyAWordWiderThanTheTileBreaks() {
    let font = UIFont.systemFont(ofSize: 22, weight: .semibold)
    let title = "The Mathematical Miracle".hyphenated(within: 113, font: font)
    let words = title.components(separatedBy: " ")
    #expect(words[0] == "The" && words[2] == "Miracle")
    #expect(words[1] != "Mathematical")
    #expect(words[1].components(separatedBy: "\u{00AD}").joined() == "Mathematical")
    #expect("God's Oneness".hyphenated(within: 113, font: font) == "God's Oneness")
  }

  @Test func aShuffleDrawsFourDozenFromTheWhole() {
    let order = Self.topics(100)
    #expect(FrontSubjects.drawn(from: order, after: nil) == Array(order.prefix(48)))
  }

  @Test func aShuffleNeverOpensOnTheSameSubject() {
    let order = Self.topics(100)
    let drawn = FrontSubjects.drawn(from: order, after: order[0])
    #expect(drawn.count == 48)
    #expect(drawn.first == order[99])
    #expect(!drawn.contains(order[0]))
  }
}
