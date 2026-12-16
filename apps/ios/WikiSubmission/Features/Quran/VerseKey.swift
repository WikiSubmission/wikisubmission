import Foundation

/// A verse's address, "chapter:verse", as `packages/quran/src/keys.ts` writes it. Verse 0 is a
/// sura's unnumbered opening.
struct VerseKey: Hashable, Codable, CustomStringConvertible, Identifiable {
  var id: String { description }
  let chapter: Int
  let verse: Int

  init(chapter: Int, verse: Int) {
    self.chapter = chapter
    self.verse = verse
  }

  init?(_ text: String) {
    let parts = text.split(separator: ":", omittingEmptySubsequences: false)
    guard parts.count == 2, let c = Int(parts[0]), let v = Int(parts[1]),
      (1...114).contains(c), v >= 0
    else { return nil }
    self.init(chapter: c, verse: v)
  }

  var description: String { "\(chapter):\(verse)" }

  /// How many verses each sura has, by its number less one (`VERSE_COUNTS`), so a key is checked
  /// on the phone with nothing loaded.
  static let counts: [Int] = [
    7, 286, 200, 176, 120, 165, 206, 75, 127, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112,
    78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37,
    35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52,
    44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8,
    8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
  ]

  /// The unnumbered opening belongs to playback, never to a numbered verse link.
  static func numbered(_ verse: Int?, in chapter: Int) -> Int? {
    guard let verse, verse > 0, verse <= count(in: chapter) else { return nil }
    return verse
  }

  /// The verses sura `chapter` has, or 0 for no such sura.
  static func count(in chapter: Int) -> Int {
    (1...counts.count).contains(chapter) ? counts[chapter - 1] : 0
  }
}

/// What a footnote refers to, cut from its text as the site cuts it (`noteReferences` in
/// `packages/quran/src/notes.ts`, whose tests this follows): the appendices, the introduction, and
/// other verses, however Dr. Khalifa's notes name them ("see Appendices 1, 2, & 26", "App. 1",
/// "Appendix One", "see the INTRODUCTION", "(see 22:78 and Appendix 9)", "6:121, 148, 150; 7:32",
/// "Footnote 5:38", "Verse 146", "verses 27, 28, 29, and 30"), each a run of the text as written.
/// A Bible citation ("Malachi 3:1", "Isaiah 65:17 & 66:22") is left as text, and so is a verse
/// the sura does not have. Read with ICU's expressions, which look behind, as Swift's do not.
enum NoteReference: Equatable {
  case text(String)
  /// A verse, or the first of a range, with the text as the note wrote it ("3:54-55").
  case verse(chapter: Int, verse: Int, text: String)
  case appendix(Int, text: String)
  case introduction(text: String)

  var text: String {
    switch self {
    case .text(let t), .verse(_, _, let t), .appendix(_, let t), .introduction(let t): t
    }
  }

  /// The appendices the book has (`APPENDIX_COUNT`).
  static let appendixCount = 38

