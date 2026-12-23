import Foundation
import RealmSwift
import StudyKit
import Testing

@testable import StudyLegacy

// The old app's two tables, named and typed as its source declares them, so a file written here
// has the shape of one a phone holds. `Verse` is declared without the two columns its last
// builds added, as an older build's file is.
final class Words: Object {
  @Persisted(primaryKey: true) var ID: Int
  @Persisted var SuraNumberEnglish: Int?
  @Persisted var VerseNumberEnglish: Int?
  @Persisted var WordNumberEnglish: Int?
  @Persisted var Arabic: String?
  @Persisted var EnglishWord: String?
  @Persisted var isStarWord: Bool
  @Persisted var FlashcardWordFlag: Int
  @Persisted var MultipleWordFlag: Int
}

final class Verse: Object {
  @Persisted(primaryKey: true) var ID: Int
  @Persisted var Sura: Int?
  @Persisted var Verse: Int?
  @Persisted var isBookmarked: Bool
  @Persisted var bookmarkDate: String
  @Persisted var isReaderVerseCompleted: Bool
  @Persisted var isGridVerseCompleted: Bool
}

/// A folder of a test's own, removed when the test ends.
private func withFolder(_ body: (URL) throws -> Void) throws {
  let folder = FileManager.default.temporaryDirectory.appending(path: "StudyLegacyTests-\(UUID().uuidString)")
  try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
  defer { try? FileManager.default.removeItem(at: folder) }
  try body(folder)
}

/// Writes a file as the old app's last builds did, at its schema version, and closes it.
private func write(to url: URL, types: [Object.Type], _ fill: (Realm) -> Void) throws {
  try autoreleasepool {
    let realm = try Realm(configuration: Realm.Configuration(fileURL: url, schemaVersion: 54, objectTypes: types))
    try realm.write { fill(realm) }
  }
}

private func word(_ id: Int, _ chapter: Int, _ verse: Int, _ number: Int, star: Bool = false, card: Int = 0, choice: Int = 0) -> Words {
  let row = Words()
  row.ID = id
  row.SuraNumberEnglish = chapter
  row.VerseNumberEnglish = verse
  row.WordNumberEnglish = number
  row.isStarWord = star
  row.FlashcardWordFlag = card
  row.MultipleWordFlag = choice
  return row
}

struct EarlierFileTests {
  @Test func readsWhatWasMarked() throws {
    try withFolder { folder in
      let url = folder.appending(path: "default.realm")
      try write(to: url, types: [Words.self, Verse.self]) { realm in
        realm.add(word(1, 1, 1, 1, star: true, card: 1))
        realm.add(word(2, 1, 1, 2, card: 2, choice: 1))
        realm.add(word(3, 1, 1, 3))
        // A root's commentary and a row with no place, which are not words of the Quran.
        realm.add(word(4, 0, 0, 0, star: true, card: 1))
        realm.add(word(5, 2, 1, 0, choice: 2))

        let read = Verse()
        read.ID = 1
        read.Sura = 1
        read.Verse = 1
        read.isReaderVerseCompleted = true
        read.isBookmarked = true
        read.bookmarkDate = "1700000000.5"
        realm.add(read)

        let gridded = Verse()
        gridded.ID = 2
        gridded.Sura = 2
        gridded.Verse = 255
        gridded.isGridVerseCompleted = true
        gridded.isBookmarked = true
        realm.add(gridded)

        let untouched = Verse()
        untouched.ID = 3
        untouched.Sura = 2
        untouched.Verse = 0
        realm.add(untouched)
      }
      let before = try Data(contentsOf: url)

      let found = try #require(try EarlierFile.read(at: url))

      #expect(found.words == 3)
      #expect(found.verses == 3)
      let first = WordKey(chapter: 1, verse: 1, index: 1)
      let second = WordKey(chapter: 1, verse: 1, index: 2)
      #expect(found.progress.starred == [first])
      #expect(found.progress.flashcards == [first: .known, second: .missed])
      #expect(found.progress.choices == [second: .known])
      #expect(found.progress.reader == [VerseRef(chapter: 1, verse: 1)])
      #expect(found.progress.grid == [VerseRef(chapter: 2, verse: 255)])
      #expect(found.progress.color.isEmpty)
      #expect(
        found.progress.bookmarks == [
          VerseRef(chapter: 1, verse: 1): Date(timeIntervalSince1970: 1_700_000_000.5),
          VerseRef(chapter: 2, verse: 255): Date(timeIntervalSince1970: 0),
        ])
      // The file the old app wrote is as it was: only a copy was opened.
      let after = try Data(contentsOf: url)
      #expect(after == before)
    }
  }

  @Test func readsAFileWithNoVerses() throws {
    try withFolder { folder in
      let url = folder.appending(path: "default.realm")
      try write(to: url, types: [Words.self]) { realm in
        realm.add(word(1, 114, 6, 3, star: true))
      }
      let found = try #require(try EarlierFile.read(at: url))
      #expect(found.words == 1)
      #expect(found.verses == 0)
      #expect(found.progress.starred == [WordKey(chapter: 114, verse: 6, index: 3)])
    }
  }

  @Test func aPersonNewToTheAppHasNoFile() throws {
    try withFolder { folder in
      let found = try EarlierFile.read(at: folder.appending(path: "default.realm"))
      #expect(found == nil)
    }
  }

  /// The old app's own file, where a run names one: the copy it shipped holds every word and
  /// verse of the Quran and no marks. `QURAN_STUDY_REALM=/path/to/default.realm swift test`.
  @Test(.enabled(if: ProcessInfo.processInfo.environment["QURAN_STUDY_REALM"] != nil))
  func readsTheOldAppsOwnFile() throws {
    let path = try #require(ProcessInfo.processInfo.environment["QURAN_STUDY_REALM"])
    let found = try #require(try EarlierFile.read(at: URL(fileURLWithPath: path)))
    #expect(found.words == 77_849)
    #expect(found.verses == 6_346)
    #expect(found.progress.isEmpty)
  }
}

