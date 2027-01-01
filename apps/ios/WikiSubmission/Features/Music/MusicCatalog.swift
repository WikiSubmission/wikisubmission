import Foundation
import Observation
import Supabase

/// The published music, as `apps/web/lib/music-catalog.ts` reads it: a track by one artist or
/// more, filed under at most one genre, with its recording and its cover in the public `music`
/// bucket.
struct Track: Decodable, Identifiable, Hashable {
  struct Genre: Decodable, Identifiable, Hashable {
    let id: String
    let slug: String
    let name: String

    var siteURL: URL { AppConfig.siteURL.appending(path: "music/\(slug)") }
  }

  struct Credit: Decodable, Hashable {
    let position: Int
    let artist: Artist?
  }

  let id: String
  let slug: String
  /// The addresses it had before it was renamed; none in a copy kept by an earlier build.
  let formerSlugs: [String]?
  let title: String
  let released: String?
  let featured: Bool
  let audioPath: String?
  let coverPath: String?
  let duration: Double?
  let lyrics: String
  let genre: Genre?
  let credits: [Credit]

  /// Who it is by, in its order; the first leads.
  var artists: [Artist] { credits.sorted { $0.position < $1.position }.compactMap(\.artist) }
  /// "Yusuf", "Yusuf & Sami", "Yusuf, Sami & Zain", as the site's `creditLine`.
  var credit: String { Self.creditLine(artists.map(\.name)) }
  var audioURL: URL? { audioPath.map { Backend.publicURL(bucket: "music", path: $0) } }
  /// Its recording's address, saved under the track's name, as the site's `saveHref`.
  var downloadURL: URL? {
    guard let audioURL else { return nil }
    let words = title.components(separatedBy: CharacterSet(charactersIn: "\\/:*?\"<>|").union(.whitespacesAndNewlines))
    let name = words.filter { !$0.isEmpty }.joined(separator: " ")
    let ending = audioURL.pathExtension
    let file = (name.isEmpty ? "Track" : name) + (ending.isEmpty ? "" : ".\(ending)")
    return audioURL.appending(queryItems: [URLQueryItem(name: "download", value: file)])
  }
  /// Its cover, or its first artist's picture.
  var artwork: URL? {
    (coverPath.map { Backend.publicURL(bucket: "music", path: $0) }) ?? artists.lazy.compactMap(\.picture).first
  }
  var hasLyrics: Bool { !lyrics.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

  /// A part of the lyrics: what it is called, where a line in brackets names it, and its words.
  struct LyricsPart: Equatable, Sendable {
    let name: String?
    let words: String
  }

  /// Lyrics in the parts their bracketed lines name ("[Chorus]", which is not sung), as the site's
  /// `lyricsParts` splits them. Words before the first name are a part without one.
  static func lyricsParts(_ lyrics: String) -> [LyricsPart] {
    var parts: [(name: String?, lines: [String])] = [(nil, [])]
    for line in lyrics.split(omittingEmptySubsequences: false, whereSeparator: \.isNewline).map(String.init) {
      if let name = partName(line) {
        parts.append((name, []))
      } else {
        parts[parts.count - 1].lines.append(line)
      }
    }
    return parts.compactMap { part in
      let words = part.lines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
      return part.name == nil && words.isEmpty ? nil : LyricsPart(name: part.name, words: words)
    }
  }

  /// What a line in brackets calls the part beneath it, or nil for a line that is sung.
  private static func partName(_ line: String) -> String? {
    let line = line.trimmingCharacters(in: .whitespaces)
    guard line.count > 2, line.hasPrefix("["), line.hasSuffix("]") else { return nil }
    let name = line.dropFirst().dropLast().trimmingCharacters(in: .whitespaces)
    return name.isEmpty || name.contains("[") || name.contains("]") ? nil : name
  }
  /// Released in the last week, as its row marks it: today counts, a day to come does not.
  var isNew: Bool {
    guard let released, let date = Self.day.date(from: released) else { return false }
    let age = Date.now.timeIntervalSince(date)
    return age >= 0 && age < 8 * 86_400
  }
  var year: String? { released.map { String($0.prefix(4)) } }
  var siteURL: URL { AppConfig.siteURL.appending(path: "music/track/\(slug)") }

  static func creditLine(_ names: [String]) -> String {
    if names.count < 3 { return names.joined(separator: " & ") }
    return names.dropLast().joined(separator: ", ") + " & " + (names.last ?? "")
  }

  private static let day: DateFormatter = {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .iso8601)
    f.timeZone = TimeZone(identifier: "UTC")
    f.dateFormat = "yyyy-MM-dd"
    return f
  }()

