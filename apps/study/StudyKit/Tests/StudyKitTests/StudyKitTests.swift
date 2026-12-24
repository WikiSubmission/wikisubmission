import Foundation
import Testing

@testable import StudyKit

/// A generator that gives the same numbers for the same seed, so a shuffle can be checked.
struct Seeded: RandomNumberGenerator {
  var state: UInt64

  mutating func next() -> UInt64 {
    state &+= 0x9E37_79B9_7F4A_7C15
    var z = state
    z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
    z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
    return z ^ (z >> 31)
  }
}

private func word(_ address: String, _ gloss: String, arabic: String = "كلمة", root: String? = nil) -> StudyWord {
  StudyWord(key: WordKey(address)!, arabic: arabic, gloss: gloss, root: root)
}

struct KeyTests {
  @Test func addressesReadAndWriteAsTheSitesDo() {
    #expect(VerseRef("2:255") == VerseRef(chapter: 2, verse: 255))
    #expect(VerseRef("9:0") == VerseRef(chapter: 9, verse: 0))
    #expect(VerseRef(chapter: 2, verse: 255).description == "2:255")
    #expect(WordKey("2:255:3") == WordKey(chapter: 2, verse: 255, index: 3))
    #expect(WordKey(chapter: 2, verse: 255, index: 3).description == "2:255:3")
    #expect(WordKey(chapter: 2, verse: 255, index: 3).verseRef == VerseRef(chapter: 2, verse: 255))
  }

  @Test func whatIsNotAnAddressIsRefused() {
    for text in ["", "2", "2:", ":5", "0:1", "115:1", "2:-1", "2:a", "2:255:3", "2:5:"] {
      #expect(VerseRef(text) == nil, "\(text)")
    }
    for text in ["", "2:255", "2:255:0", "2:255:x", "0:1:1", "2:255:3:1"] {
      #expect(WordKey(text) == nil, "\(text)")
    }
  }

  @Test func addressesSortInTheQuransOrder() {
    let words = ["2:10:1", "1:7:2", "2:9:12", "2:9:2"].map { WordKey($0)! }
    #expect(words.sorted().map(\.description) == ["1:7:2", "2:9:2", "2:9:12", "2:10:1"])
    #expect(VerseRef("2:9")! < VerseRef("2:10")!)
  }

  @Test func adictionaryOfAddressesIsAJSONObject() throws {
    let marks: [WordKey: Mark] = [WordKey("1:1:1")!: .known]
    let data = try JSONEncoder().encode(marks)
    #expect(String(decoding: data, as: UTF8.self) == #"{"1:1:1":"known"}"#)
    let decoded = try JSONDecoder().decode([WordKey: Mark].self, from: data)
    #expect(decoded == marks)
    #expect(throws: DecodingError.self) {
      try JSONDecoder().decode([VerseRef].self, from: Data(#"["0:1"]"#.utf8))
    }
  }
}

struct StudyProgressTests {
  private func sample() -> StudyProgress {
    var progress = StudyProgress()
    progress.flashcards[WordKey("1:1:1")!] = .known
    progress.choices[WordKey("1:1:2")!] = .missed
    progress.starred = [WordKey("2:255:3")!]
    progress.reader = [VerseRef("1:1")!]
    progress.grid = [VerseRef("1:2")!]
    progress.color = [VerseRef("1:3")!]
    progress.bookmarks[VerseRef("2:255")!] = Date(timeIntervalSince1970: 1_700_000_000)
    return progress
  }

  private func withFile(_ body: (URL) throws -> Void) throws {
    let folder = FileManager.default.temporaryDirectory.appending(path: "StudyProgressTests-\(UUID().uuidString)")
    defer { try? FileManager.default.removeItem(at: folder) }
    try body(folder.appending(path: "nested/progress.json"))
  }

  @Test func drillsAndSurfacesAreReachedByName() {
    var progress = sample()
    #expect(progress[.flashcards] == [WordKey("1:1:1")!: .known])
    #expect(progress[.choices] == [WordKey("1:1:2")!: .missed])
    #expect(progress[.reader] == [VerseRef("1:1")!])
    #expect(progress[.grid] == [VerseRef("1:2")!])
    #expect(progress[.color] == [VerseRef("1:3")!])
    progress[.choices][WordKey("1:1:1")!] = .known
    progress[.grid].insert(VerseRef("1:1")!)
    #expect(progress.choices.count == 2)
    #expect(progress.grid.count == 2)
    #expect(!progress.isEmpty)
    #expect(StudyProgress().isEmpty)
  }

