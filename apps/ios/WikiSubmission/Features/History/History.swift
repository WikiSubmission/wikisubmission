import Foundation
import Observation
import Supabase

/// What a visit is of, as `reading_history.kind` names it: a bookmark's kinds, and the
/// introduction, whose reference is its own name.
enum HistoryKind: String, Codable, Hashable, Sendable {
  case chapter, verse, appendix, introduction, work

  /// How long a thing stands on screen before it is a visit (docs/Features/history.md): only long
  /// enough to leave out a page passed through or opened by mistake, as a browser keeps every page
  /// opened. A verse's own sheet is opened on purpose, so it is sooner.
  var threshold: TimeInterval { self == .verse ? 2 : 3 }

  /// Whether a reference is one the table takes for this kind, its check's rule.
  func isValid(_ ref: String) -> Bool {
    switch self {
    case .chapter: LocalStore.Bookmark.isValid(.chapter, ref)
    case .verse: LocalStore.Bookmark.isValid(.verse, ref)
    case .appendix: LocalStore.Bookmark.isValid(.appendix, ref)
    case .work: LocalStore.Bookmark.isValid(.work, ref)
    case .introduction: ref == "introduction"
    }
  }
}

/// A look at one thing, as `reading_history` keeps it, with how long and how far as its facts,
/// under the id this phone made for it, so a send repeated or late is the same visit.
struct Visit: Codable, Hashable, Identifiable, Sendable {
  let id: UUID
  var kind: HistoryKind
  var ref: String
  var startedAt: Date
  var lastAt: Date
  /// Active seconds: only time on screen, in front, with the reader (`VisitTracker`).
  var seconds: Int
  /// How far, 0 to 1, where the thing has a measure.
  var progress: Double?
  /// Where the reader got to, to resume there: a sura's verse number, a work's "page:34" or "t:1234".
  var reached: String?
  /// Where it began, in the same terms: a sura's lowest verse seen, else the first place given.
  var began: String?
  var listened = false

  /// Past this, a visit reads as finished.
  static let finished = 0.95

  /// Whether the visit read its thing through: past `finished`, and for a sura, from its opening
  /// too (the first twentieth of its `verses`, at least the first verse), so a range read near the
  /// end that happens to reach the last verse is not taken for the whole sura. A sura without
  /// where it began, or without its count, is not finished.
  func isFinished(verses: Int?) -> Bool {
    guard (progress ?? 0) >= Self.finished else { return false }
    guard kind == .chapter else { return true }
    guard let verses, verses > 0, let from = began.flatMap(Int.init) else { return false }
    return from <= max(1, Int((Double(verses) * 0.05).rounded(.up)))
  }

  /// Takes a point reached: how far only ever grows, and where it got to follows the furthest.
  mutating func reach(progress next: Double?, reached place: String?) {
    if let place { began = Self.earlier(began, place) }
    if let next {
      let clamped = min(1, max(0, next))
      if clamped >= (progress ?? 0) {
        progress = clamped
        if let place { reached = place }
      }
    } else if progress == nil, let place {
      reached = place
    }
  }

  /// Where a visit began, of two: the lower of two verse numbers, as `record_reading` keeps it,
  /// else the first given.
  static func earlier(_ was: String?, _ next: String?) -> String? {
    if let was, let next, let a = Int(was), let b = Int(next) { return String(min(a, b)) }
    return was ?? next
  }

  /// The verses a sura's visit read, as the reader writes a passage: "2:12-40", or "2:12" for
  /// one; nil where it says nothing of them. The site's `verseRange`.
  var verseRange: String? {
    guard kind == .chapter else { return nil }
    let from = began.flatMap(Int.init)
    let to = reached.flatMap(Int.init)
    guard let first = from ?? to else { return nil }
    let last = max(from ?? 0, to ?? 0)
    return first == last ? "\(ref):\(first)" : "\(ref):\(first)-\(last)"
  }
}

/// A search the person ran, as `search_history` keeps it.
struct SearchEntry: Codable, Hashable, Identifiable, Sendable {
  let id: UUID
  var query: String
  /// Where it ran: a section's slug, or none for everything.
  var scope: String
  var searchedAt: Date
  /// The result opened from it, the site's own path.
  var opened: String?
}

