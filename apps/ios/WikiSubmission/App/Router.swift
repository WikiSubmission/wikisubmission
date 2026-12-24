import Foundation
import Observation
import SwiftUI
import WSTokens

/// A place in the app beyond a room's front, the one way every screen is reached, so a link from
/// the site, a notification's path, or a tap anywhere names it the same way. A new destination is
/// a case here, its screen in `destination`, and its address in `init?(path:)`.
enum Route: Hashable {
  /// A sura, at a verse, starting its recitation when `listen`.
  case sura(Int, verse: Int? = nil, listen: Bool = false)
  /// The bookmarks kept on this phone.
  case bookmarks
  /// What the person has read and searched (`ReadingHistoryView`), opened on the searches where
  /// the way there was Search's.
  case history(searches: Bool = false)
  /// The introduction, at a block where a link lands on one.
  case introduction(block: Int? = nil)
  /// Every appendix.
  case appendices
  /// An appendix, at a block.
  case appendix(Int, block: Int? = nil)
  /// The Library, or one of its sections by slug, opened on one of its series.
  case library(section: String? = nil, series: String? = nil)
  /// A work of the Library, by its slug, at the place a citation names: a page of its PDF, a
  /// moment of its recording in seconds, or a part of its text by position, which for a work read
  /// by its contents opens the page holding it (the site's `?page=`, `?t=`, and `?part=` or `?at=`).
  case work(String, page: Int? = nil, at: Int? = nil, part: Int? = nil)
  /// A topic of the Library, a theme or a figure, by its slug: its parts (`TopicView`).
  case topic(String)
  /// Every topic, found by name (`TopicsView`), narrowed to a kind where the way there was that
  /// kind's own (its sheet), else all of them.
  case topics
  /// The communities, physical and online, narrowed to a region by id where the way there was the
  /// region's own (Explore's row of it), else all of them.
  case communities
  /// One community, by id.
  case community(String)
  /// A group online, as its list read it (`OnlineGroupView`).
  case onlineGroup(OnlineCommunity)
  /// An artist's page, by slug.
  case artist(String)
  /// Every artist, as a grid of their pictures (`ArtistsView`). The site has no page of them.
  case artists
  /// The listener's favorite tracks.
  case favorites
  /// Every track, the newest first, as a list (`TracksView`), from the Tracks heading on Music.
  case tracks
  /// A track by slug, as its link names it: Music, the track in the player from the list, Now
  /// Playing open, as the site's track page does. A track already in the player stays where it is.
  case track(String)
  /// A genre's page, by slug.
  case genre(String)
  /// The chat: a kept conversation to carry on, a scope to begin in, a question set in the field,
  /// the field focused as it opens (`typing`, for a way in drawn as the field itself), one Library
  /// work (by id, with its title) the answers are drawn from alone, as the site's Ask on a work, or
  /// a search's overview it opens on as its first answer, to be followed up, one verse it is
  /// about, standing as its card at the head of the chat with the questions to ask of it, or one
  /// sura it is about (by number), with the questions to ask of it.
  case chat(conversation: UUID? = nil, scope: String? = nil, draft: String? = nil, typing: Bool = false, work: String? = nil, workTitle: String? = nil, opening: AssistantClient.Opening? = nil, verse: VerseKey? = nil, sura: Int? = nil)
  /// The conversations kept with the account.
  case conversations
  /// A room at its front, as the site's front pages name the Quran and Music rooms.
  case front(Room)
  /// Search, run on a query: an old site's address (`OldSiteLinks.swift`).
  case search(String)
  /// The Practices room at its front: the prayer times for the kept city.
  case practices
  /// The month of fasting at the kept city; without one, Practices, which asks for a city.
  case fasting
  /// The person's own edit access (`EditAccessView`), where a notification of it leads
  /// (`/dashboard/member/access`); the rest of the dashboard is the site's.
  case access
  /// The Daily reading (`DailyView`): the calendar of days and the day chosen with its cover; on
  /// the day a link names, else today. A day's deck is no route: it rises over the rooms
  /// (`Router.deck`).
  case daily(day: String? = nil)

