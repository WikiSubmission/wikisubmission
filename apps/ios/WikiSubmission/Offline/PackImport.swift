import Foundation

/// What a pack is held to, as the shared contract writes it (`PACK_FORMAT`, `PACK_TABLES` in
/// `packages/db/supabase/functions/_shared/contract/packs.ts`). This file and ContentDatabase.swift
/// are also compiled into Quran Study (`apps/study/StudyContent`), which keeps the `quran` pack
/// alone, so they name nothing of this app's: no address, no preference, no screen.
enum PackContract {
  /// The manifest's and a pack's format read here; a newer one waits for an update of the app.
  static let format = 2
  /// The tables each pack carries: a pack that names another, repeats one or leaves one out is
  /// refused whole.
  static let tables: [String: Set<String>] = [
    "quran": [
      "quran_chapters", "quran_verses", "quran_words", "quran_footnotes", "quran_subtitles",
      "quran_verse_notes", "quran_documents", "quran_document_blocks", "quran_reciters",
    ],
    "library": [
      "library_shelves", "library_catalog", "library_works", "library_resources", "library_topics",
      "library_work_topics", "library_counts", "library_topic_counts",
    ],
    "communities": ["communities", "community_meetups", "locations", "community_locations", "online_communities"],
    // The areas of the world and the kinds of gathering, a pack of their own: a table added to
    // `communities` would have an older build refuse the whole pack.
    "community-reference": ["community_areas", "community_meetup_kinds"],
    "library-text": ["library_text_parts"],
  ]
}

extension ContentDatabase {
  /// `?, ?, ?` for an `in` list of `count` values.
  static func marks(_ count: Int) -> String {
    Array(repeating: "?", count: max(count, 1)).joined(separator: ", ")
  }

  /// A name quoted for SQL.
  static func quoted(_ name: String) -> String {
    "\"\(name.replacingOccurrences(of: "\"", with: "\"\""))\""
  }

  /// Indexes for the reads the screens make, by table, made after a pack's tables are swapped in.
  private static let indexes: [String: [[String]]] = [
    "quran_verses": [["chapter_number", "verse_number"], ["verse_id"]],
    "quran_words": [["chapter_number", "verse_number"]],
    "quran_footnotes": [["chapter_number", "verse_number"]],
    "quran_subtitles": [["chapter_number", "verse_number"]],
    "quran_verse_notes": [["verse_id"]],
    "quran_document_blocks": [["document", "position"]],
    "library_catalog": [["shelf_id"], ["slug"]],
    "library_resources": [["work_id"]],
    "library_work_topics": [["work_id"]],
    "library_text_parts": [["work_id", "position"]],
    "community_meetups": [["community_id"]],
    "community_locations": [["community_id"]],
  ]

  /// Rows written at once.
  private static let batch = 500

  /// Imports a pack as it is sent (`packLines` in the contract), as `PackReader` reads and checks
  /// it: each table goes into a new copy (`<table>__new`) and replaces the old one, the columns'
  /// kinds and the version noted, all in one transaction, so a screen reads the pack before or
  /// after and never half of it. A pack the reader refuses, or one that stops short of its end,
  /// is rolled back and the phone keeps the version it held.
  func importPack(at file: URL, id: String, version: String) throws {
    let handle = try FileHandle(forReadingFrom: file)
    defer { try? handle.close() }
    var reader = try PackReader(id: id, version: version)
    var table: String?
    var columns: [String] = []
    var tables: [(name: String, columns: [String])] = []
    var kinds: [String: [String: Kind]] = [:]
    var pending: [[Value]] = []

    func flush() throws {
      guard let table, !pending.isEmpty else { return }
      let marks = Self.marks(columns.count)
      try run("insert into \(Self.quoted(table + "__new")) values (\(marks))", each: pending)
      pending.removeAll(keepingCapacity: true)
    }

    func take(_ event: PackReader.Event) throws {
      switch event {
      case .table(let name, let named):
        try flush()
        table = name
        columns = named
        tables.append((name, named))
        let fresh = Self.quoted(name + "__new")
        // A table with no rows is sent with no columns; it stands as an empty table, so a read of
        // it fails and that screen asks the network.
        let declared = named.isEmpty ? Self.quoted("_empty") : named.map(Self.quoted).joined(separator: ", ")
        try exec("drop table if exists \(fresh)")
        try exec("create table \(fresh) (\(declared))")
      case .row(let row):
        guard let table else { return }
        var values: [Value] = []
        values.reserveCapacity(columns.count)
        for (column, cell) in zip(columns, row) {
          let (value, kind) = Self.value(cell)
          if let kind { kinds[table, default: [:]][column] = kind }
          values.append(value)
        }
        pending.append(values)
        if pending.count >= Self.batch { try flush() }
      }
    }

    try exec("begin immediate")
    do {
      while let chunk = try handle.read(upToCount: 1 << 20), !chunk.isEmpty {
        try reader.feed(chunk, take)
      }
      try reader.finish(take)
      try flush()
      for (name, named) in tables {
        try exec("drop table if exists \(Self.quoted(name))")
        try exec("alter table \(Self.quoted(name + "__new")) rename to \(Self.quoted(name))")
        for index in Self.indexes[name] ?? [] where index.allSatisfy(named.contains) {
          let indexName = Self.quoted("\(name)__\(index.joined(separator: "_"))")
          try exec("create index \(indexName) on \(Self.quoted(name)) (\(index.map(Self.quoted).joined(separator: ", ")))")
        }
      }
      try run("delete from pack_columns where table_name = ?", each: tables.map { [.text($0.name)] })
      try run(
        "insert into pack_columns (table_name, column_name, kind) values (?, ?, ?)",
        each: kinds.flatMap { table, columns in columns.map { [.text(table), .text($0.key), .text($0.value.rawValue)] } }
      )
      try run(
        "insert or replace into packs (id, version, imported_at) values (?, ?, ?)",
        each: [[.text(id), .text(version), .text(Date.now.formatted(.iso8601))]]
      )
      try exec("commit")
    } catch {
      try? exec("rollback")
      throw error
    }
    forget()
  }

  /// A value from a pack's JSON as SQLite keeps it, and its kind where it is more than that: a
  /// Boolean kept as 1 or 0, an array or an object kept as its JSON text.
  private static func value(_ any: Any) -> (Value, Kind?) {
    switch any {
    case is NSNull:
      return (.null, nil)
    case let text as String:
      return (.text(text), nil)
    case let number as NSNumber:
      if CFGetTypeID(number) == CFBooleanGetTypeID() { return (.integer(number.boolValue ? 1 : 0), .bool) }
      let type = String(cString: number.objCType)
      return type == "d" || type == "f" ? (.real(number.doubleValue), nil) : (.integer(number.int64Value), nil)
    default:
      let data = (try? JSONSerialization.data(withJSONObject: any, options: [.fragmentsAllowed])) ?? Data("null".utf8)
      return (.text(String(decoding: data, as: UTF8.self)), .json)
    }
  }
}