  enum CodingKeys: String, CodingKey {
    case id, slug, title, released, featured, duration, lyrics, genre, credits
    case formerSlugs = "former_slugs"
    case audioPath = "audio_path"
    case coverPath = "cover_path"
  }

  /// Whether an address names it, its own or one from before it was renamed.
  func answers(to address: String) -> Bool { slug == address || formerSlugs?.contains(address) == true }
}

/// An artist, with a picture and a bio and a page of their own.
struct Artist: Decodable, Identifiable, Hashable {
  let id: String
  let slug: String
  let name: String
  let bio: String
  let imagePath: String?

  var picture: URL? { imagePath.map { Backend.publicURL(bucket: "music", path: $0) } }
  var siteURL: URL { AppConfig.siteURL.appending(path: "music/artist/\(slug)") }

  enum CodingKeys: String, CodingKey {
    case id, slug, name, bio
    case imagePath = "image_path"
  }
}

/// The catalog, read once a launch and again each time Music's front comes into view (`engaged`),
/// and shared: every published track the newest first, the genres with a track, and the artists
/// of the tracks in the contributors' order. The last copy
/// read is kept on the phone (`Kept`), so the lists open with no connection; a track still needs
/// the network to play.
@MainActor @Observable
final class Music {
  static let shared = Music()

  private(set) var tracks: Loadable<[Track]> = .idle
  private(set) var genres: [Track.Genre] = []
  private(set) var artists: [Artist] = []

  private static let columns = "id, slug, former_slugs, title, released, featured, audio_path, cover_path, duration, lyrics, genre:music_genres(id, slug, name), credits:music_track_artists(position, artist:music_artists(id, slug, name, bio, image_path))"

  /// Whether a read again is under way, so two never run at once.
  private var readingAgain = false

  /// The catalog read again as the reader turns to Music, once the launch's own read has landed:
  /// a track published since shows without a pull or a restart. It has no interval to wait out,
  /// as the packs' checks have, and a read that fails leaves the lists as they stand.
  func engaged() async {
    guard tracks.value != nil, !readingAgain else { return }
    readingAgain = true
    defer { readingAgain = false }
    await load(again: true)
  }

  func load(again: Bool = false) async {
    if tracks.value != nil, !again { return }
    if tracks.value == nil { tracks = .loading }
    do {
      let columns = Self.columns
      let rows = try await Kept.read([Track].self, "music-tracks") {
        try await Backend.client.from("music_tracks")
          .select(columns)
          .eq("published", value: true)
          .order("released", ascending: false, nullsFirst: false)
          .order("created_at", ascending: false)
          .execute().data
      }
      // A read again that found nothing new leaves the lists untouched.
      if tracks.value != rows { tracks = .loaded(rows) }
      // The genres and artists in the contributors' order, not the tracks'.
      var seenGenres: [String: Track.Genre] = [:]
      for track in rows { if let genre = track.genre { seenGenres[genre.id] = genre } }
      let genreRows = (try? await Kept.read([Track.Genre].self, "music-genres") {
        try await Backend.client.from("music_genres").select("id, slug, name").order("position").order("name").execute().data
      }) ?? []
      genres = genreRows.filter { seenGenres[$0.id] != nil }
      let slugs = Set(rows.flatMap { $0.artists.map(\.slug) })
      if !slugs.isEmpty {
        artists = (try? await Kept.read([Artist].self, "music-artists") {
          try await Backend.client.from("music_artists")
            .select("id, slug, name, bio, image_path")
            .in("slug", values: Array(slugs))
            .order("position").order("name")
            .execute().data
        }) ?? []
      }
    } catch {
      if tracks.value == nil { tracks = .failed(error.loadMessage) }
    }
  }

  /// Unlisted tracks a link has opened: on no list, and found here by the player.
  private(set) var linked: [Track] = []

  func track(_ id: String) -> Track? { tracks.value?.first { $0.id == id } ?? linked.first { $0.id == id } }

