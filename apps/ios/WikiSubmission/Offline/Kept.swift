import Foundation
import os

/// The last answer of a read the packs do not carry but a screen needs to open with no
/// connection (docs/Features/offline.md): Explore's day and its suggestions, Music's tracks,
/// genres and artists, and what a reader has opened before of a sura's or an appendix's overview,
/// a root's study, a Library topic and a work's record. Each is kept as the JSON the server sent,
/// one file a read in Application Support, written once it decodes, and given back when the
/// network fails, or at once while the phone knows it has no connection (`Connection`).
enum Kept {
  static var folder: URL {
    URL.applicationSupportDirectory.appending(path: "WikiSubmission/Kept")
  }

  /// What a signed-in reader read, which may hold more than a stranger sees (a private source in
  /// a topic): apart from the rest, a folder to each account, never given to a guest or to another
  /// account, and removed at sign-out.
  private static var accountFolder: URL { folder.appending(path: "Account") }

  /// Whose private copies are read and written now: the signed-in account and a count raised each
  /// time that changes. A read takes the owner as it starts, and its answer is kept, or shown,
  /// only while the owner is still the same, so a fetch that lands after a sign-out or a switch of
  /// account never writes the last account's answer back, nor hands it to the next.
  struct Owner: Equatable, Sendable {
    let id: String?
    let generation: Int
  }

  private static let current = OSAllocatedUnfairLock(initialState: Owner(id: nil, generation: 0))

  /// The owner now.
  static var owner: Owner { current.withLock { $0 } }

  /// Says who is signed in, or nobody; the session calls it on every change of its user. The same
  /// account again (a token refreshed) changes nothing.
  static func own(_ id: UUID?) {
    let id = id?.uuidString.lowercased()
    current.withLock { owner in
      if owner.id != id { owner = Owner(id: id, generation: owner.generation + 1) }
    }
  }

  /// A read whose owner changed while it ran: its answer was the last account's.
  struct OwnerChanged: Error {}

  /// A copy not read or written again in this long is removed (`prune`), so a root looked up once
  /// does not stay for the life of the install.
  static let life: TimeInterval = 60 * 24 * 60 * 60

  /// Where `name`'s copy is kept. A name carries what was asked for (a root's letters, a slug), so
  /// anything but letters, digits, `-` and `_` is escaped.
  static func file(_ name: String, account: Bool = false) -> URL {
    // With nobody signed in a private copy has no folder; the address given is one nothing writes.
    file(name, owner: account ? owner : nil) ?? accountFolder.appending(path: "nobody").appending(path: "\(name).json")
  }

  /// Where `name`'s copy is kept for `owner`, or the shared folder with none; nil for a private
  /// copy with nobody signed in, which has nowhere to be kept.
  private static func file(_ name: String, owner: Owner?) -> URL? {
    let safe = name.addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(CharacterSet(charactersIn: "-_"))) ?? name
    guard let owner else { return folder.appending(path: "\(safe).json") }
    guard let id = owner.id else { return nil }
    return accountFolder.appending(path: id).appending(path: "\(safe).json")
  }

  /// `fetch`'s answer decoded, kept under `name`; when the fetch fails, the copy kept last, or the
  /// failure where there is none. With no connection the copy answers without asking.
  static func read<T: Decodable & Sendable>(
    _ type: T.Type, _ name: String, account: Bool = false, _ fetch: @Sendable () async throws -> Data
  ) async throws -> T {
    let reader = account ? owner : nil
    let file = file(name, owner: reader)
    if await !Connection.isOnline, let file, let value = copy(T.self, at: file) { return value }
    do {
      return try keep(T.self, try await fetch(), name, account: account, for: reader)
    } catch let changed as OwnerChanged {
      throw changed
    } catch {
      guard let file, reader == nil || reader == owner, let value = copy(T.self, at: file) else { throw error }
      return value
    }
  }

  /// `data` decoded and kept under `name`, for a read that answers its own failure (the account's
  /// profile, whose sync says when it missed) and so keeps the copy without `read`.
  /// A private copy is kept for `reader`, the owner its read began with (the owner now, when it is
  /// not given), and refused with `OwnerChanged` once someone else is signed in.
  @discardableResult
  static func keep<T: Decodable>(
    _ type: T.Type, _ data: Data, _ name: String, account: Bool = false, for reader: Owner? = nil
  ) throws -> T {
    let reader = account ? (reader ?? owner) : nil
    if let reader, reader != owner { throw OwnerChanged() }
    let value = try decoder.decode(T.self, from: data)
    // A private answer with nobody signed in is given back but kept nowhere.
    guard let file = file(name, owner: reader) else { return value }
    try? FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
    // A copy of the server's, so it stays out of the phone's backups, with all beneath it.
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    var kept = folder
    try? kept.setResourceValues(values)
    try? data.write(to: file, options: .atomic)
    return value
  }

  /// The server's JSON as the client reads it: a date as Postgres writes it, with or without
  /// fractional seconds.
  private static let decoder: JSONDecoder = {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .custom { from in
      let text = try from.singleValueContainer().decode(String.self)
      guard let date = ISO8601DateFormatter.parse(text) else {
        throw DecodingError.dataCorrupted(.init(codingPath: from.codingPath, debugDescription: "Not a date: \(text)"))
      }
      return date
    }
    return decoder
  }()

  /// The copy kept last under `name`, read from the phone alone, without asking the server: for a
  /// screen that shows what it held at once while `read` brings the newest.
  static func held<T: Decodable>(_ type: T.Type, _ name: String, account: Bool = false) -> T? {
    guard let file = file(name, owner: account ? owner : nil) else { return nil }
    return copy(T.self, at: file)
  }

  private static func copy<T: Decodable>(_ type: T.Type, at file: URL) -> T? {
    guard let data = try? Data(contentsOf: file) else { return nil }
    return try? decoder.decode(T.self, from: data)
  }

  /// Removes what was kept for whoever was signed in, as they sign out: every account's folder,
  /// since a phone keeps one account's at a time.
  static func forgetAccount() {
    try? FileManager.default.removeItem(at: accountFolder)
  }

  /// Removes the copies not written in `life`, at launch. A copy read with a connection is
  /// written again, so only what is no longer opened goes.
  static func prune(now: Date = .now) {
    // A private copy kept by a build before the account folders names no account: it could be
    // anyone's, so it goes.
    let unowned = (try? FileManager.default.contentsOfDirectory(
      at: accountFolder, includingPropertiesForKeys: [.isRegularFileKey]
    )) ?? []
    for file in unowned where (try? file.resourceValues(forKeys: [.isRegularFileKey]))?.isRegularFile == true {
      try? FileManager.default.removeItem(at: file)
    }
    let accounts = (try? FileManager.default.contentsOfDirectory(
      at: accountFolder, includingPropertiesForKeys: [.isDirectoryKey]
    )) ?? []
    for folder in [folder] + accounts {
      let files = (try? FileManager.default.contentsOfDirectory(
        at: folder, includingPropertiesForKeys: [.contentModificationDateKey, .isRegularFileKey]
      )) ?? []
      for file in files {
        guard let values = try? file.resourceValues(forKeys: [.contentModificationDateKey, .isRegularFileKey]),
          values.isRegularFile == true, let written = values.contentModificationDate,
          now.timeIntervalSince(written) > life
        else { continue }
        try? FileManager.default.removeItem(at: file)
      }
    }
  }
}
