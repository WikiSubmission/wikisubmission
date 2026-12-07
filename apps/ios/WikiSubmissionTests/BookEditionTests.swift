import Testing
@testable import WikiSubmission

/// An edition's key is a wire value: `quran_editions` keeps the file under it and the site's
/// address for the book spells it, so the app must spell it the same way.
@MainActor
struct BookEditionTests {
  @Test func aKeyIsTheLanguageThenTheArabicWhenItStandsWithIt() {
    #expect(BookEdition(language: .english, arabic: false).key == "english")
    #expect(BookEdition(language: .urdu, arabic: true).key == "urdu+arabic")
  }

  @Test func theBooksAddressIsAFileNeverAScreen() {
    #expect(Route(path: "/quran/book/\(BookEdition(language: .english, arabic: true).key).pdf") == nil)
  }
}