/// The pure rules history keeps by, apart from the store, so they are tested on their own.
enum HistoryRules {
  /// Coming back to the same thing within this long of its last moment is the same visit.
  static let mergeWindow: TimeInterval = 30 * 60
  /// The same words run again within this long are the same search.
  static let searchWindow: TimeInterval = 2 * 60
  /// What a guest's device keeps, the latest first.
  static let guestVisits = 1000
  static let guestSearches = 300
  /// The visits kept to carry on, signed in or not.
  static let recentVisits = 30

  /// The visit a reading of `kind` and `ref` carries on: the latest of it, while its last moment
  /// is within the window.
  static func continuing(_ visits: [Visit], kind: HistoryKind, ref: String, at now: Date = .now) -> Visit? {
    visits
      .filter { $0.kind == kind && $0.ref == ref && now.timeIntervalSince($0.lastAt) <= mergeWindow }
      .max { $0.lastAt < $1.lastAt }
  }

  /// The search the words carry on: the latest with the same words (by case), within the window.
  static func continuing(_ searches: [SearchEntry], query: String, at now: Date = .now) -> SearchEntry? {
    searches
      .filter { $0.query.caseInsensitiveCompare(query) == .orderedSame && now.timeIntervalSince($0.searchedAt) <= searchWindow }
      .max { $0.searchedAt < $1.searchedAt }
  }

  /// The visit in its place by id, the latest first, no more than `cap`.
  static func upsert(_ visit: Visit, into list: [Visit], cap: Int) -> [Visit] {
    var next = list.filter { $0.id != visit.id }
    next.append(visit)
    next.sort { $0.lastAt > $1.lastAt }
    return Array(next.prefix(cap))
  }

  static func upsert(_ search: SearchEntry, into list: [SearchEntry], cap: Int) -> [SearchEntry] {
    var next = list.filter { $0.id != search.id }
    next.append(search)
    next.sort { $0.searchedAt > $1.searchedAt }
    return Array(next.prefix(cap))
  }
}

/// A stretch of time history gathers its rows under: the near days by name, then each month, as
/// the chats' history gathers them (`HistoryView`).
/// How long ago a thing in history was, as a row's trailing end says it (the site's `ago`):
/// "Just now" within the minute, "2m ago" within the hour, "1h ago" within the day, "Yesterday",
/// then the day ("Nov 8", with its year past this one).
enum RelativeTime {
  static func since(_ date: Date, now: Date = .now, calendar: Calendar = .current) -> String {
    let seconds = max(0, now.timeIntervalSince(date))
    if seconds < 60 { return String(localized: "Just now") }
    if seconds < 3600 { return String(localized: "\(Int(seconds / 60))m ago") }
    if calendar.isDate(date, inSameDayAs: now) { return String(localized: "\(Int(seconds / 3600))h ago") }
    if calendar.isDateInYesterday(date) { return String(localized: "Yesterday") }
    let sameYear = calendar.component(.year, from: date) == calendar.component(.year, from: now)
    return sameYear
      ? date.formatted(.dateTime.month(.abbreviated).day())
      : date.formatted(.dateTime.month(.abbreviated).day().year())
  }
}

enum HistoryPeriod: Hashable, Sendable {
  case today, yesterday, week, month
  case older(year: Int, month: Int)

  static func of(_ date: Date, now: Date = .now, calendar: Calendar = .current) -> HistoryPeriod {
    if calendar.isDate(date, inSameDayAs: now) { return .today }
    let days = calendar.dateComponents([.day], from: calendar.startOfDay(for: date), to: calendar.startOfDay(for: now)).day ?? 0
    if days == 1 { return .yesterday }
    if days <= 7 { return .week }
    if days <= 30 { return .month }
    let parts = calendar.dateComponents([.year, .month], from: date)
    return .older(year: parts.year ?? 0, month: parts.month ?? 0)
  }

