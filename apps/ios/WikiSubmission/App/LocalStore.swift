// xcode: set sdk=iOS

import Foundation
import Observation
import WidgetKit

/// What a person keeps on this device without an account, in the shapes the backend keeps or will
/// keep for an account, so signing in carries each record across as it is. One versioned JSON file
/// in Application Support; nothing lives in UserDefaults that is not a device preference.
///
/// - Bookmarks: a row of `bookmarks` (kind, ref, note, tags, created_at), each a kind and a reference in
///   the site's own address for the thing, so a verse's `ref` joins `quran_verses.verse_id`.
///   Signed in, they mirror the account's (`Bookmarks`).
/// - Place: a row of `practice_places` (`PracticePlace`), handed to the Prayer times widget
///   whenever it changes (`WidgetPlace`).
/// - Favorite tracks: `music_favorites.track_id`.
@MainActor @Observable
final class LocalStore {
  struct Bookmark: Codable, Hashable {
    enum Kind: String, Codable {
      /// `ref` is a verse key, "2:255".
      case verse
      /// `ref` is a sura's number, "36".
      case chapter
      /// `ref` is an appendix's number, "19".
      case appendix
      /// `ref` is a Library work's slug.
      case work
    }

    var kind: Kind
    var ref: String
    var note: String?
    /// The words it is filed under, as the table keeps them (`tidy`); none to begin with.
    var tags: [String] = []
    var createdAt: Date

    enum CodingKeys: String, CodingKey {
      case kind, ref, note, tags
      case createdAt = "created_at"
    }

    static func verse(_ key: VerseKey, note: String? = nil, at date: Date = .now) -> Bookmark {
      Bookmark(kind: .verse, ref: key.description, note: note, createdAt: date)
    }

    /// The sura it belongs to.
    var chapter: Int? {
      switch kind {
      case .verse: VerseKey(ref)?.chapter
      case .chapter: Int(ref)
      case .appendix, .work: nil
      }
    }

    /// The most a note holds, as the table's check has it.
    static let noteLimit = 2000
    /// The most tags a bookmark holds, and the longest a tag is, as the table's check has them.
    static let tagLimit = 10
    static let tagLength = 40

    /// Tags as typed, made into ones the table holds, as `set_bookmark` tidies them (`tidyTags` on
    /// the site): each single spaced and trimmed, the empty ones and a second spelling (by case)
    /// dropped, in the order given. Where the table would refuse, a tag is cut to the longest it
    /// holds, counted as the database counts, and the list to the most.
    static func tidy(_ tags: [String]) -> [String] {
      var kept: [String] = []
      for raw in tags {
        let spaced = raw.split(whereSeparator: \.isWhitespace).joined(separator: " ")
        let tag = String(String.UnicodeScalarView(spaced.unicodeScalars.prefix(tagLength)))
          .trimmingCharacters(in: .whitespaces)
        if !tag.isEmpty, !kept.contains(where: { $0.caseInsensitiveCompare(tag) == .orderedSame }) {
          kept.append(tag)
        }
      }
      return Array(kept.prefix(tagLimit))
    }

    /// Whether a reference is one the table takes for its kind, the same rule as its check
    /// (`isBookmarkRef` on the site): a verse "2:255" with its sura in range and no leading
    /// zero, a sura or an appendix as a plain number, a work as a slug.
    static func isValid(_ kind: Kind, _ ref: String) -> Bool {
      let number = /^[1-9][0-9]{0,2}$/
      let sura = { (s: Substring) -> Bool in s.wholeMatch(of: number) != nil && Int(s)! <= 114 }
      switch kind {
      case .verse:
        let parts = ref.split(separator: ":", omittingEmptySubsequences: false)
        return parts.count == 2 && sura(parts[0]) && parts[1].wholeMatch(of: number) != nil
      case .chapter:
        return sura(ref[...])
      case .appendix:
        return ref.wholeMatch(of: number) != nil
      case .work:
        return ref.count <= 200 && ref.wholeMatch(of: /^[a-z0-9]+(-[a-z0-9]+)*$/) != nil
      }
    }
  }