  @Test func savedProgressReadsBackTheSame() throws {
    try withFile { url in
      let progress = sample()
      try progress.save(to: url)
      let loaded = try StudyProgress.load(from: url)
      #expect(loaded == progress)
    }
  }

  @Test func noFileIsNothingMarked() throws {
    try withFile { url in
      let loaded = try StudyProgress.load(from: url)
      #expect(loaded.isEmpty)
    }
  }

  @Test func aFileWithoutALaterPartStillOpens() throws {
    try withFile { url in
      try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
      try Data(#"{"starred":["1:1:1"]}"#.utf8).write(to: url)
      var expected = StudyProgress()
      expected.starred = [WordKey("1:1:1")!]
      let loaded = try StudyProgress.load(from: url)
      #expect(loaded == expected)
    }
  }

  @Test func aFileThatDoesNotReadThrows() throws {
    try withFile { url in
      try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
      try Data("not json".utf8).write(to: url)
      #expect(throws: (any Error).self) { try StudyProgress.load(from: url) }
    }
  }

  @Test func adoptingNeverWritesOverWhatIsHere() {
    var mine = StudyProgress()
    mine.flashcards[WordKey("1:1:1")!] = .missed
    mine.bookmarks[VerseRef("2:255")!] = Date(timeIntervalSince1970: 10)
    mine.starred = [WordKey("3:1:1")!]

    var earlier = sample()
    earlier.flashcards[WordKey("1:1:9")!] = .known
    mine.adopt(earlier)

    #expect(mine.flashcards == [WordKey("1:1:1")!: .missed, WordKey("1:1:9")!: .known])
    #expect(mine.choices == earlier.choices)
    #expect(mine.starred == [WordKey("3:1:1")!, WordKey("2:255:3")!])
    #expect(mine.reader == earlier.reader)
    #expect(mine.grid == earlier.grid)
    #expect(mine.color == earlier.color)
    #expect(mine.bookmarks == [VerseRef("2:255")!: Date(timeIntervalSince1970: 10)])
  }
}

struct DeckTests {
  private let words = [
    word("2:2:1", "that"),
    word("1:2:1", "praise"),
    word("1:1:2", "God"),
    word("1:1:1", "in the name"),
    word("1:3:1", ""),
    word("1:3:2", "the merciful", arabic: " "),
    word("1:7:1", "path"),
  ]

  @Test func aDeckIsThePassagesWordsInOrder() {
    let deck = Deck.cards(from: words, in: Passage(chapter: 1, verses: 1...3))
    #expect(deck.map(\.key.description) == ["1:1:1", "1:1:2", "1:2:1"])
  }

  @Test func withNoPassageEveryWordThatCanBeStudiedIsDealt() {
    #expect(Deck.cards(from: words).map(\.key.description) == ["1:1:1", "1:1:2", "1:2:1", "1:7:1", "2:2:1"])
  }

  @Test func starredOnlyKeepsTheStarred() {
    let starred: Set<WordKey> = [WordKey("1:1:2")!, WordKey("2:2:1")!, WordKey("1:3:1")!]
    let deck = Deck.cards(from: words, options: Deck.Options(starredOnly: true), starred: starred)
    #expect(deck.map(\.key.description) == ["1:1:2", "2:2:1"])
    #expect(Deck.cards(from: words, options: Deck.Options(starredOnly: true)).isEmpty)
  }

  @Test func theWordsKnownAreLeftOutUnlessAskedFor() {
    let known: Set<WordKey> = [WordKey("1:1:1")!, WordKey("1:7:1")!]
    let left = Deck.cards(from: words, known: known)
    #expect(left.map(\.key.description) == ["1:1:2", "1:2:1", "2:2:1"])
    let all = Deck.cards(from: words, options: Deck.Options(knownToo: true), known: known)
    #expect(all.map(\.key.description) == ["1:1:1", "1:1:2", "1:2:1", "1:7:1", "2:2:1"])
  }

