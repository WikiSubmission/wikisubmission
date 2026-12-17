import Foundation
import Testing
@testable import WikiSubmission

/// A phrase is found in its verse by its words: the cases the site and Android share.
struct VersePhraseTests {
  struct Case: Decodable {
    let text: String
    let phrase: String
    let found: String?
    let why: String
  }
  struct Cases: Decodable { let cases: [Case] }

  @Test func everySharedCaseIsFoundByItsWords() throws {
    let url = URL(fileURLWithPath: #filePath)
      .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
      .appending(path: "packages/reader/src/phrase.json")
    for c in try JSONDecoder().decode(Cases.self, from: Data(contentsOf: url)).cases {
      let found = VersePhrase.range(of: c.phrase, in: c.text).map { (c.text as NSString).substring(with: $0) }
      #expect(found == c.found, "\(c.why)")
    }
  }
}