  /// The route a path on the site names, as a notification carries it and a universal link does:
  /// `/quran/2`, `/quran/2?verse=255` (what the worker sends for a verse and the site links),
  /// `/quran/2?open=verse:2:255` (a verse's sheet on the site), `/quran/2/255` and the verse as the
  /// fragment (a citation's shapes), `/quran?open=chat` (the site's chat), `/practices/prayer-times`,
  /// `/library/work/x`, `/topics/x`, `/music/track/x`, `/music/<genre>`, `/quran/daily`
  /// and `/quran/daily/<yyyy-mm-dd>`. Every public page in
  /// `packages/site/src/app-links.json` is tested here and on the site, which claims for the app only the paths that list says it opens.
  /// A query or a fragment counts; a trailing slash does not. Nil for a path the app has no
  /// screen for, which opens on the site instead.
  init?(path: String) {
    let components = URLComponents(string: path)
    let parts = (components?.path ?? path).split(separator: "/").map(String.init)
    let query = { (name: String) -> String? in components?.queryItems?.first { $0.name == name }?.value }
    // A file the site serves (a sitemap, a download) is never a screen.
    if parts.last?.contains(".") == true { return nil }
    switch parts.first {
    case "quran":
      // The site's sheets over the reader: the chat, and a verse's own sheet.
      let open = components?.queryItems?.filter { $0.name == "open" }.compactMap(\.value) ?? []
      if open.contains("chat") {
        self = .chat(draft: query("ask"))
        return
      }
      if let verse = open.lazy.compactMap(Self.verseSheet).first {
        self = .sura(verse.chapter, verse: verse.verse)
        return
      }
      guard parts.count >= 2 else {
        // The old site's search, `/quran?q=` (`OldSiteLinks.swift`).
        self = Self.oldSite(quranQuery: query("q")) ?? .front(.quran)
        return
      }
      if parts[1] == "chapters" {
        self = .front(.quran)
      } else if parts[1] == "introduction" {
        self = .introduction(block: query("block").flatMap(Int.init))
      } else if parts[1] == "bookmarks" {
        self = .bookmarks
      } else if parts[1] == "history" {
        self = .history(searches: query("view") == "searches")
      } else if parts[1] == "daily" {
        // The Daily reading: a day by its own path, or by `day` in the query.
        if parts.count == 2 { self = .daily(day: query("day").flatMap { DailyCalendar.isDay($0) ? $0 : nil }) }
        else if parts.count == 3, DailyCalendar.isDay(parts[2]) { self = .daily(day: parts[2]) }
        else { return nil }
      } else if parts[1] == "topics" {
        // A topic's page; the list of topics has no address the app claims.
        guard parts.count >= 3 else { return nil }
        self = .topic(parts[2])
      } else if parts[1] == "appendices" {
        if parts.count >= 3, let n = Int(parts[2]) { self = .appendix(n, block: query("block").flatMap(Int.init)) }
        else { self = .appendices }
      } else if let sura = Int(parts[1]), (1...114).contains(sura) {
        let verse = (parts.count >= 3 ? Int(parts[2]) : nil) ?? query("verse").flatMap(Int.init) ?? components?.fragment.flatMap(Int.init)
        self = .sura(sura, verse: VerseKey.numbered(verse, in: sura))
      } else if parts[1].count <= 3 {
        // The association claims every `/quran/` path of one to three characters for a sura; the
        // old site's query in one lands where it pointed (`OldSiteLinks.swift`), and any other
        // opens the Quran's front, since the browser would hand it straight back.
        self = Self.oldSite(quranQuery: parts[1]) ?? .front(.quran)
      } else {
        return nil
      }
    case "topics":
      // The site's own address for a topic; `/quran/topics/x` is where it was, which links keep.
      guard parts.count >= 2 else { return nil }
      self = .topic(parts[1])
    case "practices":
      // A place looked up on the site (`?q=Cairo`) has no screen here: the app would show the
      // person's own city instead, so it opens on the site, which the association leaves it to.
      if let looked = query("q"), !looked.isEmpty { return nil }
      if parts.count >= 2, parts[1] == "fasting" { self = .fasting }
      // The old site's practices pages (`OldSiteLinks.swift`).
      else if parts.count >= 2, let old = Self.oldSite(practices: parts[1]) { self = old }
      else { self = .practices }
    case "library":
      if parts.count >= 3, parts[1] == "work" {
        self = .work(
          parts[2], page: query("page").flatMap(Int.init), at: query("t").flatMap(Int.init),
          part: (query("part") ?? query("at")).flatMap(Int.init)
        )
      }
      // A work's file and its captions are downloads, not sections.
      else if parts.count >= 2, ["file", "captions"].contains(parts[1]) { return nil }
      else { self = .library(section: parts.count >= 2 ? parts[1] : nil, series: parts.count >= 3 ? parts[2] : nil) }
    case "communities":
      // The online communities have no screen of their own yet; the communities list holds them.
      // A region's page (`/communities/areas/<slug>`, its id with hyphens, `elsewhere` for none)
      // opens the communities narrowed to it.
      if parts.count >= 3, parts[1] == "areas" {
        self = .communities
      }
      else if parts.count >= 2, !["online", "areas"].contains(parts[1]) { self = .community(parts[1]) }
      else { self = .communities }
    case "dashboard":
      guard parts == ["dashboard", "member", "access"] else { return nil }
      self = .access
    case "music":
      if parts.count == 1 { self = .front(.music) }
      else if parts[1] == "artist" { self = parts.count >= 3 ? .artist(parts[2]) : .front(.music) }
      else if parts[1] == "favorites" { self = .favorites }
      else if parts[1] == "tracks" { self = .tracks }
      else if parts[1] == "track" { self = parts.count >= 3 ? .track(parts[2]) : .front(.music) }
      // Any other is a genre's page, as the site names them.
      else { self = .genre(parts[1]) }
    default:
      return nil
    }
  }