  /// Every tag the bookmarks are filed under, A to Z, with how many each holds.
  static func tags(of bookmarks: [Bookmark]) -> [(tag: String, count: Int)] {
    var counts: [String: Int] = [:]
    for bookmark in bookmarks { for tag in bookmark.tags { counts[tag, default: 0] += 1 } }
    return counts.map { (tag: $0.key, count: $0.value) }
      .sorted { $0.tag.localizedStandardCompare($1.tag) == .orderedAscending }
  }

  struct Contents: Codable, Equatable {
    var version = 1
    var bookmarks: [Bookmark] = []
    var place: PracticePlace?
    /// Whether the place came from where the phone is (onboarding, Use my location), so it moves
    /// with the person; a city chosen by name stays put. A device setting, not the account's.
    var followsLocation = false
    /// When the phone's location last set or confirmed the place, for the city's footnote.
    var locatedAt: Date?
    var favoriteTracks: [String] = []
    /// Whether the afternoon prayer is at the midpoint between noon and sunset
    /// (`MIDPOINT_PREFERENCE`), as the account keeps it; off unless chosen.
    var midpoint = false

    enum CodingKeys: String, CodingKey {
      case version, bookmarks, place, midpoint
      case followsLocation = "follows_location"
      case locatedAt = "located_at"
      case favoriteTracks = "favorite_tracks"
    }

    init() {}

    /// Read one bookmark at a time, so one the app does not know (a kind added later, a reference
    /// it would not write) is left out rather than failing the whole file, which would lose the
    /// place and the favorites with it.
    init(from decoder: Decoder) throws {
      let c = try decoder.container(keyedBy: CodingKeys.self)
      version = try c.decodeIfPresent(Int.self, forKey: .version) ?? 1
      place = try c.decodeIfPresent(PracticePlace.self, forKey: .place)
      followsLocation = try c.decodeIfPresent(Bool.self, forKey: .followsLocation) ?? false
      locatedAt = try c.decodeIfPresent(Date.self, forKey: .locatedAt)
      favoriteTracks = try c.decodeIfPresent([String].self, forKey: .favoriteTracks) ?? []
      midpoint = try c.decodeIfPresent(Bool.self, forKey: .midpoint) ?? false
      guard c.contains(.bookmarks) else { return }
      var items = try c.nestedUnkeyedContainer(forKey: .bookmarks)
      while !items.isAtEnd {
        let at = items.currentIndex
        // A failed decode leaves the item in place, so it is stepped over as nothing: a null by
        // its own read, anything else (an object, a string, a number) as a value of any shape.
        guard let bookmark = try? items.decode(Bookmark.self) else {
          if (try? items.decodeNil()) != true { _ = try? items.decode(Skipped.self) }
          // An item no read could step over ends the list, rather than hold the launch forever.
          if items.currentIndex == at { break }
          continue
        }
        if Bookmark.isValid(bookmark.kind, bookmark.ref) { bookmarks.append(bookmark) }
      }
    }

    /// Any one value, read as nothing.
    private struct Skipped: Decodable {
      init(from decoder: Decoder) throws { _ = try decoder.singleValueContainer() }
    }
  }

  static let shared = LocalStore()
  private(set) var contents: Contents

  static var fileURL: URL {
    URL.applicationSupportDirectory.appending(path: "WikiSubmission/local.json")
  }

  /// Set while the file is there but cannot be read yet, as before the first unlock after a
  /// restart, when a launch in the background finds it protected: nothing is written over it
  /// until it reads, since the empty store in memory would replace everything kept.
  private var unread = false

  private init() {
    switch Self.read() {
    case .kept(let kept): contents = kept
    case .none: contents = Contents()
    case .locked:
      contents = Contents()
      unread = true
    }
  }