  func title(now: Date = .now, calendar: Calendar = .current) -> String {
    switch self {
    case .today: return String(localized: "Today")
    case .yesterday: return String(localized: "Yesterday")
    case .week: return String(localized: "Previous 7 days")
    case .month: return String(localized: "Previous 30 days")
    case .older(let year, let month):
      let date = calendar.date(from: DateComponents(year: year, month: month)) ?? now
      // The year only where it is not this one.
      let sameYear = calendar.component(.year, from: now) == year
      return date.formatted(sameYear ? .dateTime.month(.wide) : .dateTime.month(.wide).year())
    }
  }

  /// Whether a row's time of day says more than its date: within the last day or so.
  var showsTime: Bool { self == .today || self == .yesterday }

  /// The items in their periods, in the order given (the latest first), each period once.
  static func gather<Item>(_ items: [Item], now: Date = .now, calendar: Calendar = .current, by date: (Item) -> Date) -> [HistoryGroup<Item>] {
    var order: [HistoryPeriod] = []
    var groups: [HistoryPeriod: [Item]] = [:]
    for item in items {
      let period = of(date(item), now: now, calendar: calendar)
      if groups[period] == nil { order.append(period) }
      groups[period, default: []].append(item)
    }
    return order.map { HistoryGroup(period: $0, items: groups[$0] ?? []) }
  }
}

/// A period's rows, as history lists them under its heading.
struct HistoryGroup<Item>: Identifiable {
  let period: HistoryPeriod
  let items: [Item]
  var id: HistoryPeriod { period }
}

/// History (docs/Features/history.md): the visits and searches the person has made, the
/// account's where there is one and the device's for a guest. A guest's are kept in a file of
/// their own beside the local store (written as a visit grows, which would otherwise rewrite the
/// bookmarks and redraw every screen reading the store); signed in, each goes straight to the
/// account, and one the account could not take yet waits in that file and goes with the next
/// send. Signing in sends a guest's up, each keeping its id and time, and clears them; signing
/// out clears the device's, the account's being the account's.
@MainActor @Observable
final class History {
  static let shared = History()

  /// What the history view and Search's Recent show, the latest first.
  private(set) var visits: [Visit] = []
  private(set) var searches: [SearchEntry] = []
  /// The account's latest chats, which Recent holds with the rest; none for a guest, whose chats
  /// are kept nowhere to read back. A pause leaves them, as they are the account's conversations.
  private(set) var chats: [Conversations.Row] = []
  /// Whether history is paused: the account's setting, or the device's for a guest.
  private(set) var paused = false
  /// Whether the account's history has been read since sign-in.
  private(set) var loaded = false
  var failure: String?
  @ObservationIgnored private var writing: Task<Void, Never>?
  @ObservationIgnored private var flushing = false
  @ObservationIgnored private var changes = 0
  /// Whether the history shown is a guest's, the device's alone.
  var isGuest: Bool { account == nil }

  /// What the device keeps: a guest's history, or what the account has not taken yet, and the
  /// latest visits to carry on.
  private struct Log: Codable {
    var visits: [Visit] = []
    var searches: [SearchEntry] = []
    var recent: [Visit] = []
    var paused = false
    /// Whether Search's recent searches, kept before history, have been taken in.
    var tookRecents = false
    var owner: UUID?
  }

  @ObservationIgnored private var log: Log
  @ObservationIgnored private var account: UUID?
  /// The search the results now on screen came from, which a result opened is kept with.
  @ObservationIgnored private var current: UUID?

  /// Set while the file is there but cannot be read yet (protected until the first unlock after a
  /// restart): nothing is saved over it until it reads, since the empty log would replace it.
  @ObservationIgnored private var unread = false

  private init() {
    switch Self.read() {
    case .kept(let kept): log = kept
    case .none: log = Log()
    case .locked:
      log = Log()
      unread = true
    }
    if !log.tookRecents {
      // The searches Search kept before history, as a guest's searches; a signed-in launch sends
      // them up with the rest.
      for entry in RecentSearches.takeAll() {
        let search = SearchEntry(id: UUID(), query: entry.query, scope: "", searchedAt: entry.at)
        log.searches = HistoryRules.upsert(search, into: log.searches, cap: HistoryRules.guestSearches)
      }
      log.tookRecents = true
      save()
    }
    visits = log.owner == nil ? log.visits : []
    searches = log.owner == nil ? log.searches : []
    paused = log.owner == nil ? log.paused : true
  }