  /// A verse's sheet as the site names it in `open`: `verse:2:255`.
  private static func verseSheet(_ value: String) -> (chapter: Int, verse: Int)? {
    guard value.hasPrefix("verse:"), let key = VerseKey(String(value.dropFirst("verse:".count))),
          let verse = VerseKey.numbered(key.verse, in: key.chapter) else { return nil }
    return (key.chapter, verse)
  }

  /// The route's page on the site, as history keeps a result opened from a search
  /// (`search_history.opened`); nil where the app's screen has no one page there.
  var sitePath: String? {
    switch self {
    case .sura(let n, let verse, _): verse.map { "/quran/\(n)?verse=\($0)" } ?? "/quran/\(n)"
    case .introduction: "/quran/introduction"
    case .appendix(let n, _): "/quran/appendices/\(n)"
    case .work(let slug, let page, let at, let part):
      "/library/work/\(slug)" + (page.map { "?page=\($0)" } ?? at.map { "?t=\($0)" } ?? part.map { "?part=\($0)" } ?? "")
    case .community(let id): "/communities/\(id)"
    case .daily(let day): day.map { "/quran/daily/\($0)" } ?? "/quran/daily"
    default: nil
    }
  }

  /// The room that holds this route when it is opened from outside, a link or a notification.
  var room: Room {
    switch self {
    case .sura, .bookmarks, .history, .introduction, .appendices, .appendix, .topic, .topics: .quran
    // The Daily reading is the Quran's: its card heads the Quran tab.
    case .daily: .quran
    case .library, .work, .communities, .community, .onlineGroup, .chat, .conversations, .access: .explore
    case .artist, .artists, .favorites, .tracks, .track, .genre: .music
    case .practices, .fasting: .practices
    case .front(let room): room
    case .search: .search
    }
  }

  /// A route that is a room's own front rather than a screen on its stack.
  @MainActor var isFront: Bool {
    switch self {
    case .practices, .front, .search, .track: true
    case .fasting: LocalStore.shared.contents.place == nil
    default: false
    }
  }

  @MainActor @ViewBuilder var destination: some View {
    switch self {
    case .sura(let number, let verse, let listen):
      SuraDestination(number: number, verse: verse, listen: listen)
    case .bookmarks: BookmarksView()
    case .history(let searches): ReadingHistoryView(searches: searches)
    // Each document its own view, so stepping to the next (which replaces this one in place)
    // opens it at its top rather than at the scroll the last one was left at.
    case .introduction(let block): DocumentView(key: "introduction", block: block).id("introduction")
    case .appendices: AppendicesView()
    case .appendix(let n, let block): DocumentView(key: "appendix-\(n)", block: block).id("appendix-\(n)")
    case .library(let section, let series): LibraryHome(section: section, series: series)
    case .work(let slug, let page, let at, let part): WorkView(slug: slug, page: page, at: at, part: part)
    case .topic(let slug): TopicView(slug: slug)
    case .topics: TopicsView()
    case .communities: CommunitiesHome()
    case .community(let id): CommunityAddress(id: id)
    case .onlineGroup(let group): OnlineGroupView(group: group)
    case .artist(let slug): ArtistView(slug: slug)
    case .artists: ArtistsView()
    case .favorites: FavoritesView()
    case .tracks: TracksView()
    case .genre(let slug): GenreView(slug: slug)
    case .chat(let conversation, let scope, let draft, let typing, let work, let workTitle, let opening, let verse, let sura):
      AssistantHome(conversation: conversation, scope: scope, prefill: draft, typing: typing, work: work.map { AssistantHome.WorkScope(id: $0, title: workTitle ?? "") }, overview: opening, verse: verse, sura: sura)
    case .conversations: HistoryView()
    case .access: EditAccessView()
    case .daily(let day): DailyView(day: day)
    // A front is opened by clearing its room's stack, never pushed onto one; Music takes up a
    // track from `Router.pendingMusic`.
    case .front, .search, .track: EmptyView()
    case .practices: PracticesHome()
    case .fasting:
      if let place = LocalStore.shared.contents.place { FastingView(place: place) } else { PracticesHome() }
    }
  }
}