  private static let bible = try! NSRegularExpression(pattern: #"\b(?:Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Samuel|Kings|Chronicles|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs|Ecclesiastes|Songs?|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|Corinthians|Galatians|Ephesians|Philippians|Colossians|Thessalonians|Timothy|Titus|Philemon|Hebrews|James|Peter|Jude|Revelation)\s*$"#)
  /// A number, or a range of two ("12- 14" as the notes sometimes space it).
  private static let number = #"[0-9]{1,3}(?:\s*-\s*[0-9]{1,3})?"#
  /// What joins the items of a list: a comma, an ampersand, "and", or a semicolon, with spaces.
  private static let join = #"\s*(?:,\s*(?:and|&)?|&|;|\band)\s*"#
  private static let scan = try! NSRegularExpression(pattern: [
    #"(?<intro>\bINTRODUCTION\b|\bIntroduction\b)"#,
    #"(?<appendix>\bApp(?:endix|endices|\.)\s+(?:[0-9]{1,2}|One)(?:"# + join + #"[0-9]{1,2})*)"#,
    #"(?<keys>(?<![0-9:])[0-9]{1,3}\s*:\s*"# + number + "(?:" + join + #"(?:[0-9]{1,3}\s*:\s*)?"# + number + #")*(?![0-9]|:[0-9]))"#,
    #"(?<bare>\b[Vv]erses?\s+[0-9]{1,3}(?:"# + join + #"[0-9]{1,3})*(?!\s*:\s*[0-9]))"#,
  ].joined(separator: "|"))
  private static let item = try! NSRegularExpression(pattern: #"(?:[0-9]{1,3}\s*:\s*)?[0-9]{1,3}(?:\s*-\s*[0-9]{1,3})?|One"#)
  private static let appendixHead = try! NSRegularExpression(pattern: #"^App(?:endix|endices|\.)\s+"#)
  private static let verseHead = try! NSRegularExpression(pattern: #"^[Vv]erses?\s+"#)

  /// Whether the sura has the verse: 9:128 and 1:8 are well formed and are not verses.
  private static func has(_ chapter: Int, _ verse: Int) -> Bool { VerseKey.numbered(verse, in: chapter) != nil }

  private static func int(_ text: String) -> Int { Int(text.trimmingCharacters(in: .whitespaces)) ?? 0 }

  /// The note's text cut into plain runs and the references in them, in order; `chapter` is the
  /// sura a verse named by its number alone is in.
  static func cut(_ text: String, chapter: Int) -> [NoteReference] {
    let ns = text as NSString
    var out: [NoteReference] = []
    var from = 0
    func plain(_ to: Int) {
      if to > from { out.append(.text(ns.substring(with: NSRange(location: from, length: to - from)))) }
      from = max(from, to)
    }
    func link(_ reference: NoteReference, at: Int) {
      plain(at)
      out.append(reference)
      from = at + (reference.text as NSString).length
    }
    /// The items of a list within `range`, each with where it sits in the text.
    func items(_ range: NSRange) -> [(text: String, at: Int)] {
      item.matches(in: text, range: range).map { (ns.substring(with: $0.range), $0.range.location) }
    }
    /// What follows a list's head ("Appendices ", "verses "), as a range of the text.
    func after(_ head: NSRegularExpression, in range: NSRange) -> NSRange {
      let skip = head.firstMatch(in: text, range: range)?.range.length ?? 0
      return NSRange(location: range.location + skip, length: range.length - skip)
    }
    for m in scan.matches(in: text, range: NSRange(location: 0, length: ns.length)) {
      if m.range(withName: "intro").location != NSNotFound {
        link(.introduction(text: ns.substring(with: m.range)), at: m.range.location)
      } else if m.range(withName: "appendix").location != NSNotFound {
        for item in items(after(appendixHead, in: m.range)) {
          let n = item.text == "One" ? 1 : int(item.text)
          if (1...appendixCount).contains(n) { link(.appendix(n, text: item.text), at: item.at) }
        }
      } else if m.range(withName: "keys").location != NSNotFound {
        // A book of the Bible before the first key makes the whole list its citation.
        let start = max(0, m.range.location - 24)
        let before = ns.substring(with: NSRange(location: start, length: m.range.location - start))
        if bible.firstMatch(in: before, range: NSRange(location: 0, length: (before as NSString).length)) != nil { continue }
        var current = 0
        for item in items(m.range) {
          let parts = item.text.components(separatedBy: ":")
          if parts.count > 1 { current = int(parts[0]) }
          let span = (parts.count > 1 ? parts[1] : parts[0]).components(separatedBy: "-").map(int)
          let first = span[0]
          guard has(current, first) else { continue }
          if span.count > 1, span[1] < first || !has(current, span[1]) { continue }
          link(.verse(chapter: current, verse: first, text: item.text), at: item.at)
        }
      } else if m.range(withName: "bare").location != NSNotFound {
        for item in items(after(verseHead, in: m.range)) {
          let n = int(item.text)
          if has(chapter, n) { link(.verse(chapter: chapter, verse: n, text: item.text), at: item.at) }
        }
      }
    }
    plain(ns.length)
    return out
  }
}