  // MARK: The account

  /// Signed in (or a kept session at launch): what the device holds goes up, then the account's
  /// history comes down.
  func signedIn(user: UUID) async {
    guard account != user else { return }
    if let owner = log.owner, owner != user { log = Log(tookRecents: true) }
    log.owner = user
    visits = log.visits
    searches = log.searches
    paused = log.paused
    save()
    account = user
    loaded = false
    await refresh()
  }

  /// Signed out, or the app reset: the device's history goes, as the account's bookmarks do; the
  /// next person starts clean.
  func signedOut() {
    writing?.cancel()
    writing = nil
    failure = nil
    account = nil
    current = nil
    log = Log(tookRecents: true)
    save()
    visits = []
    searches = []
    chats = []
    paused = false
    loaded = false
  }

  /// The account's history read again, with what the device still holds for it over it; a
  /// guest's from the device.
  func refresh() async {
    guard let account else {
      visits = log.visits
      searches = log.searches
      paused = log.paused
      return
    }
    await retryPending()
    guard self.account == account else { return }
    let revision = changes
    async let readVisits = Self.accountVisits(account)
    async let readSearches = Self.accountSearches(account)
    async let readPaused = Self.accountPaused(account)
    let (v, s, p) = await (readVisits, readSearches, readPaused)
    guard self.account == account, changes == revision else { return }
    if let v {
      var list = v
      for visit in log.visits { list = HistoryRules.upsert(visit, into: list, cap: .max) }
      visits = list
    }
    if let s {
      var list = s
      for search in log.searches { list = HistoryRules.upsert(search, into: list, cap: .max) }
      searches = list
    }
    if let p { paused = p }
    loaded = true
    await refreshChats()
  }

  /// The account's latest chats read again, as a screen holding Recent is shown, so a chat just
  /// had leads it. A read that fails keeps those held.
  func refreshChats() async {
    guard let account else {
      chats = []
      return
    }
    guard let read = try? await Conversations.list(count: Self.chatsKept), self.account == account else { return }
    chats = read
  }

  /// A chat deleted from Recent: gone from the row at once, then from the account; where that
  /// fails the chats are read again, so the row says what the account still keeps.
  func delete(_ chat: Conversations.Row) {
    chats.removeAll { $0.id == chat.id }
    Task {
      do { try await Conversations.remove(chat.id) } catch { await refreshChats() }
    }
  }

  /// How many of the latest chats are held for Recent.
  private static let chatsKept = 8

  // MARK: Keeping

  /// The visit `VisitTracker` carries on for a reading of `kind` and `ref`, if one is recent.
  func continuing(_ kind: HistoryKind, _ ref: String) -> Visit? {
    HistoryRules.continuing(log.recent + visits, kind: kind, ref: ref)
  }

  /// Keeps a visit as it stands now: on the device for a guest, at the account when signed in.
  func record(_ visit: Visit) {
    guard !paused, visit.kind.isValid(visit.ref) else { return }
    AppActivity.shared.report(.reading)
    log.recent = HistoryRules.upsert(visit, into: log.recent, cap: HistoryRules.recentVisits)
    visits = HistoryRules.upsert(visit, into: visits, cap: account == nil ? HistoryRules.guestVisits : .max)
    guard let account else {
      log.visits = HistoryRules.upsert(visit, into: log.visits, cap: HistoryRules.guestVisits)
      save()
      return
    }
    log.visits = HistoryRules.upsert(visit, into: log.visits, cap: HistoryRules.guestVisits)
    save()
    enqueue { await self.send(visit, for: account) }
  }

  /// Keeps a search the person ran, of two characters or more; the same words within two minutes
  /// are the same search. It becomes the one a result opened is kept with.
  func recordSearch(_ text: String, scope: String) {
    let query = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !paused, query.count >= 2 else { return }
    AppActivity.shared.report(.search)
    if let same = HistoryRules.continuing(searches, query: query) {
      current = same.id
      return
    }
    // The table takes a section's slug, or none for everything.
    let kept = scope.wholeMatch(of: /[a-z-]{1,40}/) != nil && scope != "everything" ? scope : ""
    let search = SearchEntry(id: UUID(), query: String(query.prefix(200)), scope: kept, searchedAt: .now)
    current = search.id
    keep(search)
  }

