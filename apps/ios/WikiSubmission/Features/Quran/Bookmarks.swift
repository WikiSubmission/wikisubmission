import Foundation
import Supabase

/// Bookmarks, one product-wide concept (`docs/Features/bookmarks.md`): a verse, a sura, an
/// appendix or a work of the Library, each by the site's own reference for it. The phone keeps
/// them (`LocalStore`); signed in they mirror the account's `bookmarks`, and each change goes
/// through at once (`set_bookmark`, `remove_bookmark`), so the site and the app hold one list.
///
/// A change the account has not taken yet (made as a guest, or signed in with no connection) is
/// pending: kept on the phone and sent at the next sync, a sign-in or a launch, so nothing made
/// here is lost and nothing removed on the site comes back. Signing out clears the phone's, since
/// they are the account's, as the browser's are cleared once they have gone up.
@MainActor
enum Bookmarks {
  typealias Kind = LocalStore.Bookmark.Kind

  static func has(_ kind: Kind, _ ref: String) -> Bool { LocalStore.shared.bookmark(kind, ref) != nil }

  /// Adds the bookmark, newest first, or takes it away. True when it was added.
  @discardableResult
  static func toggle(_ kind: Kind, _ ref: String, signedIn: Bool) -> Bool {
    if has(kind, ref) {
      remove(kind, ref, signedIn: signedIn)
      return false
    } else {
      guard LocalStore.Bookmark.isValid(kind, ref) else { return false }
      let bookmark = LocalStore.Bookmark(kind: kind, ref: ref, note: nil, createdAt: .now)
      LocalStore.shared.update { $0.bookmarks.insert(bookmark, at: 0) }
      pend(.add, kind, ref)
      if signedIn { send(.add, kind, ref) { db in await up(bookmark, db: db) } }
      return true
    }
  }

  static func remove(_ kind: Kind, _ ref: String, signedIn: Bool) {
    LocalStore.shared.update { $0.bookmarks.removeAll { $0.kind == kind && $0.ref == ref } }
    // A guest's add the account never took has nothing to remove there. Signed in, the removal
    // goes through even if the add was pending, after the add, which may be landing as this is
    // pressed: one bookmark's writes go in order (`writes`).
    guard signedIn else {
      settle(.add, kind, ref)
      return
    }
    pend(.remove, kind, ref)
    send(.remove, kind, ref) { db in await down(kind, ref, db: db) }
  }

  /// Changes one's note and tags, tidied as the table keeps them. Signed in it goes through at
  /// once, and is pending until the account takes it. A guest's add is pending already and
  /// carries them up.
  static func edit(_ kind: Kind, _ ref: String, note: String, tags: [String], signedIn: Bool) {
    let note = String(note.trimmingCharacters(in: .whitespacesAndNewlines).prefix(LocalStore.Bookmark.noteLimit))
    let tags = LocalStore.Bookmark.tidy(tags)
    var edited: LocalStore.Bookmark?
    LocalStore.shared.update { contents in
      guard let i = contents.bookmarks.firstIndex(where: { $0.kind == kind && $0.ref == ref }) else { return }
      contents.bookmarks[i].note = note.isEmpty ? nil : note
      contents.bookmarks[i].tags = tags
      edited = contents.bookmarks[i]
    }
    guard let edited, signedIn else { return }
    pend(.edit, kind, ref)
    send(.edit, kind, ref) { db in await up(edited, exact: true, db: db) }
  }

  /// The phone's bookmarks go, with what was pending: they were the account's.
  static func clear() {
    writes.cancelAll()
    LocalStore.shared.update { $0.bookmarks = [] }
    pending = []
  }

  // MARK: What the account has not taken yet

  /// An add carries a note and tags it has; an edit carries them as they are, none included.
  enum Change: String, Codable { case add, remove, edit }

  struct Pending: Codable, Hashable {
    let change: Change
    let kind: Kind
    let ref: String
  }

  private static let pendingKey = Preferences.Key.bookmarksPending

