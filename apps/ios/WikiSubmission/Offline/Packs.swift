import Foundation
import Observation

/// Keeps the phone's copy of the packs current (docs/Features/offline.md). At launch and each
/// time the app comes to the front, at most once in `interval` after a check that took every pack
/// it needed, it reads the manifest (`GET <site>/api/packs`), and fetches and imports each pack
/// whose version differs from the one held, in the contract's order (`PACK_IDS`), so the Quran is
/// readable first. A reader who turns to what a pack carries is checked for at once, whatever the
/// interval (`engaged`). It runs in the background and never holds a screen: a screen reads
/// whatever the store holds, and the network while a pack is not held yet.
enum Packs {
  /// Every pack, in the order the contract takes them: the Quran first, the Library's text last.
  static let ids = ["quran", "library", "communities", "community-reference", "library-text"]
  /// The manifest's and a pack's format this app reads (`PACK_FORMAT`); a newer one waits for an
  /// update of the app.
  static let format = 2
  /// The tables each pack carries (`PACK_TABLES`): a pack that names another, repeats one or
  /// leaves one out is refused whole.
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
  /// The least time between two complete checks made in passing, as the app comes to the front; a
  /// check that missed a pack runs again on the next coming to the front. The manifest is a few
  /// hundred bytes that the site keeps a minute, and only a pack whose version changed is fetched,
  /// so a check is cheap: three hours between them had kept a community added on the site out of
  /// the app for hours, restarts or not, and ten minutes still kept an edit back for longer than
  /// one takes to look for it.
  static let interval: TimeInterval = 2 * 60
  /// Posted on the main actor with the pack's id as its object once a newer copy of it is held,
  /// so a screen showing what it carries reads it again rather than keeping what it first read.
  static let changed = Notification.Name("ws.packs.changed")
  private static let checkedKey = Preferences.Key.packsChecked

  @MainActor private static var running = false
  /// The check last started, so a pull to refresh can wait for one under way.
  @MainActor private static var check: Task<Bool, Never>?

  /// Starts a check in the background unless one is running or the last complete one is recent.
  /// `now` asks whatever the interval, as a connection returning does: a pack that waited for
  /// Wi-Fi comes as soon as there is one.
  @MainActor
  static func refresh(now: Bool = false) {
    guard !running else { return }
    if !now, let last = UserDefaults.standard.object(forKey: checkedKey) as? Date, Date.now.timeIntervalSince(last) < interval { return }
    running = true
    check = Task.detached(priority: .utility) {
      let complete = await sync()
      await MainActor.run {
        running = false
        if complete { UserDefaults.standard.set(Date.now, forKey: checkedKey) }
      }
      return complete
    }
  }

  /// A check as the reader turns to what a pack carries: one of its screens comes into view, or
  /// its row on Explore is worked. It asks whatever the interval, since the person looking is the
  /// one an edit should reach without a pull, and the interval then counts from this check, so
  /// the checks made in passing wait their time from here.
  @MainActor
  static func engaged() {
    refresh(now: true)
  }

  /// A check now, whatever the interval, for a pull to refresh: done once it has taken what
  /// changed, so the screen reads the new copy as it reloads. A check already running is waited
  /// for rather than passed over, which had let the pull end with nothing read.
  /// `anyNetwork` takes the Library's text on cellular too, where the reader asked for it, so it
  /// checks again after a running one, which may have put that text off.
  @MainActor
  static func refreshNow(anyNetwork: Bool = false) async {
    if running, let under = check {
      _ = await under.value
      guard anyNetwork else { return }
    }
    guard !running else { return }
    running = true
    let own = Task.detached(priority: .userInitiated) { await sync(anyNetwork: anyNetwork) }
    check = own
    let complete = await own.value
    running = false
    if complete { UserDefaults.standard.set(Date.now, forKey: checkedKey) }
  }

  private struct Manifest: Decodable {
    let format: Int
    let packs: [Entry]
  }

  private struct Entry: Decodable {
    let id: String
    let version: String
    /// Relative to the site, carrying the version, so its answer never changes.
    let path: String
  }

  /// The Library's text (about 15 MB) is taken only off cellular and outside Low Data Mode; a
  /// pack refused for the network's cost waits for the next check.
  private static let frugal: URLSession = {
    let configuration = URLSessionConfiguration.default
    configuration.allowsExpensiveNetworkAccess = false
    configuration.allowsConstrainedNetworkAccess = false
    return URLSession(configuration: configuration)
  }()

  /// One check: whether every pack is now current or was put off for the network's cost.
  static func sync(anyNetwork: Bool = false) async -> Bool {
    var request = URLRequest(url: AppConfig.siteURL.appending(path: "api/packs"))
    request.cachePolicy = .reloadIgnoringLocalCacheData
    guard let (data, response) = try? await URLSession.shared.data(for: request),
      (response as? HTTPURLResponse)?.statusCode == 200,
      let manifest = try? JSONDecoder().decode(Manifest.self, from: data),
      manifest.format == format
    else { return false }
    let held = (try? await ContentDatabase.writer.versions()) ?? [:]
    var complete = true
    for id in ids {
      // A manifest without a pack this app takes is not a check that took every pack.
      guard let entry = manifest.packs.first(where: { $0.id == id }) else {
        complete = false
        continue
      }
      guard held[id] != entry.version else {
        await PackStatus.shared.set(id, .held)
        continue
      }
      await PackStatus.shared.set(id, .fetching)
      do {
        try await take(entry, anyNetwork: anyNetwork)
        await PackStatus.shared.set(id, .held)
      } catch let error as URLError where error.networkUnavailableReason == .expensive || error.networkUnavailableReason == .constrained {
        await PackStatus.shared.set(id, .waiting)
        continue
      } catch {
        complete = false
        await PackStatus.shared.set(id, held[id] == nil ? .missing : .held)
      }
    }
    return complete
  }