  /// Keeps the result opened from the search on screen (`query`, its words), by its path on the
  /// site; nothing where those words are not the search last kept, as a suggestion taken while
  /// typing is not.
  func opened(_ path: String, from query: String) {
    guard !paused, let current, var search = searches.first(where: { $0.id == current }), search.opened == nil,
          search.query.caseInsensitiveCompare(query.trimmingCharacters(in: .whitespacesAndNewlines)) == .orderedSame,
          path.hasPrefix("/"), path.count <= 300 else { return }
    search.opened = path
    keep(search)
  }

  private func keep(_ search: SearchEntry) {
    searches = HistoryRules.upsert(search, into: searches, cap: account == nil ? HistoryRules.guestSearches : .max)
    guard let account else {
      log.searches = HistoryRules.upsert(search, into: log.searches, cap: HistoryRules.guestSearches)
      save()
      return
    }
    log.searches = HistoryRules.upsert(search, into: log.searches, cap: HistoryRules.guestSearches)
    save()
    enqueue { await self.send(search, for: account) }
  }

  // MARK: Forgetting and pausing

  enum Part: String { case reading, searches, all }

  /// Changes the server first. A refused or offline change leaves the visible copy intact.
  private func change(_ function: String, _ params: [String: AnyJSON], apply: @escaping @MainActor () -> Void) {
    guard let user = account else { changes += 1; apply(); return }
    enqueue {
      guard self.account == user else { return }
      do {
        try await Self.call(function, params, user: user)
        guard self.account == user, !Task.isCancelled else { return }
        self.changes += 1
        apply()
      } catch {
        guard self.account == user, !Task.isCancelled else { return }
        self.failure = String(localized: "Your change could not be saved. Try again when you are connected.")
      }
    }
  }

  func forget(_ visit: Visit) {
    change("forget_history_entry", ["p_what": .string("reading"), "p_id": .string(visit.id.uuidString)]) {
      self.visits.removeAll { $0.id == visit.id }
      self.log.visits.removeAll { $0.id == visit.id }
      self.log.recent.removeAll { $0.id == visit.id }
      VisitTracker.shared.restart()
      self.save()
    }
  }

  func forget(_ search: SearchEntry) {
    change("forget_history_entry", ["p_what": .string("searches"), "p_id": .string(search.id.uuidString)]) {
      self.searches.removeAll { $0.id == search.id }
      self.log.searches.removeAll { $0.id == search.id }
      if self.current == search.id { self.current = nil }
      self.save()
    }
  }

  func forget(_ part: Part, since: Date? = nil) {
    var params: [String: AnyJSON] = ["p_what": .string(part.rawValue)]
    if let since { params["p_since"] = .string(Self.stamp(since)) }
    change("forget_history", params) {
      let gone = { (date: Date) in since.map { date >= $0 } ?? true }
      if part != .searches {
        self.visits.removeAll { gone($0.lastAt) }
        self.log.visits.removeAll { gone($0.lastAt) }
        self.log.recent.removeAll { gone($0.lastAt) }
        VisitTracker.shared.restart()
        // The place the Quran room carries on from and the suras read lately go with the reading:
        // they are the latest of it, the trail a shared phone would show.
        UserDefaults.standard.removeObject(forKey: Preferences.Key.lastVerse)
        RecentReads.clear()
      }
      if part != .reading {
        self.searches.removeAll { gone($0.searchedAt) }
        self.log.searches.removeAll { gone($0.searchedAt) }
        self.current = nil
      }
      self.save()
    }
  }

  func setPaused(_ on: Bool) {
    change("set_preference", ["p_key": .string("history.paused"), "p_value": .bool(on)]) {
      self.paused = on
      self.log.paused = on
      if on { VisitTracker.shared.restart() }
      self.save()
    }
  }

  @discardableResult
  private func enqueue(_ work: @escaping @MainActor () async -> Void) -> Task<Void, Never> {
    let before = writing
    let user = account
    let task = Task { @MainActor in
      await before?.value
      guard !Task.isCancelled, self.account == user else { return }
      await work()
    }
    writing = task
    return task
  }