/// Reads a pack as it is sent (`packLines` in the contract) and holds it to the contract before a
/// row of it is kept: the header first, of this app's format and naming the pack and the version
/// the manifest named; each table one the pack carries, once, its columns each named once; each row
/// exactly as wide as its columns; then the end, whose count for each table is the rows read and
/// whose tables are every one the pack carries, and nothing after it. A line longer than
/// `maxLine` or a pack longer than `maxBytes` is refused rather than held. It touches no database,
/// so the checks are tested on their own.
struct PackReader {
  enum Event {
    case table(String, [String])
    case row([Any])
  }

  struct Failure: Error, CustomStringConvertible {
    let description: String
  }

  /// The longest line read: a row of the Library's text runs to tens of kilobytes.
  static let maxLine = 8 << 20
  /// The most a pack is read to, undone from its gzip: the Quran is under 100 MB.
  static let maxBytes = 200 << 20

  let id: String
  let version: String
  private let expected: Set<String>
  private var header = false
  private var ended = false
  private var seen: Set<String> = []
  private var table: String?
  private var width = 0
  private var counts: [String: Int] = [:]
  private var buffer = Data()
  private var read = 0

  init(id: String, version: String) throws {
    guard let expected = PackContract.tables[id] else { throw Failure(description: "pack \(id): not a pack this app takes") }
    self.id = id
    self.version = version
    self.expected = expected
  }

  /// Reads the whole lines in `chunk`, keeping the part of a line it ends in for the next.
  mutating func feed(_ chunk: Data, _ handle: (Event) throws -> Void) throws {
    read += chunk.count
    guard read <= Self.maxBytes else { throw fail("longer than \(Self.maxBytes) bytes") }
    buffer.append(chunk)
    var start = buffer.startIndex
    while let end = buffer[start...].firstIndex(of: 0x0A) {
      try line(buffer[start..<end], handle)
      start = end + 1
    }
    buffer = buffer.subdata(in: start..<buffer.endIndex)
    guard buffer.count <= Self.maxLine else { throw fail("a line longer than \(Self.maxLine) bytes") }
  }

  /// Reads what is left and holds the pack to its end.
  mutating func finish(_ handle: (Event) throws -> Void) throws {
    try line(buffer, handle)
    buffer = Data()
    guard header else { throw fail("empty") }
    guard ended else { throw fail("it stops before its end") }
  }

  private func fail(_ what: String) -> Failure {
    Failure(description: "pack \(id): \(what)")
  }

  private mutating func line(_ bytes: Data, _ handle: (Event) throws -> Void) throws {
    guard !bytes.isEmpty else { return }
    guard !ended else { throw fail("a line after its end") }
    let parsed: Any
    do {
      parsed = try JSONSerialization.jsonObject(with: bytes, options: [.fragmentsAllowed])
    } catch {
      throw fail("a line that is not JSON")
    }
    if let row = parsed as? [Any] {
      guard header, let table else { throw fail("a row before its table") }
      guard row.count == width else { throw fail("a row of \(table) \(row.count) wide, not \(width)") }
      counts[table, default: 0] += 1
      try handle(.row(row))
      return
    }
    guard let object = parsed as? [String: Any] else { throw fail("a line that is neither a row nor a heading") }
    guard header else {
      guard object["format"] as? Int == PackContract.format, object["id"] as? String == id else {
        throw fail("a header this app does not read")
      }
      guard object["version"] as? String == version else { throw fail("not the version the manifest named") }
      header = true
      return
    }
    if object["end"] as? Bool == true {
      guard let sent = object["tables"] as? [String: Int] else { throw fail("an end without its counts") }
      guard Set(sent.keys) == expected, seen == expected else { throw fail("not every table it carries") }
      for name in expected where sent[name] != counts[name, default: 0] {
        throw fail("\(name) sent \(counts[name, default: 0]) rows of \(sent[name] ?? 0)")
      }
      ended = true
      return
    }
    guard let name = object["table"] as? String, let named = object["columns"] as? [String] else {
      throw fail("a table line without its name or columns")
    }
    guard expected.contains(name) else { throw fail("a table it does not carry, \(name)") }
    guard !seen.contains(name) else { throw fail("\(name) twice") }
    guard Set(named).count == named.count else { throw fail("a column of \(name) named twice") }
    seen.insert(name)
    table = name
    width = named.count
    try handle(.table(name, named))
  }
}