  @Test func optionsKeptBeforeAKeyWasAddedStillRead() throws {
    let kept = Data(#"{"shuffled":true,"starredOnly":false}"#.utf8)
    let options = try JSONDecoder().decode(Deck.Options.self, from: kept)
    #expect(options == Deck.Options(shuffled: true))
    let whole = try JSONDecoder().decode(Deck.Options.self, from: JSONEncoder().encode(Deck.Options(knownToo: true)))
    #expect(whole == Deck.Options(knownToo: true))
  }

  @Test func theWordsKnownInADrillAreItsOwn() {
    var progress = StudyProgress()
    progress[.flashcards][WordKey("1:1:1")!] = .known
    progress[.flashcards][WordKey("1:1:2")!] = .missed
    progress[.choices][WordKey("1:2:1")!] = .known
    #expect(progress.known(in: .flashcards) == [WordKey("1:1:1")!])
    #expect(progress.known(in: .choices) == [WordKey("1:2:1")!])
  }

  @Test func aShuffleKeepsEveryCardAndRepeatsForASeed() {
    let ordered = Deck.cards(from: words)
    var first = Seeded(state: 7)
    var second = Seeded(state: 7)
    let a = Deck.cards(from: words, options: Deck.Options(shuffled: true), using: &first)
    let b = Deck.cards(from: words, options: Deck.Options(shuffled: true), using: &second)
    #expect(a == b)
    #expect(a != ordered)
    #expect(Set(a) == Set(ordered))
    #expect(a.count == ordered.count)
  }
}

struct ChapterTests {
  @Test func aRunOfVersesIsHeldToTheSura() {
    let key = StudyChapter(number: 1, verses: 7)
    #expect(key.passage == Passage(chapter: 1, verses: 1...7))
    #expect(key.passage(from: 2, to: 5) == Passage(chapter: 1, verses: 2...5))
    #expect(key.passage(from: 0, to: 99) == Passage(chapter: 1, verses: 1...7))
    #expect(key.passage(from: 6, to: 3) == Passage(chapter: 1, verses: 6...6))
    #expect(key.passage(from: 12, to: 20) == Passage(chapter: 1, verses: 7...7))
    #expect(StudyChapter(number: 1, verses: 0).passage == nil)
    #expect(StudyChapter(number: 1, verses: 0).passage(from: 1, to: 2) == nil)
  }
}

struct QuizTests {
  private let words = [
    word("1:1:1", "in the name"),
    word("1:1:2", "God"),
    word("1:1:3", "the gracious"),
    word("1:1:4", "the merciful"),
    word("1:2:1", "praise"),
    word("1:2:2", " god "),
    word("1:2:3", "Lord"),
    word("1:2:4", ""),
  ]

  @Test func aQuestionHoldsTheAnswerOnceAmongOtherMeanings() {
    let pool = Quiz.Pool(words)
    for seed in 0..<50 {
      var generator = Seeded(state: UInt64(seed))
      let question = Quiz.question(for: words[1], from: pool, using: &generator)
      #expect(question.choices.count == Quiz.size)
      #expect(question.choices[question.answer] == "God")
      #expect(question.isRight(question.answer))
      #expect(!question.isRight((question.answer + 1) % Quiz.size))
      // The same meaning written another way is never a wrong choice, and no choice repeats.
      let folded = question.choices.map { $0.lowercased() }
      #expect(Set(folded).count == folded.count)
      #expect(!question.choices.contains(""))
    }
  }

  @Test func theSameSeedAsksTheSameQuestion() {
    let pool = Quiz.Pool(words)
    var first = Seeded(state: 3)
    var second = Seeded(state: 3)
    #expect(Quiz.question(for: words[0], from: pool, using: &first) == Quiz.question(for: words[0], from: pool, using: &second))
  }

  @Test func aSmallPoolGivesFewerChoices() {
    var generator = Seeded(state: 1)
    let two = Quiz.question(for: words[0], from: Quiz.Pool(words.prefix(2)), using: &generator)
    #expect(two.choices.sorted() == ["God", "in the name"])
    let alone = Quiz.question(for: words[0], from: Quiz.Pool([]), using: &generator)
    #expect(alone.choices == ["in the name"])
    #expect(alone.answer == 0)
  }
}

struct ScoreTests {
  private let words = [
    word("1:1:1", "in the name", root: "smw"),
    word("1:1:2", "God", root: "Alh"),
    word("1:1:3", "the gracious", root: "rHm"),
    word("1:1:4", "the merciful", root: " rHm "),
    word("1:2:1", "", root: "Hmd"),
  ]

  @Test func aDrillsScoreCountsTheLastAnswers() {
    var progress = StudyProgress()
    progress.flashcards = [
      WordKey("1:1:1")!: .known, WordKey("1:1:2")!: .missed, WordKey("1:1:3")!: .known,
      // A word that is never asked, and one outside the words given.
      WordKey("1:2:1")!: .known, WordKey("9:9:9")!: .known,
    ]
    let score = progress.score(.flashcards, over: words)
    #expect(score == Score(known: 2, missed: 1, total: 4))
    #expect(score.fraction == 0.5)
    #expect(!score.isComplete)
    #expect(progress.score(.choices, over: words) == Score(known: 0, total: 4))
  }