/// Where the person is: the room shown and each room's stack, so any screen can change room or go
/// somewhere, and a path from outside opens where it belongs. The room is remembered across
/// launches; the stacks are not.
@MainActor @Observable
final class Router {
  var room: Room {
    didSet { UserDefaults.standard.set(room.rawValue, forKey: Preferences.Key.room) }
  }
  private var paths: [Room: [Route]] = [:]

  init() {
    room = UserDefaults.standard.string(forKey: Preferences.Key.room).flatMap(Room.init) ?? .explore
  }

  /// A room's stack, for its `NavigationStack`.
  func path(for room: Room) -> Binding<[Route]> {
    Binding(get: { self.paths[room] ?? [] }, set: { self.paths[room] = $0 })
  }

  /// Goes to a room, at its front when `front`.
  func open(_ room: Room, front: Bool = false) {
    if front { paths[room] = [] }
    self.room = room
  }

  /// Goes somewhere from where the person is, on this room's stack. Anything shown from the deck
  /// (SubmissionAI asked about a card, the reader from a verse) closes the deck first, since it
  /// opens beneath it.
  func show(_ route: Route) {
    deck = nil
    paths[room, default: []].append(route)
  }

  /// The day whose deck is gone through over the rooms (`DeckCover`), none while the rooms show.
  /// Closing it lands where it rose.
  var deck: QuranDay?

  /// The deck gone through to its last card: it closes onto the day's reading, unless that is
  /// the screen it rose from.
  func finishDeck() {
    guard let day = deck else { return }
    deck = nil
    if case .daily = paths[room]?.last { return }
    paths[room, default: []].append(.daily(day: day.date))
  }

  /// Takes the place of what the person is on, as a step to the next sura does, so the way back
  /// leads where they came from rather than through every sura passed.
  func replaceTop(with route: Route) {
    if paths[room]?.isEmpty == false { paths[room]?.removeLast() }
    paths[room, default: []].append(route)
  }

  /// The reader at a verse, as a recitation in another sura asks: in place of the sura on top of
  /// the room shown, so the way back leads where the reader came from, else on top of that room.
  /// Now Playing and other sheets stay as they are, over it.
  func read(_ key: VerseKey) {
    let route = Route.sura(key.chapter, verse: key.verse)
    if case .sura = paths[room]?.last { replaceTop(with: route) } else { show(route) }
  }

  /// A sura on top of a room's stack replaced by the next, as a recitation running on into it
  /// does: in the room shown where that sura is on top, else in the room where it is. Where no
  /// room has it on top (the reader is covered by another screen) nothing moves, so a recitation
  /// never rewrites a screen the reader is not on, as `replaceTop` would in whatever room shows.
  func replaceSura(_ number: Int, with route: Route) {
    let rooms = [room] + Room.allCases.filter { $0 != room }
    let held = rooms.first { candidate in
      if case .sura(let top, _, _) = paths[candidate]?.last { return top == number }
      return false
    }
    guard let held else { return }
    paths[held]?.removeLast()
    paths[held, default: []].append(route)
  }

  /// A search to run, which Search takes up when it opens: a topic tapped, an example.
  var pendingSearch: String?

  /// A track to play, which Music takes up when it opens: a link to one.
  var pendingMusic: Route?

  /// Whether Music's search is open: the room's bar holds its button, ahead of the person's avatar.
  var musicSearching = false