  /// The unlisted track an address names, which the database gives only to a request naming it.
  func unlisted(_ slug: String) async -> Track? {
    guard slug.wholeMatch(of: /[a-z0-9-]+/) != nil else { return nil }
    let rows: [Track]? = try? await Backend.reader.from("music_tracks")
      .setHeader(name: "x-ws-link", value: slug)
      .select(Self.columns).or("slug.eq.\(slug),former_slugs.cs.{\(slug)}").limit(1)
      .execute().value
    guard let track = rows?.first else { return nil }
    linked = linked.filter { $0.id != track.id } + [track]
    return track
  }
  func artist(_ slug: String) -> Artist? { artists.first { $0.slug == slug } }
  func tracks(by artist: Artist) -> [Track] { (tracks.value ?? []).filter { $0.artists.contains { $0.id == artist.id } } }
  /// The artists of a list of tracks, each once, in the contributors' order.
  func artists(in list: [Track]) -> [Artist] {
    let slugs = Set(list.flatMap { $0.artists.map(\.slug) })
    return artists.filter { slugs.contains($0.slug) }
  }

  /// The genres of a list of tracks, in the contributors' order.
  func genres(in list: [Track]) -> [Track.Genre] {
    let held = Set(list.compactMap { $0.genre?.id })
    return genres.filter { held.contains($0.id) }
  }

  /// A track as the player holds it.
  static func item(_ track: Track) -> Player.Item? {
    guard let url = track.audioURL else { return nil }
    return Player.Item(id: track.id, title: track.title, subtitle: track.credit, url: url, artwork: track.artwork, length: track.duration)
  }

  /// Plays `track` from the list it was chosen in, the list on from it; `shuffle` sets shuffle on
  /// or off for the list, else it stays as it is.
  static func play(_ track: Track, in list: [Track], shuffle: Bool? = nil, on player: Player) {
    let items = list.compactMap(item)
    guard let start = items.firstIndex(where: { $0.id == track.id }) else { return }
    player.play(items, from: start, shuffle: shuffle)
  }
}

/// The favorites: kept on the phone and, signed in, with the account through `set_music_favorite`,
/// as the Music room and the player keep them. As with bookmarks (`Bookmarks`), a change the account
/// has not taken yet (made as a guest, or with no connection) is pending: sent at the next sync, a
/// sign-in or a launch, so nothing made here is lost and nothing removed on the site comes back.
/// Signing out clears them, since they are the account's.
@MainActor
enum Favorites {
  static func has(_ id: String) -> Bool { LocalStore.shared.contents.favoriteTracks.contains(id) }

  static func set(_ id: String, on: Bool, signedIn: Bool) {
    // Felt here, since a favorite is kept from a menu as often as from the heart: a track kept
    // lands, one let go ticks.
    Haptics.play(on ? .success : .selection)
    seed(guest: !signedIn)
    LocalStore.shared.update { contents in
      contents.favoriteTracks.removeAll { $0 == id }
      if on { contents.favoriteTracks.insert(id, at: 0) }
    }
    // A guest's add the account never took has nothing to remove there.
    guard on || signedIn else {
      settle(Pending(track: id, on: true))
      return
    }
    let mark = Pending(track: id, on: on)
    pend(mark)
    if signedIn { send(mark) }
  }

  /// The phone's favorites go, with what was pending: they were the account's.
  static func clear() {
    writes.cancelAll()
    LocalStore.shared.update { $0.favoriteTracks = [] }
    pending = []
  }