  @Test func aScoreIsCompleteWhenEveryWordIsKnown() {
    var progress = StudyProgress()
    for word in words { progress.choices[word.key] = .known }
    #expect(progress.score(.choices, over: words).isComplete)
    #expect(Score(known: 0, total: 0).fraction == 0)
    #expect(!Score(known: 0, total: 0).isComplete)
  }

  @Test func rootsAreCountedOnceEach() {
    var progress = StudyProgress()
    progress.flashcards = [WordKey("1:1:3")!: .known, WordKey("1:1:4")!: .known, WordKey("1:1:2")!: .missed]
    #expect(progress.roots(.flashcards, among: words) == 1)
    progress.flashcards[WordKey("1:1:1")!] = .known
    #expect(progress.roots(.flashcards, among: words) == 2)
    #expect(progress.roots(.choices, among: words) == 0)
  }

  @Test func aRootScoreCountsTheRootsKnownAmongTheRootsStudied() {
    var progress = StudyProgress()
    // Three roots are studied: a word with no meaning is not, so its root is not counted.
    #expect(progress.rootScore(.flashcards, among: words) == Score(known: 0, total: 3))
    progress.flashcards = [WordKey("1:1:3")!: .known, WordKey("1:1:4")!: .known, WordKey("1:1:1")!: .known]
    #expect(progress.rootScore(.flashcards, among: words) == Score(known: 2, total: 3))
    #expect(progress.rootScore(.choices, among: words) == Score(known: 0, total: 3))
  }

  @Test func aSurfacesScoreCountsTheVersesFinished() {
    var progress = StudyProgress()
    progress.reader = [VerseRef("1:1")!, VerseRef("1:3")!, VerseRef("2:1")!]
    let verses = (1...7).map { VerseRef(chapter: 1, verse: $0) }
    #expect(progress.score(.reader, over: verses) == Score(known: 2, total: 7))
    #expect(progress.score(.grid, over: verses) == Score(known: 0, total: 7))
  }
}

struct SupporterTests {
  private let soon = Date(timeIntervalSince1970: 2_000_000_000)
  private let later = Date(timeIntervalSince1970: 2_100_000_000)

  @Test func nothingHeldIsNoSupport() {
    #expect(Supporter.support(from: []) == .none)
    #expect(!Support.none.isActive)
    #expect(Supporter.support(from: [.init(product: "com.example.other", expires: later)]) == .none)
  }

  @Test func aSubscriptionStandsUntilItsLatestEnd() {
    let held: [Supporter.Held] = [
      .init(product: Supporter.monthly, expires: soon), .init(product: Supporter.yearly, expires: later),
    ]
    #expect(Supporter.support(from: held) == .subscribed(until: later))
    #expect(Supporter.support(from: [.init(product: Supporter.monthly)]) == .subscribed(until: nil))
    #expect(Support.subscribed(until: nil).isActive)
  }

  @Test func theOneTimePurchaseOutranksASubscription() {
    let held: [Supporter.Held] = [.init(product: Supporter.yearly, expires: later), .init(product: Supporter.lifetime)]
    #expect(Supporter.support(from: held) == .lifetime)
  }

  @Test func aRefundedPurchaseCountsForNothing() {
    let held: [Supporter.Held] = [
      .init(product: Supporter.lifetime, revoked: soon), .init(product: Supporter.monthly, expires: later, revoked: soon),
    ]
    #expect(Supporter.support(from: held) == .none)
    #expect(Supporter.support(from: held + [.init(product: Supporter.yearly, expires: later)]) == .subscribed(until: later))
  }

  @Test func productsAreOfferedShortestTermFirst() {
    let shuffled = [Supporter.lifetime, "com.example.other", Supporter.yearly, Supporter.monthly]
    #expect(shuffled.sorted { Supporter.rank($0) < Supporter.rank($1) } == [Supporter.monthly, Supporter.yearly, Supporter.lifetime, "com.example.other"])
    #expect(Set(Supporter.order) == Supporter.products)
  }
}

@Suite struct RunTests {
  private func word(_ index: Int) -> StudyWord {
    StudyWord(key: WordKey(chapter: 1, verse: 1, index: index), arabic: "ك", gloss: "word \(index)")
  }

  @Test func aRunGoesCardByCardAndCountsItsAnswers() {
    var run = Run([word(1), word(2), word(3)])
    #expect(run.current == word(1))
    #expect(run.answer(.known) == word(1).key)
    #expect(run.answer(.missed) == word(2).key)
    #expect(run.place == 2)
    #expect(!run.isDone)
    #expect(run.answer(.known) == word(3).key)
    #expect(run.isDone)
    #expect(run.current == nil)
    #expect(run.score == Score(known: 2, missed: 1, total: 3))
  }

