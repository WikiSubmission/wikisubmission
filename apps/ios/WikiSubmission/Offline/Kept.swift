import Foundation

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
  /// a topic): apart from the rest, never given to a guest, and removed at sign-out.
  private static var accountFolder: URL { folder.appending(path: "Account") }

  /// A copy not read or written again in this long is removed (`prune`), so a root looked up once
  /// does not stay for the life of the install.
  static let life: TimeInterval = 60 * 24 * 60 * 60

  /// Where `name`'s copy is kept. A name carries what was asked for (a root's letters, a slug), so
  /// anything but letters, digits, `-` and `_` is escaped.
  static func file(_ name: String, account: Bool = false) -> URL {
    let safe = name.addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(CharacterSet(charactersIn: "-_"))) ?? name
    return (account ? accountFolder : folder).appending(path: "\(safe).json")
  }

  /// `fetch`'s answer decoded, kept under `name`; when the fetch fails, the copy kept last, or the
  /// failure where there is none. With no connection the copy answers without asking.
  static func read<T: Decodable & Sendable>(
    _ type: T.Type, _ name: String, account: Bool = false, _ fetch: @Sendable () async throws -> Data
  ) async throws -> T {
    let file = file(name, account: account)
    if await !Connection.isOnline, let value = copy(T.self, at: file) { return value }
    do {
      return try keep(T.self, try await fetch(), name, account: account)
    } catch {
      guard let value = copy(T.self, at: file) else { throw error }
      return value
    }
  }

  /// `data` decoded and kept under `name`, for a read that answers its own failure (the account's
  /// profile, whose sync says when it missed) and so keeps the copy without `read`.
  @discardableResult
  static func keep<T: Decodable>(_ type: T.Type, _ data: Data, _ name: String, account: Bool = false) throws -> T {
    let file = file(name, account: account)
    let value = try decoder.decode(T.self, from: data)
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
    copy(T.self, at: file(name, account: account))
  }

  private static func copy<T: Decodable>(_ type: T.Type, at file: URL) -> T? {
    guard let data = try? Data(contentsOf: file) else { return nil }
    return try? decoder.decode(T.self, from: data)
  }

  /// Removes what was kept for whoever was signed in, as they sign out.
  static func forgetAccount() {
    try? FileManager.default.removeItem(at: accountFolder)
  }

  /// Removes the copies not written in `life`, at launch. A copy read with a connection is
  /// written again, so only what is no longer opened goes.
  static func prune(now: Date = .now) {
    for folder in [folder, accountFolder] {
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