  /// Pending entries are retried when the app is active, without overlapping passes.
  func retryPending() async {
    guard account != nil, !flushing else { return }
    flushing = true
    defer { flushing = false }
    await enqueue { await self.flush() }.value
  }

  // MARK: Sending

  /// Sends what the device holds for the account: a guest's history at sign-in, or what an
  /// earlier send could not. Each sent, or refused by the account outright, leaves the device.
  private func flush() async {
    guard let account else { return }
    for visit in log.visits { await send(visit, for: account) }
    for search in log.searches { await send(search, for: account) }
  }

  private func send(_ visit: Visit, for user: UUID) async {
    guard account == user, !paused, visits.contains(where: { $0.id == visit.id }) else { return }
    var params: [String: AnyJSON] = [
      "p_id": .string(visit.id.uuidString),
      "p_kind": .string(visit.kind.rawValue),
      "p_ref": .string(visit.ref),
      "p_started_at": .string(Self.stamp(visit.startedAt)),
      "p_last_at": .string(Self.stamp(visit.lastAt)),
      "p_seconds": .integer(visit.seconds),
      "p_listened": .bool(visit.listened),
      "p_client": .string("ios"),
    ]
    if let progress = visit.progress { params["p_progress"] = .double(progress) }
    if let reached = visit.reached { params["p_reached"] = .string(String(reached.prefix(40))) }
    if let began = visit.began { params["p_began"] = .string(String(began.prefix(40))) }
    let sent = await Self.deliver("record_reading", params, user: user)
    guard account == user else { return }
    if sent {
      if log.visits.contains(where: { $0.id == visit.id }) {
        // Only the copy sent leaves: a later one of the same visit, grown since, waits its turn.
        log.visits.removeAll { $0 == visit }
        save()
      }
    } else {
      log.visits = HistoryRules.upsert(visit, into: log.visits, cap: HistoryRules.guestVisits)
      save()
    }
  }

  private func send(_ search: SearchEntry, for user: UUID) async {
    guard account == user, !paused, searches.contains(where: { $0.id == search.id }) else { return }
    var params: [String: AnyJSON] = [
      "p_id": .string(search.id.uuidString),
      "p_query": .string(search.query),
      "p_scope": .string(search.scope),
      "p_searched_at": .string(Self.stamp(search.searchedAt)),
      "p_client": .string("ios"),
    ]
    if let opened = search.opened { params["p_opened"] = .string(opened) }
    let sent = await Self.deliver("record_search", params, user: user)
    guard account == user else { return }
    if sent {
      if log.searches.contains(where: { $0.id == search.id }) {
        log.searches.removeAll { $0 == search }
        save()
      }
    } else {
      log.searches = HistoryRules.upsert(search, into: log.searches, cap: HistoryRules.guestSearches)
      save()
    }
  }

  /// Whether the account answered: taken, or refused outright (a reference it will never take,
  /// history paused there), either way nothing to send again. False only where it could not be
  /// reached, so the next send tries again.
  private static func deliver(_ function: String, _ params: [String: AnyJSON], user: UUID) async -> Bool {
    do {
      try await call(function, params, user: user)
      return true
    } catch let error as PostgrestError {
      // Only malformed data is final. Authentication and server failures keep the entry.
      return ["22023", "23514", "22P02"].contains(error.code ?? "")
    } catch {
      return false
    }
  }

  private static func call(_ function: String, _ params: [String: AnyJSON], user: UUID) async throws {
    let session = try await Backend.client.auth.session
    guard session.user.id == user, !Task.isCancelled else { throw CancellationError() }
    // The token belongs to this operation, even if the shared client's account changes later.
    let db = PostgrestClient(url: AppConfig.supabaseURL.appending(path: "rest/v1"),
      headers: ["apikey": AppConfig.supabaseAnonKey, "Authorization": "Bearer \(session.accessToken)"],
      logger: nil)
    _ = try await db.rpc(function, params: params).execute()
  }

  private static func stamp(_ date: Date) -> String { ISO8601DateFormatter().string(from: date) }

  // MARK: Reading the account's

  private struct VisitRow: Decodable {
    let id: UUID
    let kind: String
    let ref: String
    let startedAt: String
    let lastAt: String
    let seconds: Int
    let progress: Double?
    let reached: String?
    let began: String?
    let listened: Bool