  /// Fetches one pack to a file and imports it whole. The path must stay on the site: a manifest
  /// that names another host or scheme is refused.
  private static func take(_ entry: Entry, anyNetwork: Bool) async throws {
    guard let url = URL(string: entry.path, relativeTo: AppConfig.siteURL)?.absoluteURL,
      url.scheme == AppConfig.siteURL.scheme, url.host() == AppConfig.siteURL.host(), url.port == AppConfig.siteURL.port
    else { throw URLError(.badURL) }
    let session = entry.id == "library-text" && !anyNetwork ? frugal : URLSession.shared
    let (file, response) = try await session.download(from: url)
    defer { try? FileManager.default.removeItem(at: file) }
    guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
    try await ContentDatabase.writer.importPack(at: file, id: entry.id, version: entry.version)
    await ContentDatabase.reader.forget()
    let id = entry.id
    await MainActor.run { NotificationCenter.default.post(name: Packs.changed, object: id) }
  }
}

/// What the phone holds of each pack, for Settings to say before a screen fails for the lack of
/// it: held, coming now, put off for Wi-Fi, or not here yet. An older copy held while a newer one
/// could not be fetched reads as held, since the screens read it.
@MainActor @Observable
final class PackStatus {
  static let shared = PackStatus()

  enum State: Sendable {
    case held, fetching, waiting, missing
  }

  private(set) var states: [String: State] = [:]

  func set(_ id: String, _ state: State) {
    if states[id] != state { states[id] = state }
  }

  /// What the store holds, for the packs no check has spoken for since launch.
  func read() async {
    let held = (try? await ContentDatabase.reader.versions()) ?? [:]
    for id in Packs.ids where states[id] == nil || states[id] == .missing || states[id] == .held {
      set(id, held[id] == nil ? .missing : .held)
    }
  }

  /// One answer for several packs shown as one (the communities and their reference): the one
  /// furthest from held.
  func state(of ids: [String]) -> State {
    let all = ids.map { states[$0] ?? .missing }
    for worst in [State.missing, .waiting, .fetching] where all.contains(worst) { return worst }
    return .held
  }
}

extension ContentDatabase {
  /// The answer read from the phone's copy where `pack` is held, else nil: on a first launch
  /// before the sync has taken it, or where the read fails, so the caller asks the network.
  static func local<T: Sendable>(_ pack: String, _ read: @Sendable (ContentDatabase) async throws -> T) async -> T? {
    guard await holds(pack) else { return nil }
    return try? await read(reader)
  }

  /// A read answered by the store or the network. The store answers first where `pack` is held;
  /// with `networkFirst` (a signed-in reader of the Library, who may see a private source the
  /// pack leaves out) the network answers first and the store only when it cannot.
  static func read<T: Sendable>(
    _ pack: String, networkFirst: Bool = false,
    store: @Sendable (ContentDatabase) async throws -> T, network: @escaping @Sendable () async throws -> T
  ) async throws -> T {
    // With no connection the store answers first whoever asks, rather than after a request fails.
    let offline = await !Connection.isOnline
    if !networkFirst || offline, let held = await local(pack, store) { return held }
    do {
      // A request that never answers never fails either: the Library, read network first while
      // signed in, sat on its loading star with the processor idle and nothing on the wire. So
      // where the store can answer, the network is waited on for `patience` and no longer.
      if networkFirst, await holds(pack) {
        if let answered = try await answer(within: patience, network) { return answered }
        if let held = await local(pack, store) { return held }
      }
      return try await network()
    } catch {
      if networkFirst, let held = await local(pack, store) { return held }
      throw error
    }
  }

  /// How long a network-first read waits before the store answers in its place.
  static let patience: Double = 6

  /// `work`'s answer, or nil once `seconds` pass without one, when the work is cancelled. It
  /// returns then whether or not the work heeds the cancel, since a request held up inside a
  /// client (a token refresh) may not.
  static func answer<T: Sendable>(
    within seconds: Double, _ work: @escaping @Sendable () async throws -> T
  ) async throws -> T? {
    let once = Once<T?>()
    return try await withCheckedThrowingContinuation { continuation in
      once.hold(continuation)
      let job = Task {
        do { once.resume(.success(try await work())) } catch { once.resume(.failure(error)) }
      }
      Task {
        try? await Task.sleep(for: .seconds(seconds))
        job.cancel()
        once.resume(.success(nil))
      }
    }
  }

  /// Whether the phone holds a version of `pack`.
  static func holds(_ pack: String) async -> Bool {
    ((try? await reader.versions()) ?? [:])[pack] != nil
  }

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
    guard let expected = Packs.tables[id] else { throw Failure(description: "pack \(id): not a pack this app takes") }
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
      guard object["format"] as? Int == Packs.format, object["id"] as? String == id else {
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

/// A continuation resumed by whichever answer comes first, and the rest dropped.
private final class Once<T: Sendable>: @unchecked Sendable {
  private let lock = NSLock()
  private var continuation: CheckedContinuation<T, Error>?

  func hold(_ continuation: CheckedContinuation<T, Error>) {
    lock.withLock { self.continuation = continuation }
  }

  func resume(_ result: Result<T, Error>) {
    let waiting = lock.withLock {
      defer { continuation = nil }
      return continuation
    }
    waiting?.resume(with: result)
  }
}