  @Test func aFinishedRunTakesNoMoreAnswers() {
    var run = Run([word(1)])
    run.answer(.known)
    #expect(run.answer(.missed) == nil)
    #expect(run.score == Score(known: 1, missed: 0, total: 1))
  }

  @Test func anEmptyRunIsDoneFromTheStart() {
    let run = Run([])
    #expect(run.isEmpty)
    #expect(run.isDone)
    #expect(run.current == nil)
    #expect(run.round(at: 0).isEmpty)
    #expect(run.closedRound == nil)
  }

  @Test func aRunIsGoneThroughARoundAtATime() {
    let size = Run.roundSize
    var run = Run((1...size + 3).map(word))
    #expect(run.round(at: 0) == 0..<size)
    #expect(run.closedRound == nil)
    for place in 0..<size {
      #expect(run.closedRound == nil)
      run.answer(place == 1 || place == 4 ? .missed : .known)
    }
    #expect(run.closedRound == 0..<size)
    #expect(run.known(in: 0..<size) == size - 2)
    #expect(run.missed(in: 0..<size) == [word(2), word(5)])
    // The round after is the three cards left, and the run's last card closes it.
    #expect(run.round(at: run.place) == size..<size + 3)
    run.answer(.known)
    #expect(run.closedRound == nil)
    run.answer(.missed)
    run.answer(.known)
    #expect(run.isDone)
    #expect(run.closedRound == size..<size + 3)
    #expect(run.known(in: size..<size + 3) == 2)
    #expect(run.missed(in: size..<size + 3) == [word(size + 2)])
    #expect(run.answers.count == size + 3)
  }
}

@Suite struct VerseTextTests {
  @Test func aVerseReadsWithoutItsFootnoteMarks() {
    let verse = StudyVerse(ref: VerseRef("2:2")!, arabic: "", english: "This scripture is infallible;± a beacon.±")
    #expect(verse.plainEnglish == "This scripture is infallible; a beacon.")
  }

  @Test func aFootnoteReadsWithoutItsMarkAndItsKey() {
    #expect(StudyVerse.note("±2:255 The throne.") == "The throne.")
    #expect(StudyVerse.note("45:6-7 Two verses.") == "Two verses.")
    // A first word that only holds a colon is kept.
    #expect(StudyVerse.note("Say: it is so.") == "Say: it is so.")
    #expect(StudyVerse.note("±Plain note") == "Plain note")
    #expect(StudyVerse(ref: VerseRef("1:1")!, arabic: "", footnote: "±1:1 ").note == nil)
    #expect(StudyVerse(ref: VerseRef("1:1")!, arabic: "").note == nil)
  }

  @Test func aSubtitleReadsWithoutTheMarkOfItsFootnote() {
    #expect(StudyVerse(ref: VerseRef("9:1")!, arabic: "", subtitle: "No Basmalah±").heading == "No Basmalah")
    #expect(StudyVerse(ref: VerseRef("9:1")!, arabic: "", subtitle: "±").heading == nil)
    #expect(StudyVerse(ref: VerseRef("9:2")!, arabic: "").heading == nil)
  }
}


struct RootTests {
  @Test func rootsAreTalliedMostUsedFirstWithTheirCommonestMeaning() {
    let roots = StudyRoot.tallied([
      (root: "ا ل ه", gloss: "God", uses: 3),
      (root: "ق و ل", gloss: "Say,", uses: 2),
      (root: "ق و ل", gloss: "Say", uses: 1),
      (root: "ق و ل", gloss: "He said,", uses: 2),
      (root: "ا ن ن", gloss: " ", uses: 5),
      (root: "ر ب ب", gloss: "Lord", uses: 3),
    ])
    // Every word of a root is counted, a meaning with or without its comma is one meaning, and
    // equal counts fall in the letters' order.
    #expect(roots.map(\.letters) == ["ا ن ن", "ق و ل", "ا ل ه", "ر ب ب"])
    #expect(roots.map(\.uses) == [5, 5, 3, 3])
    #expect(roots.map(\.gloss) == ["", "Say", "God", "Lord"])
  }

  @Test func equalMeaningsFallInTheirOwnOrder() {
    let roots = StudyRoot.tallied([(root: "ر ح م", gloss: "Most Merciful.", uses: 1), (root: "ر ح م", gloss: "Most Gracious,", uses: 1)])
    #expect(roots.first?.gloss == "Most Gracious")
  }
}
