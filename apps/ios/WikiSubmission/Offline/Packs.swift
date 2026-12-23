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
  /// The manifest's and a pack's format this app reads (`PackContract.format`).
  static let format = PackContract.format
  /// The tables each pack carries (`PackContract.tables`).
  static let tables = PackContract.tables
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
