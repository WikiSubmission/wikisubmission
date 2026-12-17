import Testing
@testable import WikiSubmission

/// What SubmissionAI is asked where no topic goes by the words typed, as the site asks it.
struct AskTopicTests {
  @Test func wordsBecomeAQuestionAboutThem() {
    #expect(SearchQuery.askTopic("  solar   eclipse ") == "What does the Quran teach about solar eclipse?")
  }

  @Test func aQuestionIsAskedAsItStands() {
    #expect(SearchQuery.askTopic("why do we fast") == "why do we fast")
    #expect(SearchQuery.askTopic("patience?") == "patience?")
  }
}
