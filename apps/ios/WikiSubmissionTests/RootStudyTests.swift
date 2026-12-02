import Foundation
import Testing
@testable import WikiSubmission

/// A root's senses and glosses as the site's root study reads them (`senses` and `cleanGloss` in
/// `packages/quran`).
struct RootStudyTests {
  @Test func sensesAreEachOnceInTheirOrder() {
    #expect(RootStudy.senses("to love;  have mercy ; To Love;;kinship") == ["to love", "have mercy", "kinship"])
    #expect(RootStudy.senses(nil).isEmpty)
    #expect(RootStudy.senses(" ; ").isEmpty)
  }

  /// The sentence's punctuation goes; the brackets that mark implied words stay.
  @Test func aGlossLosesItsSentencesPunctuation() {
    #expect(RootStudy.cleanGloss("(of) God,") == "(of) God")
    #expect(RootStudy.cleanGloss("the Most Merciful. ") == "the Most Merciful")
    #expect(RootStudy.cleanGloss("(is) the Lord") == "(is) the Lord")
  }

  /// A verse arrives whole, its every word with the root's marked by place, and the root's glosses
  /// marked in the English without their bracketed helpers; a database a migration behind sends
  /// no words, and the verse is drawn without them.
  @Test func aVerseArrivesWhole() throws {
    let json = """
      [{"chapter_number": 1, "verse_number": 3, "word_indexes": [1, 2], "arabic": ["ٱلرَّحْمَٰنِ", "ٱلرَّحِيمِ"],
        "glosses": ["The Most Gracious,", "(the) Most Merciful"], "body": "Most Gracious, Most Merciful.", "total": 2,
        "verse_arabic": ["ٱلرَّحْمَٰنِ", "ٱلرَّحِيمِ"], "verse_transliterated": ["al-raḥmāni", "al-raḥīmi"],
        "verse_glosses": ["The Most Gracious,", "the Most Merciful."], "verse_roots": ["ر ح م", "ر ح م"],
        "verse_gists": ["to love; have mercy", ""]},
       {"chapter_number": 2, "verse_number": 1, "word_indexes": [1], "arabic": ["x"], "glosses": ["He"],
        "body": "", "total": 2}]
      """
    let verses = try JSONDecoder().decode([RootVerse].self, from: Data(json.utf8))
    let first = try #require(verses.first)
    #expect(first.key.description == "1:3")
    #expect(first.words.map(\.index) == [1, 2])
    #expect(first.words.first?.gloss == "The Most Gracious")
    #expect(first.words.last?.gist == nil)
    #expect(first.marks == ["The Most Gracious", "Most Merciful"])
    #expect(verses.last?.words.isEmpty == true)
    #expect(verses.last?.marks.isEmpty == true)
  }

  /// A gloss found in the English: without its helpers and punctuation, and without the joining
  /// word before it; a word too short to find is left out.
  @Test func aGlossAsWordsToFind() {
    #expect(glossTerms("(of) God,") == ["God"])
    #expect(glossTerms("And they said") == ["And they said", "they said"])
    #expect(glossTerms("He") == [])
    #expect(glossTerms(nil) == [])
  }
}
