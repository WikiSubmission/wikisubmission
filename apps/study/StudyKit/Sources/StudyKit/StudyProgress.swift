import Foundation

/// What a person said of a word when it was put to them.
public enum Mark: String, Codable, Sendable {
  case known, missed
}

/// The two ways a word is put to a person: a card turned over, and a question with choices.
public enum Drill: String, Codable, CaseIterable, Sendable {
  case flashcards, choices
}

/// The three ways a verse is read, each keeping the verses a person finished there.
public enum Surface: String, Codable, CaseIterable, Sendable {
  case reader, grid, color
}

/// Everything a person has marked: each word's last answer in each drill, the words they starred,
/// the verses they finished on each surface and the verses they bookmarked, with when. It is one
/// file on the phone (`load`, `save`), and what the old app left arrives in this shape too.
public struct StudyProgress: Equatable, Sendable {
  public var flashcards: [WordKey: Mark] = [:]
  public var choices: [WordKey: Mark] = [:]
  public var starred: Set<WordKey> = []
  public var reader: Set<VerseRef> = []
  public var grid: Set<VerseRef> = []
  public var color: Set<VerseRef> = []
  public var bookmarks: [VerseRef: Date] = [:]

  public init() {}

  public var isEmpty: Bool { self == StudyProgress() }

  public subscript(drill: Drill) -> [WordKey: Mark] {
    get {
      switch drill {
      case .flashcards: flashcards
      case .choices: choices
      }
    }
    set {
      switch drill {
      case .flashcards: flashcards = newValue
      case .choices: choices = newValue
      }
    }
  }

  public subscript(surface: Surface) -> Set<VerseRef> {
    get {
      switch surface {
      case .reader: reader
      case .grid: grid
      case .color: color
      }
    }
    set {
      switch surface {
      case .reader: reader = newValue
      case .grid: grid = newValue
      case .color: color = newValue
      }
    }
  }

  /// Takes what `earlier` holds wherever this holds nothing, so progress made here since is never
  /// written over by what the old app left.
  public mutating func adopt(_ earlier: StudyProgress) {
    for drill in Drill.allCases {
      self[drill].merge(earlier[drill]) { mine, _ in mine }
    }
    for surface in Surface.allCases {
      self[surface].formUnion(earlier[surface])
    }
    starred.formUnion(earlier.starred)
    bookmarks.merge(earlier.bookmarks) { mine, _ in mine }
  }
}

extension StudyProgress: Codable {
  private enum CodingKeys: String, CodingKey {
    case flashcards, choices, starred, reader, grid, color, bookmarks
  }

  // A part the file lacks reads as empty, so a file written before a part was added still opens.
  public init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    flashcards = try container.decodeIfPresent([WordKey: Mark].self, forKey: .flashcards) ?? [:]
    choices = try container.decodeIfPresent([WordKey: Mark].self, forKey: .choices) ?? [:]
    starred = try container.decodeIfPresent(Set<WordKey>.self, forKey: .starred) ?? []
    reader = try container.decodeIfPresent(Set<VerseRef>.self, forKey: .reader) ?? []
    grid = try container.decodeIfPresent(Set<VerseRef>.self, forKey: .grid) ?? []
    color = try container.decodeIfPresent(Set<VerseRef>.self, forKey: .color) ?? []
    bookmarks = try container.decodeIfPresent([VerseRef: Date].self, forKey: .bookmarks) ?? [:]
  }
}

extension StudyProgress {
  /// Where the app keeps it on the phone.
  public static var fileURL: URL {
    URL.applicationSupportDirectory.appending(path: "QuranStudy/progress.json")
  }

  /// The file's contents, or nothing marked when there is no file yet. A file that does not read
  /// throws, so a caller never saves an empty record over one it could not open.
  public static func load(from url: URL) throws -> StudyProgress {
    guard FileManager.default.fileExists(atPath: url.path) else { return StudyProgress() }
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .iso8601
    return try decoder.decode(StudyProgress.self, from: Data(contentsOf: url))
  }

  public func save(to url: URL) throws {
    let encoder = JSONEncoder()
    encoder.dateEncodingStrategy = .iso8601
    encoder.outputFormatting = [.sortedKeys]
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try encoder.encode(self).write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }
}
