import Foundation
import StudyKit
import Testing

@testable import StudyContent

/// The site as a test answers for it: a manifest, and a pack at the address the manifest names.
private final class Site: @unchecked Sendable {
  static let origin = URL(string: "https://example.org")!
  static let tables = [
    "quran_chapters", "quran_verses", "quran_words", "quran_footnotes", "quran_subtitles",
    "quran_verse_notes", "quran_documents", "quran_document_blocks", "quran_reciters",
  ]
  static let columns = ["chapter_number", "verse_number", "word_index", "arabic", "transliterated", "english", "root_word"]

  var version = "1"
  /// Each a row of `quran_words` as a line of JSON, in `columns`' order.
  var words: [String] = []
  var manifest: String?
  var pack: String?
  var status = 200
  private(set) var downloads = 0

  /// The rows of any other table sent, each a line of JSON, with the columns they are in.
  var others: [String: (columns: [String], rows: [String])] = [:]

  /// A whole `quran` pack as it is sent: the words, what `others` names, and the rest empty.
  func lines(version: String, words: [String]) -> String {
    var out = [#"{"format":2,"id":"quran","version":"\#(version)"}"#]
    var counts: [String] = []
    for table in Self.tables {
      let sent = table == "quran_words" ? (columns: Self.columns, rows: words) : others[table] ?? (columns: [], rows: [])
      let columns = sent.rows.isEmpty && table != "quran_words" ? "" : sent.columns.map { "\"\($0)\"" }.joined(separator: ",")
      out.append(#"{"table":"\#(table)","columns":[\#(columns)]}"#)
      out += sent.rows
      counts.append(#""\#(table)":\#(sent.rows.count)"#)
    }
    out.append(#"{"end":true,"tables":{\#(counts.joined(separator: ","))}}"#)
    return out.joined(separator: "\n") + "\n"
  }

  var transport: QuranStore.Transport {
    QuranStore.Transport(
      data: { request in
        let text = self.manifest ?? #"{"format":2,"packs":[{"id":"quran","version":"\#(self.version)","path":"/api/packs/quran?v=\#(self.version)"}]}"#
        let response = HTTPURLResponse(url: request.url!, statusCode: self.status, httpVersion: nil, headerFields: nil)!
        return (Data(text.utf8), response)
      },
      download: { url in
        self.downloads += 1
        let file = FileManager.default.temporaryDirectory.appending(path: "pack-\(UUID().uuidString)")
        try Data((self.pack ?? self.lines(version: self.version, words: self.words)).utf8).write(to: file)
        return (file, HTTPURLResponse(url: url, statusCode: self.status, httpVersion: nil, headerFields: nil)!)
      }
    )
  }
}

/// A database file of a test's own, removed with its folder when the test ends.
private func withStore(_ site: Site, _ body: (QuranStore) async throws -> Void) async throws {
  let folder = FileManager.default.temporaryDirectory.appending(path: "QuranStoreTests-\(UUID().uuidString)")
  defer { try? FileManager.default.removeItem(at: folder) }
  try await body(QuranStore(site: Site.origin, file: folder.appending(path: "content.sqlite"), transport: site.transport))
}

struct QuranStoreTests {
  private let opening = [
    #"[1,1,1,"بِسْمِ","bis'mi","In (the) name","س م و"]"#,
    #"[1,1,2,"ٱللَّهِ","l-lahi","(of) God,","ا ل ه"]"#,
    #"[1,1,3,"ٱلرَّحْمَـٰنِ","l-raḥmāni","Most Gracious,","ر ح م"]"#,
    #"[1,1,4,"ٱلرَّحِيمِ","l-raḥīmi","Most Merciful.","ر ح م "]"#,
    #"[1,2,1,"ٱلْحَمْدُ","al-ḥamdu","Praise","ح م د"]"#,
    #"[2,0,1,"بِسْمِ","bis'mi","In (the) name","س م و"]"#,
    #"[2,1,1,"الٓمٓ","alif-lam-meem","A. L. M.","-"]"#,
    #"[2,2,10,"لِّلْمُتَّقِينَ","lil'muttaqīna","for the righteous.","و ق ي"]"#,
    #"[2,2,2,"ٱلْكِتَـٰبُ","l-kitābu","(is) the scripture,",null]"#,
  ]

  @Test func aPackIsTakenOnceAndItsWordsReadInOrder() async throws {
    let site = Site()
    site.words = opening
    try await withStore(site) { store in
      #expect(await store.version() == nil)
      #expect(try await store.sync() == .taken(version: "1"))
      #expect(await store.version() == "1")

      let first = try await store.words(in: 1)
      #expect(first.map(\.key.description) == ["1:1:1", "1:1:2", "1:1:3", "1:1:4", "1:2:1"])
      #expect(first[0] == StudyWord(key: WordKey("1:1:1")!, arabic: "بِسْمِ", transliteration: "bis'mi", gloss: "In (the) name", root: "س م و"))

      // A sura's opening is its verse 0, a word index sorts as a number, and a dash or nothing is no root.
      let second = try await store.words(in: 2)
      #expect(second.map(\.key.description) == ["2:0:1", "2:1:1", "2:2:2", "2:2:10"])
      #expect(second.map(\.root) == ["س م و", nil, nil, "و ق ي"])

      // The same version is not fetched again.
      #expect(try await store.sync() == .current)
      #expect(site.downloads == 1)
    }
  }

  @Test func aPassageAndARootAreReadFromThePhone() async throws {
    let site = Site()
    site.words = opening
    try await withStore(site) { store in
      try await store.sync()
      let passage = try await store.words(in: Passage(chapter: 2, verses: 1...2))
      #expect(passage.map(\.key.description) == ["2:1:1", "2:2:2", "2:2:10"])
      let name = try await store.words(root: "س م و")
      #expect(name.map(\.key.description) == ["1:1:1", "2:0:1"])
      let mercy = try await store.words(root: " ر ح م")
      #expect(mercy.map(\.key.description) == ["1:1:3", "1:1:4"])
      #expect(try await store.words(root: "ك ت ب").isEmpty)
      #expect(try await store.words(in: 114).isEmpty)
    }
  }

  @Test func rootsAreCountedWithTheMeaningMostOfTheirWordsCarry() async throws {
    let site = Site()
    site.words = opening
    try await withStore(site) { store in
      try await store.sync()
      // The most used first, a root written with a space after it counted with itself, and a
      // dash or nothing no root.
      let roots = try await store.roots()
      #expect(roots.map(\.letters) == ["ر ح م", "س م و", "ا ل ه", "ح م د", "و ق ي"])
      #expect(roots.map(\.uses) == [2, 2, 1, 1, 1])
      #expect(roots.prefix(2).map(\.gloss) == ["Most Gracious", "In (the) name"])
    }
  }

  @Test func wordsAreReadByTheirAddresses() async throws {
    let site = Site()
    site.words = opening
    try await withStore(site) { store in
      try await store.sync()
      // In the Quran's order whatever order they were asked in, each once, and an address with no
      // word left out.
      let asked = ["2:2:10", "1:1:3", "9:9:9", "1:1:3", "2:0:1"].compactMap(WordKey.init)
      #expect(try await store.words(at: asked).map(\.key.description) == ["1:1:3", "2:0:1", "2:2:10"])
      #expect(try await store.words(at: [WordKey]()).isEmpty)
      // More than one statement's worth still comes back whole and in order.
      let many = (1...(QuranStore.asked + 5)).map { WordKey(chapter: 3, verse: 1, index: $0) } + asked
      #expect(try await store.words(at: many).map(\.key.description) == ["1:1:3", "2:0:1", "2:2:10"])
    }
  }

  @Test func surasAndVersesAreReadFromThePhone() async throws {
    let site = Site()
    site.others["quran_chapters"] = (
      ["chapter_number", "verse_count", "title_arabic", "title_transliterated", "title_english"],
      [#"[2,286,"البقرة","Al-Baqarah","The Heifer"]"#, #"[1,7,"الفاتحة","Al-Fãtehah","The Key"]"#]
    )
    site.others["quran_verses"] = (
      ["chapter_number", "verse_number", "arabic", "transliterated", "english"],
      [
        #"[2,2,"ذَٰلِكَ ٱلْكِتَـٰبُ","dhālika l-kitābu","This scripture is infallible.±"]"#,
        #"[2,0,"بِسْمِ ٱللَّهِ","bis'mi l-lahi","In the name of GOD"]"#,
        #"[2,1,"الٓمٓ","alif-lam-meem","A.L.M.±"]"#,
        #"[2,3,"ٱلَّذِينَ","alladhīna","who believe in the unseen"]"#,
        #"[1,1,"بِسْمِ ٱللَّهِ","bis'mi l-lahi","In the name of GOD.±"]"#,
      ]
    )
    site.others["quran_subtitles"] = (["chapter_number", "verse_number", "english"], [#"[2,3,"Three Categories of People"]"#])
    site.others["quran_footnotes"] = (["chapter_number", "verse_number", "english"], [#"[2,1,"±2:1 These initials remained a secret."]"#])
    try await withStore(site) { store in
      try await store.sync()

      let chapters = try await store.chapters()
      #expect(chapters == [
        StudyChapter(number: 1, verses: 7, arabic: "الفاتحة", transliteration: "Al-Fãtehah", english: "The Key"),
        StudyChapter(number: 2, verses: 286, arabic: "البقرة", transliteration: "Al-Baqarah", english: "The Heifer"),
      ])

      // Verses by address, as bookmarks are read: in order, each once, one not held left out.
      let marked = try await store.verses(at: ["2:3", "1:1", "9:9", "2:3"].compactMap(VerseRef.init))
      #expect(marked.map(\.ref.description) == ["1:1", "2:3"])
      #expect(marked.last?.english == "who believe in the unseen")

      let verses = try await store.verses(in: Passage(chapter: 2, verses: 1...3))
      #expect(verses.map(\.ref.description) == ["2:1", "2:2", "2:3"])
      #expect(verses[0] == StudyVerse(
        ref: VerseRef("2:1")!, arabic: "الٓمٓ", transliteration: "alif-lam-meem", english: "A.L.M.±",
        footnote: "±2:1 These initials remained a secret."))
      #expect(verses[1].subtitle == nil && verses[1].footnote == nil)
      #expect(verses[2].subtitle == "Three Categories of People")

      // A passage from 0 takes the sura's opening too.
      let opened = try await store.verses(in: Passage(chapter: 2, verses: 0...1))
      #expect(opened.map(\.ref.description) == ["2:0", "2:1"])
    }
  }

  @Test func versesReadWhereNoSubtitleOrFootnoteWasSent() async throws {
    let site = Site()
    site.others["quran_verses"] = (
      ["chapter_number", "verse_number", "arabic", "transliterated", "english"],
      [#"[1,1,"بِسْمِ ٱللَّهِ","bis'mi l-lahi","In the name of GOD"]"#]
    )
    try await withStore(site) { store in
      try await store.sync()
      let verses = try await store.verses(in: Passage(chapter: 1, verses: 1...7))
      #expect(verses == [StudyVerse(ref: VerseRef("1:1")!, arabic: "بِسْمِ ٱللَّهِ", transliteration: "bis'mi l-lahi", english: "In the name of GOD")])
    }
  }

  @Test func aNewerVersionReplacesTheCopyWhole() async throws {
    let site = Site()
    site.words = opening
    try await withStore(site) { store in
      try await store.sync()
      site.version = "2"
      site.words = [#"[1,1,1,"بِسْمِ","bis'mi","In the name","س م و"]"#]
      #expect(try await store.sync() == .taken(version: "2"))
      let words = try await store.words(in: 1)
      #expect(words.map(\.gloss) == ["In the name"])
      #expect(try await store.words(in: 2).isEmpty)
    }
  }

  @Test func withNoPackThereAreNoWordsToRead() async throws {
    try await withStore(Site()) { store in
      await #expect(throws: (any Error).self) { try await store.words(in: 1) }
    }
  }

  @Test func whatTheSiteShouldNotSendIsRefusedAndTheCopyKept() async throws {
    let site = Site()
    site.words = opening
    try await withStore(site) { store in
      try await store.sync()

      // A manifest of a newer format, and one without the pack.
      site.manifest = #"{"format":3,"packs":[{"id":"quran","version":"9","path":"/api/packs/quran?v=9"}]}"#
      await #expect(throws: QuranStore.Failure.self) { try await store.sync() }
      site.manifest = #"{"format":2,"packs":[]}"#
      await #expect(throws: QuranStore.Failure.self) { try await store.sync() }

      // A pack on another host is never fetched.
      site.manifest = #"{"format":2,"packs":[{"id":"quran","version":"9","path":"https://elsewhere.example/quran"}]}"#
      await #expect(throws: URLError.self) { try await store.sync() }
      #expect(site.downloads == 1)

      // A pack that is not the version named, and one that stops before its end.
      site.manifest = nil
      site.version = "3"
      site.pack = site.lines(version: "2", words: [])
      await #expect(throws: (any Error).self) { try await store.sync() }
      site.pack = String(site.lines(version: "3", words: opening).dropLast(60))
      await #expect(throws: (any Error).self) { try await store.sync() }

      // The site refusing.
      site.pack = nil
      site.status = 503
      await #expect(throws: URLError.self) { try await store.sync() }

      #expect(await store.version() == "1")
      let kept = try await store.words(in: 1)
      #expect(kept.count == 5)
    }
  }

  /// A pack as the site sent it, where a run names one: `QURAN_STUDY_PACK=/path/to/pack swift test`.
  @Test(.enabled(if: ProcessInfo.processInfo.environment["QURAN_STUDY_PACK"] != nil))
  func theSitesOwnPackIsTakenWhole() async throws {
    let path = try #require(ProcessInfo.processInfo.environment["QURAN_STUDY_PACK"])
    let text = try String(contentsOf: URL(fileURLWithPath: path), encoding: .utf8)
    let header = try #require(text.split(separator: "\n").first)
    let version = try #require((try JSONSerialization.jsonObject(with: Data(header.utf8)) as? [String: Any])?["version"] as? String)
    let site = Site()
    site.version = version
    site.pack = text
    try await withStore(site) { store in
      #expect(try await store.sync() == .taken(version: version))
      var total = 0
      for chapter in 1...114 {
        let words = try await store.words(in: chapter)
        #expect(!words.isEmpty, "sura \(chapter)")
        total += words.count
      }
      #expect(total > 70_000)
      let chapters = try await store.chapters()
      #expect(chapters.map(\.number) == Array(1...114))
      let key = try await store.verses(in: try #require(chapters[0].passage))
      #expect(key.count == chapters[0].verses)
      #expect(key.allSatisfy { !$0.arabic.isEmpty && !$0.english.isEmpty })
      let heifer = try await store.verses(in: Passage(chapter: 2, verses: 0...5))
      #expect(heifer.first?.ref == VerseRef(chapter: 2, verse: 0))
      #expect(heifer.contains { $0.subtitle != nil })
      #expect(heifer.contains { $0.footnote != nil })
      let first = try await store.words(in: Passage(chapter: 1, verses: 1...1))
      #expect(first.first?.key == WordKey(chapter: 1, verse: 1, index: 1))
      print("the site's pack: \(total) words")
    }
  }
}

struct WordRowTests {
  @Test func aRowWithoutAPlaceOrAnArabicFormIsNoWord() {
    #expect(QuranStore.word(["chapter_number": .integer(1), "verse_number": .integer(1), "word_index": .integer(1)]) == nil)
    #expect(QuranStore.word(["verse_number": .integer(1), "word_index": .integer(1), "arabic": .text("كلمة")]) == nil)
    let bare = QuranStore.word(["chapter_number": .integer(1), "verse_number": .integer(1), "word_index": .integer(1), "arabic": .text("كلمة")])
    #expect(bare == StudyWord(key: WordKey("1:1:1")!, arabic: "كلمة", transliteration: "", gloss: "", root: nil))
  }

  @Test func aDashOrNothingIsNoRoot() {
    #expect(QuranStore.root(" س م و ") == "س م و")
    #expect(QuranStore.root("-") == nil)
    #expect(QuranStore.root("  ") == nil)
    #expect(QuranStore.root(nil) == nil)
  }
}