struct EarlierStudyTests {
  private func withDefaults(_ body: (UserDefaults) throws -> Void) throws {
    let name = "EarlierStudyTests.\(UUID().uuidString)"
    let defaults = try #require(UserDefaults(suiteName: name))
    defer { defaults.removePersistentDomain(forName: name) }
    try body(defaults)
  }

  @Test func theOldMarksAreAdoptedOnceAroundWhatIsHere() throws {
    try withFolder { folder in
      try withDefaults { defaults in
        let old = folder.appending(path: "default.realm")
        let kept = folder.appending(path: "kept/progress.json")
        try write(to: old, types: [Words.self]) { realm in
          realm.add(word(1, 1, 1, 1, star: true, card: 1))
          realm.add(word(2, 1, 1, 2, card: 2))
        }
        var mine = StudyProgress()
        mine.flashcards[WordKey(chapter: 1, verse: 1, index: 2)] = .known
        try mine.save(to: kept)

        #expect(EarlierStudy.adoptOnce(from: old, into: kept, defaults: defaults))

        var expected = mine
        expected.flashcards[WordKey(chapter: 1, verse: 1, index: 1)] = .known
        expected.starred = [WordKey(chapter: 1, verse: 1, index: 1)]
        let after = try StudyProgress.load(from: kept)
        #expect(after == expected)
        #expect(FileManager.default.fileExists(atPath: old.path))

        // A second launch reads nothing again, whatever has been marked since.
        try StudyProgress().save(to: kept)
        #expect(!EarlierStudy.adoptOnce(from: old, into: kept, defaults: defaults))
        let later = try StudyProgress.load(from: kept)
        #expect(later.isEmpty)
      }
    }
  }

  @Test func aPersonNewToTheAppIsAskedOnce() throws {
    try withFolder { folder in
      try withDefaults { defaults in
        let old = folder.appending(path: "default.realm")
        let kept = folder.appending(path: "progress.json")
        #expect(!EarlierStudy.adoptOnce(from: old, into: kept, defaults: defaults))
        #expect(defaults.bool(forKey: EarlierStudy.doneKey))
        #expect(!FileManager.default.fileExists(atPath: kept.path))
      }
    }
  }

  @Test func aFileThatDoesNotReadIsTriedAgain() throws {
    try withFolder { folder in
      try withDefaults { defaults in
        let old = folder.appending(path: "default.realm")
        let kept = folder.appending(path: "progress.json")
        try Data("not a realm file".utf8).write(to: old)
        #expect(!EarlierStudy.adoptOnce(from: old, into: kept, defaults: defaults))
        #expect(!defaults.bool(forKey: EarlierStudy.doneKey))

        // The progress file not reading stops the adoption too, and nothing is written over it.
        try FileManager.default.removeItem(at: old)
        try write(to: old, types: [Words.self]) { realm in
          realm.add(word(1, 1, 1, 1, star: true))
        }
        try Data("not json".utf8).write(to: kept)
        #expect(!EarlierStudy.adoptOnce(from: old, into: kept, defaults: defaults))
        #expect(!defaults.bool(forKey: EarlierStudy.doneKey))
        let untouched = try Data(contentsOf: kept)
        #expect(untouched == Data("not json".utf8))
      }
    }
  }
}

struct EarlierAddressTests {
  @Test func onlyWordsOfTheQuranHaveAnAddress() {
    #expect(EarlierAddress.word(chapter: 2, verse: 0, number: 1) == WordKey(chapter: 2, verse: 0, index: 1))
    #expect(EarlierAddress.word(chapter: 0, verse: 0, number: 1) == nil)
    #expect(EarlierAddress.word(chapter: 115, verse: 1, number: 1) == nil)
    #expect(EarlierAddress.word(chapter: 2, verse: 1, number: 0) == nil)
    #expect(EarlierAddress.verse(chapter: 9, verse: 0) == VerseRef(chapter: 9, verse: 0))
    #expect(EarlierAddress.verse(chapter: 0, verse: 1) == nil)
  }

  @Test func flagsBecomeMarks() {
    #expect(EarlierAddress.mark(1) == .known)
    #expect(EarlierAddress.mark(2) == .missed)
    #expect(EarlierAddress.mark(0) == nil)
    #expect(EarlierAddress.mark(nil) == nil)
  }

  @Test func bookmarkTimesAreSecondsAsText() {
    #expect(EarlierAddress.bookmarked("1700000000.25") == Date(timeIntervalSince1970: 1_700_000_000.25))
    #expect(EarlierAddress.bookmarked("") == Date(timeIntervalSince1970: 0))
    #expect(EarlierAddress.bookmarked(nil) == Date(timeIntervalSince1970: 0))
  }
}
