import Foundation

/// One result chosen while choosing among Search's results, as the site's `ChosenItem`: a verse,
/// a subtitle or a footnote, each where it stands in the book; or any other passage found (the
/// introduction, an appendix, a recording, a book, a newsletter, an article), by its title.
/// What Copy, Share, Text and Ask take of them is `text` and `question`.
struct ChosenResult: Identifiable, Equatable {
  /// What it is in the book, which also orders the parts of one verse as the book prints them.
  enum Part: Int, Comparable {
    case subtitle, verse, footnote
    static func < (a: Part, b: Part) -> Bool { a.rawValue < b.rawValue }
  }

  /// One verse found twice (as a ranked result and in the word search) is one choice.
  let id: String
  /// Where it stands in the book; nil for a passage outside it.
  let key: VerseKey?
  let part: Part?
  /// What a question names it: a passage's title, or the part's own words for a verse's.
  let name: String
  /// Its words as Copy takes them.
  let text: String

  static func verse(_ key: VerseKey, _ words: String) -> ChosenResult {
    ChosenResult(id: "verse \(key)", key: key, part: .verse, name: String(localized: "verse \(key.description)"), text: VerseCopy.text([(key, words)]))
  }

  static func subtitle(_ key: VerseKey, _ words: String) -> ChosenResult {
    ChosenResult(id: "subtitle \(key) \(words)", key: key, part: .subtitle, name: String(localized: "the subtitle at \(key.description)"), text: Marks.plain(words))
  }

  static func footnote(_ key: VerseKey, _ words: String) -> ChosenResult {
    ChosenResult(id: "footnote \(key) \(words)", key: key, part: .footnote, name: String(localized: "the footnote to \(key.description)"), text: footnotePlain(key, Marks.plain(words)))
  }

  /// A passage outside the book's verses: its title, then its words.
  static func passage(id: String, title: String, words: String) -> ChosenResult {
    ChosenResult(id: "passage \(id)", key: nil, part: nil, name: title, text: "\(title)\n\n\(Marks.plain(words))")
  }

  var isVerse: Bool { part == .verse }

  /// The chosen as one text: the book's own first, in its order whatever the order they were
  /// chosen in, a verse's subtitle before it and its footnote after; then every other passage in
  /// the order it was chosen; a blank line between each.
  static func text(_ chosen: [ChosenResult]) -> String {
    ordered(chosen).map(\.text).joined(separator: "\n\n")
  }

  /// What SubmissionAI is asked: the verses alone as the reader asks about them, else every one
  /// named in that order ("Explain verse 2:255, the footnote to 2:255 and Appendix 1, ...").
  static func question(_ chosen: [ChosenResult]) -> String {
    let verses = chosen.filter(\.isVerse).compactMap(\.key)
    if verses.count == chosen.count { return VerseCopy.question(verses) }
    var names: [String] = []
    if !verses.isEmpty {
      let label = VerseCopy.label(verses)
      names.append(verses.count == 1 ? String(localized: "verse \(label)") : String(localized: "verses \(label)"))
    }
    names += ordered(chosen.filter { !$0.isVerse }).map(\.name)
    return String(localized: "Explain \(names.formatted(.list(type: .and))).")
  }

  private static func ordered(_ chosen: [ChosenResult]) -> [ChosenResult] {
    let book = chosen.filter { $0.key != nil }.sorted { a, b in
      guard let ak = a.key, let bk = b.key, let ap = a.part, let bp = b.part else { return false }
      return ak == bk ? ap < bp : ak < bk
    }
    return book + chosen.filter { $0.key == nil }
  }
}