  /// The account's favorites and the phone's as one list: what is pending goes up first, then the
  /// account's list stands, with an add it has not taken kept and a removal it has not taken left
  /// out, both for the next time. The phone's order holds, newest first, and what the account has
  /// besides follows. `signingIn` says a guest's favorites are the phone's to send. Returns how many
  /// there are.
  static func sync(user: UUID, signingIn: Bool) async throws -> Int {
    guard Backend.client.auth.currentUser?.id == user, !Task.isCancelled else { throw CancellationError() }
    seed(guest: signingIn)
    for mark in pending where pending.contains(mark) {
      guard Backend.client.auth.currentUser?.id == user, !Task.isCancelled else { throw CancellationError() }
      if mark.on, !has(mark.track) {
        settle(mark)
        continue
      }
      await send(mark, retry: true).value
    }
    let before = writes.revisions
    let waiting = pending
    struct Row: Decodable { let track_id: String }
    var rows: [Row] = []
    while true {
      guard Backend.client.auth.currentUser?.id == user, !Task.isCancelled else { throw CancellationError() }
      let page: [Row] = try await Backend.client.from("music_favorites")
        .select("track_id")
        .eq("user_id", value: user)
        .order("created_at", ascending: false).order("track_id")
        .range(from: rows.count, to: rows.count + 999)
        .execute().value
      rows.append(contentsOf: page)
      if page.count < 1000 { break }
    }
    guard Backend.client.auth.currentUser?.id == user, !Task.isCancelled else { throw CancellationError() }
    let list = merged(rows: rows.map(\.track_id), phone: LocalStore.shared.contents.favoriteTracks,
      waiting: waiting, before: before, after: writes.revisions)
    LocalStore.shared.update { $0.favoriteTracks = list }
    return list.count
  }

  /// A write can finish while the account's older list is on its way back.
  static func merged(rows: [String], phone: [String], waiting: Set<Pending>,
                     before: [Pending: Int], after: [Pending: Int]) -> [String] {
    var changed = Set(waiting.map(\.track))
    for (mark, revision) in after where before[mark] != revision { changed.insert(mark.track) }
    let remote = Set(rows)
    let local = Set(phone)
    return phone.filter { changed.contains($0) || remote.contains($0) }
      + rows.filter { !changed.contains($0) && !local.contains($0) }
  }

  // MARK: What the account has not taken yet

  /// A track kept (`on`) or let go that the account has not taken yet.
  struct Pending: Codable, Hashable {
    let track: String
    let on: Bool
  }

  private static let pendingKey = Preferences.Key.favoritesPending

  static var pending: Set<Pending> {
    get {
      guard let data = UserDefaults.standard.data(forKey: pendingKey) else { return [] }
      return (try? JSONDecoder().decode(Set<Pending>.self, from: data)) ?? []
    }
    set { UserDefaults.standard.set(try? JSONEncoder().encode(newValue), forKey: pendingKey) }
  }

  /// A phone from before the queue sent each favorite as it was made, signed in, and a guest's at
  /// the sign-in. The first time, a guest's favorites become pending adds and a signed-in phone's
  /// stand as the account's, so one removed on the site is not sent back.
  private static func seed(guest: Bool) {
    guard UserDefaults.standard.object(forKey: pendingKey) == nil else { return }
    pending = guest ? Set(LocalStore.shared.contents.favoriteTracks.map { Pending(track: $0, on: true) }) : []
  }

  /// Marks a change as waiting for the account; the opposite change waiting is dropped.
  private static func pend(_ mark: Pending) {
    var set = pending
    set.remove(Pending(track: mark.track, on: !mark.on))
    set.insert(mark)
    pending = set
  }

  private static func settle(_ mark: Pending) {
    var set = pending
    set.remove(mark)
    pending = set
  }

  /// Each track's writes in order, each settling its mark only while it is the newest, so a quick
  /// favorite and unfavorite cannot land out of order.
  private static let writes = SerialWrites<String, Pending>()

  @discardableResult
  private static func send(_ mark: Pending, retry: Bool = false) -> Task<Void, Never> {
    let account = Backend.client.auth.currentUser?.id
    return writes.run(
      on: mark.track, mark: mark, newRevision: !retry,
      {
        guard let account, Backend.client.auth.currentUser?.id == account else { return false }
        do {
          let session = try await Backend.client.auth.session
          guard session.user.id == account, !Task.isCancelled else { return false }
          let db = PostgrestClient(url: AppConfig.supabaseURL.appending(path: "rest/v1"),
            headers: ["apikey": AppConfig.supabaseAnonKey, "Authorization": "Bearer \(session.accessToken)"],
            logger: nil)
          _ = try await db.rpc(
            "set_music_favorite", params: ["p_track": AnyJSON.string(mark.track), "p_on": AnyJSON.bool(mark.on)]
          ).execute()
          return true
        } catch {
          return false
        }
      },
      settle: { if Backend.client.auth.currentUser?.id == account { settle(mark) } }
    )
  }
}
