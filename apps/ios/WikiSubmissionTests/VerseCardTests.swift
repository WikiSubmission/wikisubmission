import Testing
@testable import WikiSubmission

/// A verse an answer cites on a line of its own shows as its card: the cases of the site's
/// `ai-markup.test.ts`.
struct VerseCardTests {
  private func cards(_ text: String) -> [String]? { AiText.verseCards(text)?.keys.map(\.description) }

  @Test func aCitationAloneIsItsVerses() {
    #expect(cards("(20:71)") == ["20:71"])
    #expect(cards("(20:71).") == ["20:71"])
    #expect(cards("(20:71-73)") == ["20:71", "20:72", "20:73"])
    #expect(cards("(2:255, 3:18; 2:255)") == ["2:255", "3:18"])
  }

  @Test(arguments: [#"(20:71) "without my permission""#, "(20:71) \u{201C}without my permission\u{201D}.", "(20:71). \u{AB}without my permission\u{BB}"])
  func theWordsQuotedAfterItAreMarked(_ text: String) {
    #expect(cards(text) == ["20:71"])
    #expect(AiText.verseCards(text)?.phrase == "without my permission")
  }

  @Test(arguments: [#"(20:71) "Never", they said."#, "(20:71) without", #"(20:71) "without"#, #"(115:1) "a""#, "He said so (20:71).", "20:71", "(20:136)", "(115:1)", "(20:73-71)", "(2:1-6)", "(2:1-3, 3:1-3)"])
  func anythingElseStaysText(_ text: String) {
    #expect(cards(text) == nil)
  }

  @Test(arguments: ["(", "(20:", "(20:71", "(20:71)", "(20:71-", #"(20:71) "I will"#, #"(20:71) "I will""#])
  func aCardBeingWrittenWaits(_ part: String) {
    #expect(AiText.withoutOpenCard("Pharaoh threatens them.\n\n\(part)") == "Pharaoh threatens them.")
  }

  @Test(arguments: ["Before.\n\n(20:71)\n\nThey", "Before (20:71)", "Before.\n\n(as", "Before.\n\n(20:71) says"])
  func whatIsWholeStands(_ text: String) {
    #expect(AiText.withoutOpenCard(text) == text)
  }
}