  static var pending: Set<Pending> {
    get {
      guard let data = UserDefaults.standard.data(forKey: pendingKey) else { return [] }
      return (try? JSONDecoder().decode(Set<Pending>.self, from: data)) ?? []
    }
    set { UserDefaults.standard.set(try? JSONEncoder().encode(newValue), forKey: pendingKey) }
  }

  /// Marks a change as waiting for the account; the opposite change waiting is dropped, and a
  /// removal drops an edit too.
  static func pend(_ change: Change, _ kind: Kind, _ ref: String) {
    var set = pending
    let undone: [Change] = change == .remove ? [.add, .edit] : [.remove]
    for other in undone { set.remove(Pending(change: other, kind: kind, ref: ref)) }
    set.insert(Pending(change: change, kind: kind, ref: ref))
    pending = set
  }

  /// One bookmark, the queue its writes go on.
  private struct Target: Hashable {
    let kind: Kind
    let ref: String
  }

  /// Each bookmark's writes in order, each settling its pending mark only while it is the newest
  /// of its kind: an add then a quick removal, or two quick edits, cannot land out of order or
  /// clear a newer change that has not gone through.
  private static let writes = SerialWrites<Target, Pending>()

  /// Sends a change after the bookmark's earlier ones and settles it when it went through and is
  /// still the newest. A sync's `retry` of one already pending makes no new revision.
  @discardableResult
  private static func send(
    _ change: Change, _ kind: Kind, _ ref: String, retry: Bool = false,
    _ request: @escaping @MainActor (PostgrestClient) async -> Bool
  ) -> Task<Void, Never> {
    let account = Backend.client.auth.currentUser?.id
    return writes.run(
      on: Target(kind: kind, ref: ref), mark: Pending(change: change, kind: kind, ref: ref),
      newRevision: !retry, {
        guard let account, Backend.client.auth.currentUser?.id == account else { return false }
        guard let session = try? await Backend.client.auth.session,
              session.user.id == account, !Task.isCancelled else { return false }
        let db = PostgrestClient(url: AppConfig.supabaseURL.appending(path: "rest/v1"),
          headers: ["apikey": AppConfig.supabaseAnonKey, "Authorization": "Bearer \(session.accessToken)"],
          logger: nil)
        return await request(db)
      }, settle: {
        guard Backend.client.auth.currentUser?.id == account else { return }
        settle(change, kind, ref)
      }
    )
  }

  private static func settle(_ change: Change, _ kind: Kind, _ ref: String) {
    var set = pending
    set.remove(Pending(change: change, kind: kind, ref: ref))
    pending = set
    settledWhileReading?.insert(Pending(change: change, kind: kind, ref: ref))
  }

  /// The changes the account took while its list was being read, nil while none is: the read may
  /// have begun before they landed, so the merge holds them as still pending rather than let the
  /// older list undo them on the phone until the next sync.
  private static var settledWhileReading: Set<Pending>?

  // MARK: The account's list

  /// A row of the account's `bookmarks`, as the site reads it.
  private struct Row: Decodable {
    let kind: String
    let ref: String
    let note: String
    let tags: [String]?
    let createdAt: String

    enum CodingKeys: String, CodingKey {
      case kind, ref, note, tags
      case createdAt = "created_at"
    }
  }

  /// Each upload can suspend long enough for another bookmark to change or settle.
  static func retry(
    _ changes: [Pending], waiting: () -> Set<Pending>, lookup: (Kind, String) -> LocalStore.Bookmark?,
    write: (Pending, LocalStore.Bookmark?) async throws -> Void
  ) async rethrows {
    for change in changes where waiting().contains(change) {
      try await write(change, lookup(change.kind, change.ref))
    }
  }