    enum CodingKeys: String, CodingKey {
      case id, kind, ref, seconds, progress, reached, began, listened
      case startedAt = "started_at"
      case lastAt = "last_at"
    }
  }

  private struct SearchRow: Decodable {
    let id: UUID
    let query: String
    let scope: String
    let searchedAt: String
    let opened: String?

    enum CodingKeys: String, CodingKey {
      case id, query, scope, opened
      case searchedAt = "searched_at"
    }
  }

  private struct PreferenceRow: Decodable {
    let value: AnyJSON
  }

  /// The account's latest visits; nil when they cannot be read.
  private static func accountVisits(_ user: UUID) async -> [Visit]? {
    let rows: [VisitRow]? = try? await Backend.client.from("reading_history")
      .select("id, kind, ref, started_at, last_at, seconds, progress, reached, began, listened")
      .eq("user_id", value: user).order("last_at", ascending: false).limit(1000)
      .execute().value
    return rows?.compactMap { row in
      guard let kind = HistoryKind(rawValue: row.kind) else { return nil }
      let started = ISO8601DateFormatter.parse(row.startedAt) ?? .now
      return Visit(
        id: row.id, kind: kind, ref: row.ref, startedAt: started,
        lastAt: ISO8601DateFormatter.parse(row.lastAt) ?? started, seconds: row.seconds,
        progress: row.progress, reached: row.reached, began: row.began, listened: row.listened
      )
    }
  }

  private static func accountSearches(_ user: UUID) async -> [SearchEntry]? {
    let rows: [SearchRow]? = try? await Backend.client.from("search_history")
      .select("id, query, scope, searched_at, opened")
      .eq("user_id", value: user).order("searched_at", ascending: false).limit(500)
      .execute().value
    return rows?.map { row in
      SearchEntry(
        id: row.id, query: row.query, scope: row.scope,
        searchedAt: ISO8601DateFormatter.parse(row.searchedAt) ?? .now, opened: row.opened
      )
    }
  }

  /// A foreground event can precede session restoration. Check the account directly
  /// so a pause made on another device applies before the first count.
  func pausedForActivity(user: UUID?) async -> Bool? {
    guard !unread else { return nil }
    guard let user else { return isGuest && log.owner == nil ? paused : nil }
    let revision = changes
    let setting = await Self.accountPaused(user)
    guard account == nil || !paused, changes == revision, Backend.client.auth.currentUser?.id == user else { return nil }
    return setting
  }

  private static func accountPaused(_ user: UUID) async -> Bool? {
    let rows: [PreferenceRow]? = try? await Backend.client.from("preferences")
      .select("value").eq("user_id", value: user).eq("key", value: "history.paused")
      .execute().value
    guard let rows else { return nil }
    if case .bool(let on)? = rows.first?.value { return on }
    return false
  }

  // MARK: The file

  static var fileURL: URL {
    URL.applicationSupportDirectory.appending(path: "WikiSubmission/history.json")
  }

  private enum Reading {
    case none
    case kept(Log)
    case locked
  }

  /// The file as it stands; one there that does not decode is moved aside as
  /// `history.json.unreadable` and read as a fresh log, as `LocalStore.read` does.
  private static func read() -> Reading {
    let url = fileURL
    guard FileManager.default.fileExists(atPath: url.path(percentEncoded: false)) else { return .none }
    guard let data = try? Data(contentsOf: url) else { return .locked }
    if let kept = try? JSONDecoder.store.decode(Log.self, from: data) { return .kept(kept) }
    let aside = url.appendingPathExtension("unreadable")
    try? FileManager.default.removeItem(at: aside)
    try? FileManager.default.moveItem(at: url, to: aside)
    return .none
  }

  private func save() {
    // A log that could not be read at launch is never saved over: once it reads, it is taken as
    // it stands, and what changed while it was locked away is let go.
    if unread {
      if case .kept(let kept) = Self.read() {
        log = kept
        unread = false
      }
      return
    }
    let url = Self.fileURL
    guard let data = try? JSONEncoder.store.encode(log) else { return }
    try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }
}
