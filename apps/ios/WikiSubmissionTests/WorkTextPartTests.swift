import Foundation
import Testing
@testable import WikiSubmission

/// A part of prose says what it was on its page through its meta, as the import keeps it.
struct WorkTextPartTests {
  private func part(_ json: String) throws -> WorkTextPart {
    try JSONDecoder().decode(WorkTextPart.self, from: Data(json.utf8))
  }

  @Test func aHeadingWithItsLevel() throws {
    let p = try part(#"{"id":"a","position":0,"body":"Title","location_kind":"paragraph","meta":{"url":"https://x","shape":"heading","level":2}}"#)
    #expect(p.shape == .heading)
    #expect(p.level == 2)
  }

  @Test func aNumberedItemAndAQuote() throws {
    let item = try part(#"{"id":"b","position":1,"body":"One","location_kind":"paragraph","meta":{"shape":"item","ordered":true}}"#)
    #expect(item.shape == .item)
    #expect(item.ordered)
    let quote = try part(#"{"id":"c","position":2,"body":"Said","location_kind":"paragraph","meta":{"shape":"quote"}}"#)
    #expect(quote.shape == .quote)
  }

  /// The gap an old import left where an inline mark stood closes before punctuation and a dash.
  @Test func readsWithoutTheGapsOfInlineMarks() throws {
    let p = try part(#"{"id":"f","position":5,"body":"the contempt . Letter 10.96 , and contumacia \#u{2014}obstinacy, a pause \#u{2014} then","location_kind":"paragraph","meta":null}"#)
    #expect(p.text == "the contempt. Letter 10.96, and contumacia\u{2014}obstinacy, a pause \u{2014} then")
  }

  /// An issue's page: a "Cont'd" line is marked, and a page's hard-wrapped lines read as one.
  @Test func anIssuePageJoinsItsLinesAndMarksContinuations() throws {
    let contd = try part(#"{"id":"g","position":6,"body":"Cont'd on page 2","location_kind":"page","meta":{"shape":"continued"}}"#)
    #expect(contd.shape == .continued)
    let lines = try part(#"{"id":"h","position":7,"body":"One line\nruns on\n\nA new one","location_kind":"page","meta":null}"#)
    #expect(lines.text == "One line runs on\n\nA new one")
  }

  /// A verse quoted in both scripts comes apart, each in its own direction; an Arabic word in an
  /// English sentence stays in the sentence; a part all in Arabic is one Arabic stretch.
  @Test func aVerseInBothScriptsComesApart() throws {
    let both = try part(#"{"id":"i","position":8,"body":"[73:20] Your Lord knows that you meditate. إِنَّ رَبَّكَ يَعْلَمُ أَنَّكَ تَقُومُ","location_kind":"paragraph","meta":null}"#)
    #expect(both.stretches.map(\.arabic) == [false, true])
    #expect(both.stretches.first?.text == "[73:20] Your Lord knows that you meditate.")
    let word = try part(#"{"id":"j","position":9,"body":"The word وَاضْرِبُوهُنَّ in 4:34 has many senses.","location_kind":"paragraph","meta":null}"#)
    #expect(!word.hasArabic)
    #expect(word.stretches.count == 1)
    let arabic = try part(#"{"id":"k","position":10,"body":"وَعِنْدَهُمْ قَاصِرَاتُ الطَّرْفِ أَتْرَابٌ","location_kind":"paragraph","meta":null}"#)
    #expect(arabic.stretches.map(\.arabic) == [true])
  }

  @Test func aParagraphSaysNothing() throws {
    let p = try part(#"{"id":"d","position":3,"body":"Words","location_kind":"paragraph","meta":{"url":"https://x"}}"#)
    #expect(p.shape == .paragraph)
    let none = try part(#"{"id":"e","position":4,"body":"Words","location_kind":"paragraph","meta":null}"#)
    #expect(none.shape == .paragraph)
  }
}