  /// The account's bookmarks and the phone's as one list: what is pending goes up first, each
  /// add with the date it was kept, then the account's list stands, with any add it still has
  /// not taken kept on the phone for the next time, and an edit it has not taken standing over its
  /// row. Returns how many there are.
  static func sync(user: UUID) async throws -> Int {
    try await retry(Array(pending), waiting: { pending }, lookup: { LocalStore.shared.bookmark($0, $1) }) { change, current in
      guard Backend.client.auth.currentUser?.id == user, !Task.isCancelled else { throw CancellationError() }
      switch change.change {
      case .add, .edit:
        guard let bookmark = current else {
          settle(change.change, change.kind, change.ref)
          return
        }
        await send(change.change, change.kind, change.ref, retry: true) { db in
          await up(bookmark, exact: change.change == .edit, db: db)
        }.value
      case .remove:
        await send(.remove, change.kind, change.ref, retry: true) { db in await down(change.kind, change.ref, db: db) }.value
      }
    }
    settledWhileReading = []
    defer { settledWhileReading = nil }
    var rows: [Row] = []
    while true {
      guard Backend.client.auth.currentUser?.id == user else { throw CancellationError() }
      let page: [Row] = try await Backend.client.from("bookmarks")
        .select("kind, ref, note, tags, created_at")
        .eq("user_id", value: user)
        .order("created_at", ascending: false).order("kind").order("ref")
        .range(from: rows.count, to: rows.count + 999)
        .execute().value
      rows.append(contentsOf: page)
      if page.count < 1000 { break }
    }
    guard Backend.client.auth.currentUser?.id == user else { throw CancellationError() }
    var list = rows.compactMap { row -> LocalStore.Bookmark? in
      guard let kind = Kind(rawValue: row.kind) else { return nil }
      return LocalStore.Bookmark(
        kind: kind, ref: row.ref, note: row.note.isEmpty ? nil : row.note,
        tags: LocalStore.Bookmark.tidy(row.tags ?? []), createdAt: ISO8601DateFormatter.parse(row.createdAt) ?? .now
      )
    }
    let still = pending.union(settledWhileReading ?? [])
    for change in still where change.change == .remove {
      list.removeAll { $0.kind == change.kind && $0.ref == change.ref }
    }
    // Read again: a bookmark made or changed while the account was read is on the phone.
    // One the account lacks is added back only if its add is pending, so a removal on
    // the site of one edited here still stands.
    for bookmark in LocalStore.shared.contents.bookmarks {
      let added = still.contains(Pending(change: .add, kind: bookmark.kind, ref: bookmark.ref))
      let edited = still.contains(Pending(change: .edit, kind: bookmark.kind, ref: bookmark.ref))
      if let i = list.firstIndex(where: { $0.kind == bookmark.kind && $0.ref == bookmark.ref }) {
        if edited { list[i] = bookmark }
      } else if added {
        list.append(bookmark)
      }
    }
    list.sort { $0.createdAt > $1.createdAt }
    LocalStore.shared.update { $0.bookmarks = list }
    return list.count
  }

  /// Sends a bookmark. `exact` sends its note and tags as they are, none included, as an edit
  /// does (`set_bookmark`); otherwise only those it has, and joined to what the account holds
  /// (`import_bookmark`), so an add merged up, a guest's at a sign-in among them, never clears or
  /// replaces a note written elsewhere.
  private static func up(_ bookmark: LocalStore.Bookmark, exact: Bool = false, db: PostgrestClient) async -> Bool {
    var params: [String: AnyJSON] = [
      "p_kind": .string(bookmark.kind.rawValue),
      "p_ref": .string(bookmark.ref),
      "p_created_at": .string(ISO8601DateFormatter().string(from: bookmark.createdAt)),
    ]
    if let note = bookmark.note ?? (exact ? "" : nil) {
      params["p_note"] = .string(String(note.prefix(LocalStore.Bookmark.noteLimit)))
    }
    if exact || !bookmark.tags.isEmpty { params["p_tags"] = .array(bookmark.tags.map(AnyJSON.string)) }
    do {
      _ = try await db.rpc(exact ? "set_bookmark" : "import_bookmark", params: params).execute()
      return true
    } catch {
      return false
    }
  }

  private static func down(_ kind: Kind, _ ref: String, db: PostgrestClient) async -> Bool {
    do {
      _ = try await db.rpc(
        "remove_bookmark", params: ["p_kind": AnyJSON.string(kind.rawValue), "p_ref": AnyJSON.string(ref)]
      ).execute()
      return true
    } catch {
      return false
    }
  }
}
