import Foundation
import SQLite3

/// The phone's copy of the content the packs carry (docs/Features/offline.md): one SQLite file in
/// Application Support, the packs' tables under their own names, with no type declared on a
/// column, as SQLite allows, since a pack names its columns and the rows carry their values. A
/// column whose values are true or false, or a JSON array or object, is noted at import
/// (`pack_columns`), so a read gives back what the server sent. Two connections over one file in
/// WAL mode: `reader` for the screens and `writer` for imports, so a pack coming in never holds a
/// screen up, and a swap is one transaction the reader sees whole or not at all.
actor ContentDatabase {
  static let reader = ContentDatabase()
  static let writer = ContentDatabase()

  static var fileURL: URL {
    URL.applicationSupportDirectory.appending(path: "WikiSubmission/content.sqlite")
  }

  /// A value as SQLite holds it, and as a read gives it back.
  enum Value: Sendable, Hashable {
    case null, integer(Int64), real(Double), text(String)
  }

  /// What a column's values are where the server's are more than a SQLite value.
  enum Kind: String, Sendable { case bool, json }

  struct Failure: Error, CustomStringConvertible {
    let description: String
  }

  /// The file this connection opens: the app's own unless another is named, as Quran Study's
  /// copy and a test's are.
  private let url: URL
  private var db: OpaquePointer?
  /// Each table's columns that hold true or false, or JSON, read once a table is asked for.
  private var kinds: [String: [String: Kind]] = [:]

  init(at url: URL = ContentDatabase.fileURL) {
    self.url = url
  }

  private func open() throws -> OpaquePointer {
    if let db { return db }
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    var handle: OpaquePointer?
    let flags = SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_NOMUTEX
    guard sqlite3_open_v2(url.path, &handle, flags, nil) == SQLITE_OK, let handle else {
      throw Failure(description: "content database: could not open")
    }
    db = handle
    sqlite3_busy_timeout(handle, 5000)
    try exec("pragma journal_mode = wal")
    try exec("pragma synchronous = normal")
    try exec("create table if not exists packs (id text primary key, version text not null, imported_at text not null)")
    try exec("create table if not exists pack_columns (table_name text not null, column_name text not null, kind text not null, primary key (table_name, column_name))")
    Self.excludeFromBackup(url)
    return handle
  }

  /// The copy is the server's and comes down again at will, so it stays out of the phone's
  /// backups: the file and its write-ahead log and index, which SQLite makes as it opens.
  private static func excludeFromBackup(_ file: URL) {
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    for suffix in ["", "-wal", "-shm"] {
      var url = URL(fileURLWithPath: file.path + suffix)
      try? url.setResourceValues(values)
    }
  }

  private func message() -> String {
    db.flatMap { sqlite3_errmsg($0) }.map { String(cString: $0) } ?? "unknown"
  }

  /// Runs statements with nothing to bind or read.
  func exec(_ sql: String) throws {
    let handle = try open()
    guard sqlite3_exec(handle, sql, nil, nil, nil) == SQLITE_OK else {
      throw Failure(description: "content database: \(message()) in \(sql.prefix(120))")
    }
  }

  private static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

  private func prepare(_ sql: String, _ arguments: [Value]) throws -> OpaquePointer {
    let handle = try open()
    var statement: OpaquePointer?
    guard sqlite3_prepare_v2(handle, sql, -1, &statement, nil) == SQLITE_OK, let statement else {
      throw Failure(description: "content database: \(message()) in \(sql.prefix(120))")
    }
    for (index, value) in arguments.enumerated() {
      bind(statement, Int32(index + 1), value)
    }
    return statement
  }

  private func bind(_ statement: OpaquePointer, _ index: Int32, _ value: Value) {
    switch value {
    case .null: sqlite3_bind_null(statement, index)
    case .integer(let v): sqlite3_bind_int64(statement, index, v)
    case .real(let v): sqlite3_bind_double(statement, index, v)
    case .text(let v): sqlite3_bind_text(statement, index, v, -1, Self.transient)
    }
  }

  private func column(_ statement: OpaquePointer, _ index: Int32) -> Value {
    switch sqlite3_column_type(statement, index) {
    case SQLITE_INTEGER: .integer(sqlite3_column_int64(statement, index))
    case SQLITE_FLOAT: .real(sqlite3_column_double(statement, index))
    case SQLITE_TEXT: .text(String(cString: sqlite3_column_text(statement, index)))
    default: .null
    }
  }

  /// Rows as they are held, by column name.
  func rows(_ sql: String, _ arguments: [Value] = []) throws -> [[String: Value]] {
    let statement = try prepare(sql, arguments)
    defer { sqlite3_finalize(statement) }
    let count = sqlite3_column_count(statement)
    let names = (0..<count).map { String(cString: sqlite3_column_name(statement, $0)) }
    var out: [[String: Value]] = []
    while true {
      let step = sqlite3_step(statement)
      if step == SQLITE_DONE { break }
      guard step == SQLITE_ROW else { throw Failure(description: "content database: \(message())") }
      var row: [String: Value] = [:]
      for i in 0..<count { row[names[Int(i)]] = column(statement, i) }
      out.append(row)
    }
    return out
  }

  /// Runs one statement with values bound, once for each set given, in one prepared statement.
  func run(_ sql: String, each sets: [[Value]]) throws {
    let statement = try prepare(sql, [])
    defer { sqlite3_finalize(statement) }
    for set in sets {
      sqlite3_reset(statement)
      sqlite3_clear_bindings(statement)
      for (index, value) in set.enumerated() { bind(statement, Int32(index + 1), value) }
      guard sqlite3_step(statement) == SQLITE_DONE else {
        throw Failure(description: "content database: \(message()) in \(sql.prefix(120))")
      }
    }
  }

  // MARK: Packs

  /// The version of each pack held.
  func versions() throws -> [String: String] {
    var out: [String: String] = [:]
    for row in try rows("select id, version from packs") {
      if case .text(let id) = row["id"], case .text(let version) = row["version"] { out[id] = version }
    }
    return out
  }

  /// The kinds noted for a table's columns, kept after the first ask until a pack replaces it.
  func kinds(of table: String) throws -> [String: Kind] {
    if let known = kinds[table] { return known }
    var found: [String: Kind] = [:]
    for row in try rows("select column_name, kind from pack_columns where table_name = ?", [.text(table)]) {
      if case .text(let column) = row["column_name"], case .text(let raw) = row["kind"], let kind = Kind(rawValue: raw) {
        found[column] = kind
      }
    }
    kinds[table] = found
    return found
  }

  /// Forgets what was read of the tables' columns, after an import replaced them.
  func forget() { kinds = [:] }

  /// A read decoded into `T`, the row given as the server's JSON would give it: a true or false
  /// column as a Boolean, a JSON column as its value. `table` names whose columns' kinds apply.
  func decode<T: Decodable & Sendable>(_ type: T.Type, table: String, _ sql: String, _ arguments: [Value] = []) throws -> [T] {
    let kinds = try kinds(of: table)
    let objects: [[String: Any]] = try rows(sql, arguments).map { row in
      var object: [String: Any] = [:]
      for (key, value) in row { object[key] = Self.json(value, kind: kinds[key]) }
      return object
    }
    let data = try JSONSerialization.data(withJSONObject: objects)
    return try JSONDecoder().decode([T].self, from: data)
  }

  static func json(_ value: Value, kind: Kind?) -> Any {
    switch (value, kind) {
    case (.null, _): NSNull()
    case (.integer(let v), .bool): v != 0
    case (.integer(let v), _): v
    case (.real(let v), _): v
    case (.text(let v), .json): (try? JSONSerialization.jsonObject(with: Data(v.utf8), options: [.fragmentsAllowed])) ?? NSNull()
    case (.text(let v), _): v
    }
  }
}

extension ContentDatabase.Value {
  var int: Int? {
    switch self {
    case .integer(let v): Int(v)
    case .real(let v): Int(v)
    case .text(let v): Int(v)
    case .null: nil
    }
  }

  var string: String? {
    switch self {
    case .text(let v): v
    case .integer(let v): String(v)
    case .real(let v): String(v)
    case .null: nil
    }
  }

  /// A JSON array of strings held as text, as `related` and `topics` are.
  var strings: [String]? {
    guard case .text(let v) = self, let parsed = try? JSONSerialization.jsonObject(with: Data(v.utf8)) as? [Any] else { return nil }
    return parsed.compactMap { $0 as? String }
  }
}