  /// Select, for the results Search shows, while they hold a verse to choose: the room's bar sets
  /// it beside SubmissionAI, ahead of the person's avatar.
  var searchSelect: (@MainActor () -> Void)?

  /// Search's field asked to take the keyboard as Search opens: the search glyph in Explore's and
  /// the Quran's bars.
  var searchFocus = false

  /// Goes to Search, at its front, with its field taking the keyboard.
  func focusSearch() {
    searchFocus = true
    paths[.search] = []
    room = .search
  }

  /// Goes to Search and runs `query` there.
  func search(_ query: String) {
    pendingSearch = query
    paths[.search] = []
    room = .search
  }

  /// Goes somewhere from outside: a link or a notification. Its own room, from that room's front.
  func open(_ route: Route) {
    // The deck leaves, so the place opened is seen.
    deck = nil
    switch route {
    case .search(let query): return search(query)
    case .track: pendingMusic = route
    default: break
    }
    paths[route.room] = route.isFront ? [] : [route]
    room = route.room
  }

  /// How many times a path took the person somewhere: a link, a notification, a notice's
  /// button. What the app presents over its rooms (Settings, Now Playing, a notification's sheet)
  /// watches it and closes, so the screen opened is not left underneath.
  private(set) var outsideOpens = 0

  /// A path on the site, if the app has a screen for it.
  @discardableResult
  func open(path: String) -> Bool {
    guard let route = Route(path: path) else { return false }
    open(route)
    outsideOpens += 1
    return true
  }

  /// What a notification carries or a link names: a path on the site, or an address. The app's
  /// own screen where it has one; otherwise the site in the browser, so a tap always lands
  /// somewhere (an announcement to the dashboard, a donation page, a page elsewhere). The site's
  /// root opens nothing, as a notification with no path does.
  func open(link: String) {
    let trimmed = link.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty else { return }
    if trimmed.hasPrefix("/") {
      guard trimmed != "/" else { return }
      if !open(path: trimmed), let url = URL(string: trimmed, relativeTo: AppConfig.siteURL)?.absoluteURL {
        UIApplication.shared.open(url)
      }
    } else if let url = URL(string: trimmed) {
      open(url: url)
    }
  }

  /// A link a notice's button carries: as `open(link:)`, but the site's own front page, which a
  /// notification with no path leaves alone, takes the person to Explore, so a button always does something.
  func follow(notice link: String) {
    let trimmed = link.trimmingCharacters(in: .whitespacesAndNewlines)
    let url = URL(string: trimmed, relativeTo: AppConfig.siteURL)?.absoluteURL
    if trimmed == "/" || (Self.isOurs(url) && ["", "/"].contains(url?.path ?? "")) {
      open(.explore, front: true)
    } else {
      open(link: trimmed)
    }
  }

  /// A notification's call to action, from the sheet it opens in: a page of the site opens its
  /// screen where the app has one, and anything else in the browser, the site's front page
  /// included. The front page has no screen of its own, and an action that only closed the sheet
  /// ("Open website") read as one that did nothing.
  func follow(action link: String) {
    let trimmed = link.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty, let url = URL(string: trimmed, relativeTo: AppConfig.siteURL)?.absoluteURL else { return }
    if Self.isOurs(url), let components = URLComponents(url: url, resolvingAgainstBaseURL: false) {
      var path = components.path
      if let query = components.query { path += "?\(query)" }
      if let fragment = components.fragment { path += "#\(fragment)" }
      if !path.isEmpty, path != "/", open(path: path) { return }
    }
    UIApplication.shared.open(url)
  }

  /// A link opened in the app (a universal link, or an address a notification carries): the
  /// site's own paths open their screen, anything else the browser.
  func open(url: URL) {
    if Self.isOurs(url), let components = URLComponents(url: url, resolvingAgainstBaseURL: false) {
      var path = components.path
      if let query = components.query { path += "?\(query)" }
      if let fragment = components.fragment { path += "#\(fragment)" }
      if path.isEmpty || path == "/" || open(path: path) { return }
    }
    UIApplication.shared.open(url)
  }

  /// Whether an address is the site's: the host the build names, the bare domain and `www.`, and
  /// `web.`, the site's first host, which still serves the association file and the app's paths.
  private static func isOurs(_ url: URL?) -> Bool {
    guard let host = url?.host()?.lowercased() else { return false }
    let hosts = ["wikisubmission.org", "www.wikisubmission.org", "web.wikisubmission.org"]
    return host == AppConfig.siteURL.host()?.lowercased() || hosts.contains(host)
  }