  /// Changes what is kept and writes it; false when the file could not be written, though the
  /// change holds for this launch. A file that could not be read at launch is read again first,
  /// and while it still cannot be, the change is not written.
  @discardableResult
  func update(_ change: (inout Contents) -> Void) -> Bool {
    if unread, case .kept(let kept) = Self.read() {
      contents = kept
      unread = false
    }
    let place = contents.place
    let midpoint = contents.midpoint
    change(&contents)
    if contents.place != place || contents.midpoint != midpoint { shareWithWidget() }
    return unread ? false : Self.write(contents)
  }

  /// Hands the kept place to the Prayer times widget through the App Group, and has it redraw
  /// when that changed: every change of the place passes here (a city picked, Use my location,
  /// `PlaceFollower`, the account's place at a sign-in, Remove, Reset), and the launch calls it
  /// once so an install from before the widget fills the group.
  func shareWithWidget() {
    // Both, each written whatever the other did, then one redraw if either changed.
    let placed = WidgetPlace.write(contents.place)
    let timed = WidgetPlace.write(midpoint: contents.midpoint)
    if placed || timed { WidgetCenter.shared.reloadAllTimelines() }
  }

  /// Everything but the bookmarks back to a fresh install's, for Reset and a deleted account: the
  /// place, when it was located, whether it follows the phone, the favorite tracks. The bookmarks
  /// follow their own rule: an account's leave with its sign-out, and a guest's stay.
  func reset() {
    update { contents in
      let bookmarks = contents.bookmarks
      contents = Contents()
      contents.bookmarks = bookmarks
    }
  }

  func bookmark(_ kind: Bookmark.Kind, _ ref: String) -> Bookmark? {
    contents.bookmarks.first { $0.kind == kind && $0.ref == ref }
  }

  /// What the file holds: nothing yet, its contents, or a file there that cannot be read now.
  enum Reading {
    case none
    case kept(Contents)
    case locked
  }

  /// The file as it stands. One that is there but does not decode (cut short, damaged) is moved
  /// aside as `local.json.unreadable` and read as a fresh store, so the next write does not
  /// replace what could still be recovered from it.
  static func read() -> Reading {
    let url = fileURL
    guard FileManager.default.fileExists(atPath: url.path(percentEncoded: false)) else { return .none }
    guard let data = try? Data(contentsOf: url) else { return .locked }
    if let kept = try? JSONDecoder.store.decode(Contents.self, from: data) { return .kept(kept) }
    let aside = url.appendingPathExtension("unreadable")
    try? FileManager.default.removeItem(at: aside)
    try? FileManager.default.moveItem(at: url, to: aside)
    return .none
  }

  @discardableResult
  static func write(_ contents: Contents) -> Bool {
    let url = fileURL
    do {
      try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
      let data = try JSONEncoder.store.encode(contents)
      try data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      return true
    } catch {
      return false
    }
  }
}

extension LocalStore.Bookmark: Identifiable {
  var id: String { "\(kind.rawValue) \(ref)" }

  /// In an extension, so the memberwise initializer stays. A bookmark kept before tags reads as
  /// filed under none, and tags read are tidied.
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    kind = try c.decode(Kind.self, forKey: .kind)
    ref = try c.decode(String.self, forKey: .ref)
    note = try c.decodeIfPresent(String.self, forKey: .note)
    tags = Self.tidy(try c.decodeIfPresent([String].self, forKey: .tags) ?? [])
    createdAt = try c.decode(Date.self, forKey: .createdAt)
  }
}

extension JSONEncoder {
  static let store: JSONEncoder = {
    let e = JSONEncoder()
    e.dateEncodingStrategy = .iso8601
    return e
  }()
}

extension JSONDecoder {
  static let store: JSONDecoder = {
    let d = JSONDecoder()
    d.dateDecodingStrategy = .iso8601
    return d
  }()
}
