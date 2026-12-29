import Foundation
import Testing
@testable import WikiSubmission

/// Search folds text as the database does: the cases the site, Android and `check-search` share.
struct SearchFoldTests {
  struct Case: Decodable {
    let text: String
    let folded: String
    let why: String
  }
  struct Cases: Decodable { let cases: [Case] }

  @Test func everySharedCaseFoldsAsTheDatabaseDoes() throws {
    let url = URL(fileURLWithPath: #filePath)
      .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
      .appending(path: "packages/reader/src/search-fold.json")
    let cases = try JSONDecoder().decode(Cases.self, from: Data(contentsOf: url)).cases
    for c in cases {
      #expect(LocalSearch.fold(c.text) == c.folded, "\(c.why)")
      #expect(SearchQuery.fold(c.text) == c.folded, "\(c.why)")
      // A typed query's words are folded, never lowercased first.
      #expect(SearchQuery.words(c.text).joined(separator: " ") == c.folded, "\(c.why)")
    }
  }
}
