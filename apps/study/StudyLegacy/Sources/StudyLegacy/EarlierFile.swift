import Foundation
import RealmSwift
import StudyKit

/// The old app's Realm file, read once for what a person marked in it. The old app wrote a
/// person's marks as columns on its own rows of the Quran (`Words`, `Verse`), so the file is
/// both its text and their progress; only the progress is taken, in StudyKit's shape.
///
/// The file is never opened where it lies. A copy is opened, at a schema version past any the old
/// app reached, and the rows are read as that migration passes over them, by name, so no class of
/// the old app is declared here and a file from an older build, which lacks a later column, reads
/// for what it has. The copy takes whatever Realm does to a file it opens; the original is left
/// as the old app wrote it.
public enum EarlierFile {
  public struct Found: Equatable, Sendable {
    public var progress = StudyProgress()
    /// The rows that were words and verses of the Quran, marked or not, which says the file was
    /// the old app's and was read whole.
    public var words = 0
    public var verses = 0

    public init() {}
  }

  /// Past any schema version the old app shipped, so Realm always runs the migration.
  static let readVersion: UInt64 = 1_000_000

  /// What the file at `url` holds, or nil where there is no file: a person new to the app.
  public static func read(at url: URL) throws -> Found? {
    let files = FileManager.default
    guard files.fileExists(atPath: url.path) else { return nil }

    let folder = files.temporaryDirectory.appending(path: "earlier-study-\(UUID().uuidString)")
    try files.createDirectory(at: folder, withIntermediateDirectories: true)
    defer { try? files.removeItem(at: folder) }
    let copy = folder.appending(path: "earlier.realm")
    try files.copyItem(at: url, to: copy)

    let gathered = Gathered()
    let configuration = Realm.Configuration(
      fileURL: copy,
      schemaVersion: readVersion,
      migrationBlock: { migration, _ in gathered.found = gather(from: migration) },
      objectTypes: []
    )
    // Opened and let go inside the pool, so the copy is closed before its folder is removed.
    try autoreleasepool {
      _ = try Realm(configuration: configuration)
    }
    return gathered.found
  }

  /// Realm runs the migration on the calling thread before `Realm(configuration:)` returns, so
  /// one thread writes this and then reads it.
  private final class Gathered: @unchecked Sendable {
    var found = Found()
  }

  private static func gather(from migration: Migration) -> Found {
    var found = Found()

    if let columns = columns(of: "Words", in: migration),
      columns.isSuperset(of: ["SuraNumberEnglish", "VerseNumberEnglish", "WordNumberEnglish"])
    {
      migration.enumerateObjects(ofType: "Words") { row, _ in
        guard let row,
          let chapter = row["SuraNumberEnglish"] as? Int,
          let verse = row["VerseNumberEnglish"] as? Int,
          let number = row["WordNumberEnglish"] as? Int,
          let key = EarlierAddress.word(chapter: chapter, verse: verse, number: number)
        else { return }
        found.words += 1
        if columns.contains("isStarWord"), row["isStarWord"] as? Bool == true {
          found.progress.starred.insert(key)
        }
        if columns.contains("FlashcardWordFlag"), let mark = EarlierAddress.mark(row["FlashcardWordFlag"] as? Int) {
          found.progress.flashcards[key] = mark
        }
        if columns.contains("MultipleWordFlag"), let mark = EarlierAddress.mark(row["MultipleWordFlag"] as? Int) {
          found.progress.choices[key] = mark
        }
      }
    }

    if let columns = columns(of: "Verse", in: migration), columns.isSuperset(of: ["Sura", "Verse"]) {
      let surfaces: [(column: String, surface: Surface)] = [
        ("isReaderVerseCompleted", .reader), ("isGridVerseCompleted", .grid), ("isColorVerseCompleted", .color),
      ].filter { columns.contains($0.column) }
      migration.enumerateObjects(ofType: "Verse") { row, _ in
        guard let row,
          let chapter = row["Sura"] as? Int,
          let verse = row["Verse"] as? Int,
          let key = EarlierAddress.verse(chapter: chapter, verse: verse)
        else { return }
        found.verses += 1
        for (column, surface) in surfaces where row[column] as? Bool == true {
          found.progress[surface].insert(key)
        }
        if columns.contains("isBookmarked"), row["isBookmarked"] as? Bool == true {
          let stamp = columns.contains("bookmarkDate") ? row["bookmarkDate"] as? String : nil
          found.progress.bookmarks[key] = EarlierAddress.bookmarked(stamp)
        }
      }
    }

    return found
  }

  /// The columns a table had in the file, or nil where the file has no such table.
  private static func columns(of table: String, in migration: Migration) -> Set<String>? {
    migration.oldSchema[table].map { Set($0.properties.map(\.name)) }
  }
}