  /// Every room at its front, Explore shown, as a fresh install has it.
  func reset() {
    deck = nil
    paths = [:]
    room = .explore
  }
}

/// The suras' names and lengths, read once and shared, since every row of tiles, the reader and a
/// route by number need them.
@MainActor @Observable
final class Catalog {
  static let shared = Catalog()
  private(set) var chapters: Loadable<[Chapter]> = .idle
  /// The read under way, which a second caller waits on rather than starting its own.
  @ObservationIgnored private var reading: Task<Void, Never>?

  func load() async {
    if chapters.value != nil { return }
    if let reading { return await reading.value }
    let read = Task {
      chapters = .loading
      do { chapters = .loaded(try await QuranAPI.chapters()) } catch {
        chapters = .failed(error.loadMessage)
      }
    }
    reading = read
    await read.value
    reading = nil
  }

  /// A newer Quran pack carries the names, reciters and documents again: whatever was read from
  /// the older one is read once more, the old kept on screen until the new is in. Without this a
  /// corrected sura title showed only after the app was closed and opened.
  func refresh() async {
    if chapters.value != nil, let fresh = try? await QuranAPI.chapters() { chapters = .loaded(fresh) }
    if !reciters.isEmpty, let fresh = try? await QuranAPI.reciters(), !fresh.isEmpty { hold(fresh) }
    if documents.value != nil, let fresh = try? await DocumentAPI.documents() { documents = .loaded(fresh) }
  }

  func chapter(_ number: Int) -> Chapter? {
    chapters.value?.first { $0.chapterNumber == number }
  }

  /// The published reciters, grouped by language where shown.
  private(set) var reciters: [Reciter] = []

  func loadReciters() async {
    if reciters.isEmpty { hold((try? await QuranAPI.reciters()) ?? []) }
  }

  private func hold(_ read: [Reciter]) {
    reciters = read
    ReaderSettings.shared.takeDefault(from: read)
    // A menu draws only a picture in hand and never waits for one, so they are fetched ahead.
    Task {
      for url in read.compactMap(\.picture) where reciterPictures[url] == nil {
        guard let image = try? await RemoteImages.fetch(url) else { continue }
        let side = WSTokens.Space.lg
        let small = CGSize(width: side, height: side)
        reciterPictures[url] = UIGraphicsImageRenderer(size: small).image { _ in
          let whole = CGRect(origin: .zero, size: small)
          UIBezierPath(roundedRect: whole, cornerRadius: WSTokens.Radius.control * 0.4).addClip()
          // Filled and centered, whatever shape the picture came in.
          let scale = max(side / image.size.width, side / image.size.height)
          let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
          image.draw(in: CGRect(x: (side - size.width) / 2, y: (side - size.height) / 2, width: size.width, height: size.height))
        }.withRenderingMode(.alwaysOriginal)
      }
    }
  }

  /// The reciters' pictures at the size a menu draws them, by address, each once it is in hand.
  private(set) var reciterPictures: [URL: UIImage] = [:]

  func reciter(_ id: String) -> Reciter? { reciters.first { $0.id == id } }

  /// The introduction and the appendices, by name.
  private(set) var documents: Loadable<[BookDocument]> = .idle
  var appendices: [BookDocument] { (documents.value ?? []).filter { $0.appendixNumber != nil } }

  func loadDocuments() async {
    if documents.value != nil { return }
    documents = .loading
    do { documents = .loaded(try await DocumentAPI.documents()) } catch {
      documents = .failed(error.loadMessage)
    }
  }
}

/// A sura by number: its reader once the catalog has it.
private struct SuraDestination: View {
  let number: Int
  let verse: Int?
  let listen: Bool
  private let catalog = Catalog.shared

  var body: some View {
    Group {
      if let chapter = catalog.chapter(number) {
        ReaderView(route: ReaderRoute(chapter: chapter, verse: verse, listen: listen))
      } else {
        LoadState(state: catalog.chapters, retry: catalog.load) { _ in
          EmptyState("There is no such sura.").pageMargins().padding(.top, WSTokens.Space.lg).frame(maxHeight: .infinity, alignment: .top)
        }
      }
    }
    .task { await catalog.load() }
  }
}
