import AVFoundation
import MediaPlayer
import Observation
import SwiftUI
import UIKit
import WSTokens

/// What is playing, for the whole app: a sura's recitation verse by verse, a song, or a Library
/// recording, sound or video. One player, so starting one stops the other, and the lock screen and
/// Control Center drive it. A video plays through the same player: its picture is drawn wherever
/// a view holds `video` (Now Playing's stage, full screen, picture in picture), and with none held
/// (the sheet down, the app left) its sound plays on as a song's does. What a list of songs or a
/// Library recording leaves in the player is kept on the phone (`KeptPlace`), as the site keeps it
/// in the browser: a relaunch finds it paused where it was, never playing on its own, if anything
/// played within the last hour (`keptFor`); after that the mini player is gone. A song nearing
/// its end fades into the song after it (`crossfade`); a recitation and a Library recording end and
/// start as they always have, verse after verse without a gap.
@MainActor @Observable
final class Player {
  struct Item: Equatable, Identifiable, Codable {
    let id: String
    let title: String
    let subtitle: String
    let url: URL
    /// What the lock screen names as the album: "Sura 2" for a verse.
    var album: String?
    /// A song's cover, or a verse's sura's cover (bundled), where there is one; without, a verse is
    /// drawn as its sura's tile.
    var artwork: URL? = nil
    /// Its length in seconds where the catalog knows it, shown until the stream reports its own.
    var length: Double? = nil
    /// Whether it has a picture to show: a Library video.
    var video = false
    /// Where it starts, in seconds: the moment a citation names.
    var start: Double? = nil
    /// The Library work it is, by slug, which Now Playing opens.
    var work: String? = nil
    /// Whether a missing file is a verse not recorded yet rather than a failure: a verse of a
    /// recitation still being recorded. Optional so a queue kept before it existed still decodes.
    var skipsWhenMissing: Bool? = nil
    var checkReciter: String? = nil

    /// A verse of a recitation, by its key; nil for a song.
    var verse: VerseKey? { VerseKey(id) }
    /// The Library work's id, for a recording of one: its transcript is read by it.
    var workID: String? { id.hasPrefix("work:") ? String(id.dropFirst(5)) : nil }
    /// A song of Music: neither a verse nor a Library recording. Only a song fades into the next.
    var isSong: Bool { verse == nil && work == nil && !video }
  }

  /// What plays after the last item, asked when the queue runs out: a recitation's next sura, or
  /// the same one again when it repeats. None stops.
  private var next: (@MainActor () -> [Item]?)?

  /// How a list plays again after its end: not at all, the list again, or the one track again.
  enum Repeat: String, CaseIterable, Codable { case off, all, one }

  private(set) var queue: [Item] = []
  /// The list as it was chosen, which shuffle turned off brings back.
  private var base: [Item] = []
  private(set) var index = 0
  private(set) var shuffle = false
  private(set) var repeats: Repeat = .off
  /// Past this far in, the step back starts the item again rather than going back.
  private static let restartAfter: Double = 3
  /// How far a recording's skip goes, back or on, in seconds, as Podcasts skips.
  static let skip: Double = 15
  private(set) var isPlaying = false
  /// Verses in a row that had no file, and how many are passed over before the music stops.
  private var misses = 0
  private static let maxMisses = 3
  /// Whether the player is waiting on the file (still fetching it, or seeking into it) while it
  /// was asked to play, so the controls show it loading rather than a clock standing still.
  private(set) var waiting = false
  var loading: Bool { isPlaying && waiting }
  /// Shows the wait only once it has lasted, so the moment between one verse and the next, or a
  /// seek landing, never flashes a spinner where the pause stands.
  @ObservationIgnored private var waitShown: Task<Void, Never>?
  private static let waitBeforeShown: Duration = .milliseconds(400)
  /// The verses after the one playing, fetched ahead so a recitation runs on without waiting.
  @ObservationIgnored private let ahead = Ahead()
  var current: Item? { queue.indices.contains(index) ? queue[index] : nil }
  /// How far into the item, and how long it is, in seconds, kept four times a second.
  private(set) var elapsed: Double = 0
  private(set) var duration: Double = 0
  /// Whether the Now Playing sheet is up, which the mini player raises.
  var showsNowPlaying = false
  /// A verse the reader is asked to open, where a recitation started away from the reader begins
  /// (Browse All, `RecordedSheet`). The app's root takes it to the router and clears it, since the
  /// sheet and the player stand outside the rooms.
  var opening: VerseKey?

  /// The player that plays the current item. A crossfade swaps it with `spare`, which plays the
  /// song fading out, so the two change places at every fade.
  @ObservationIgnored private var engine = AVPlayer()
  @ObservationIgnored private var spare = AVPlayer()
  /// The player itself while a video plays, for a view to draw its picture.
  var video: AVPlayer? { current?.video == true ? engine : nil }
  /// How long one song fades out as the next fades in, in seconds, as Apple Music's crossfade.
  private static let crossfade = WSTokens.Motion.crossfade
  /// Less than this left, a song ends as it is: a fade that short is a cut with extra work.
  private static let crossfadeLeast: Double = 1
  /// The song fading out (on `spare`), how long the fade runs, and the timer that sets the two
  /// volumes as it goes: a timer rather than either player's clock, since the song coming in may
  /// still be loading and the song going out may already have ended.
  @ObservationIgnored private var fadingOut: AVPlayer?
  @ObservationIgnored private var fadeSpan: Double = 0
  @ObservationIgnored private var fadeTimer: Timer?
  private var endObserver: NSObjectProtocol?
  private var interruptionObserver: NSObjectProtocol?
  private var routeObserver: NSObjectProtocol?
  private var backgroundObserver: NSObjectProtocol?
  private var foregroundObserver: NSObjectProtocol?
  /// Playing when a call or another app's audio took the session, so its end may play on.
  private var pausedByInterruption = false
  private var timeObserver: Any?
  /// Watches the item loading, so one that cannot (no connection) pauses rather than seeming to play.
  private var preparation = UUID()
  private var statusObserver: NSKeyValueObservation?
  private var waitObserver: NSKeyValueObservation?
  /// The moment the item was asked to start at, sought once the item is ready: a seek asked of
  /// an item still loading can be dropped, and the item then plays from its beginning.
  @ObservationIgnored private var pendingStart: Double?
  /// Seeks asked for and not yet landed: until they have, the clock keeps the place asked for
  /// rather than jumping back to where the player still is.
  @ObservationIgnored private var seeks = 0

  init() {
    interruptionObserver = NotificationCenter.default.addObserver(
      forName: AVAudioSession.interruptionNotification, object: nil, queue: .main
    ) { [weak self] note in
      let type = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap { AVAudioSession.InterruptionType(rawValue: $0) }
      let options = AVAudioSession.InterruptionOptions(rawValue: note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
      let resumes = options.contains(.shouldResume)
      MainActor.assumeIsolated { self?.interrupted(type, resumes: resumes) }
    }
    // Headphones taken out: the system stops the sound, so the controls say so too.
    routeObserver = NotificationCenter.default.addObserver(
      forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main
    ) { [weak self] note in
      let reason = (note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt).flatMap { AVAudioSession.RouteChangeReason(rawValue: $0) }
      guard reason == .oldDeviceUnavailable else { return }
      MainActor.assumeIsolated {
        if self?.isPlaying == true { self?.pause() }
      }
    }
    let center = MPRemoteCommandCenter.shared()
    center.playCommand.addTarget { [weak self] _ in self?.resume(); return .success }
    center.pauseCommand.addTarget { [weak self] _ in self?.pause(); return .success }
    center.togglePlayPauseCommand.addTarget { [weak self] _ in self?.toggle(); return .success }
    center.nextTrackCommand.addTarget { [weak self] _ in self?.advance(); return .success }
    center.previousTrackCommand.addTarget { [weak self] _ in self?.back(); return .success }
    // A recording skips within itself, as Podcasts does, where a list steps between its items.
    center.skipForwardCommand.preferredIntervals = [NSNumber(value: Self.skip)]
    center.skipBackwardCommand.preferredIntervals = [NSNumber(value: Self.skip)]
    center.skipForwardCommand.addTarget { [weak self] _ in self?.skip(by: Self.skip); return .success }
    center.skipBackwardCommand.addTarget { [weak self] _ in self?.skip(by: -Self.skip); return .success }
    center.changePlaybackPositionCommand.addTarget { [weak self] event in
      guard let event = event as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
      self?.seek(to: event.positionTime)
      return .success
    }
    watch(engine)
    // The place as the app leaves, so a relaunch finds it to the second.
    backgroundObserver = NotificationCenter.default.addObserver(
      forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
    ) { [weak self] _ in
      MainActor.assumeIsolated { self?.keep(leaving: true) }
    }
    // Back after standing paused too long, the player lets what it held go, as a relaunch would.
    foregroundObserver = NotificationCenter.default.addObserver(
      forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main
    ) { [weak self] _ in
      MainActor.assumeIsolated { self?.forgetIfStale() }
    }
    restore()
  }

  /// The clock and the wait, read from the player that plays the current item; a crossfade moves
  /// them from the one before.
  private func watch(_ player: AVPlayer, from before: AVPlayer? = nil) {
    if let timeObserver, let before { before.removeTimeObserver(timeObserver) }
    waitObserver = player.observe(\.timeControlStatus, options: [.initial, .new]) { [weak self] observed, _ in
      let status = observed.timeControlStatus
      Task { @MainActor in
        self?.waits(status == .waitingToPlayAtSpecifiedRate)
        if status == .playing { AppActivity.shared.report(.listening) }
      }
    }
    timeObserver = player.addPeriodicTimeObserver(forInterval: CMTime(seconds: 0.25, preferredTimescale: 600), queue: .main) { [weak self] time in
      MainActor.assumeIsolated { self?.tick(time) }
    }
  }

  /// The player waiting on its file, or not: shown once the wait has lasted, cleared at once.
  private func waits(_ now: Bool) {
    waitShown?.cancel()
    waitShown = nil
    guard now else { waiting = false; return }
    waitShown = Task { [weak self] in
      try? await Task.sleep(for: Self.waitBeforeShown)
      guard !Task.isCancelled else { return }
      self?.waiting = true
    }
  }

  /// Moves within the item; the lock screen's scrubber and the sheet's both land here.
  func seek(to seconds: Double) {
    settleFade()
    let target = min(max(0, seconds), max(0, duration))
    seeks += 1
    engine.seek(to: CMTime(seconds: target, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
      Task { @MainActor in self?.landed() }
    }
    elapsed = target
    tellCenter()
    if !isPlaying { keep() }
  }

  /// A video's picture following the finger along the scrubber: the nearest frame the file can
  /// show quickly, one seek at a time, so the picture keeps up rather than queueing behind it.
  /// The place lands exactly on release (`seek`).
  func scrub(to seconds: Double) {
    guard current?.video == true, seeks == 0 else { return }
    let target = min(max(0, seconds), max(0, duration))
    let slack = CMTime(seconds: 0.5, preferredTimescale: 600)
    seeks += 1
    engine.seek(to: CMTime(seconds: target, preferredTimescale: 600), toleranceBefore: slack, toleranceAfter: slack) { [weak self] _ in
      Task { @MainActor in self?.landed() }
    }
  }

  /// Back or on within the item, as a recording's skip goes.
  func skip(by seconds: Double) { seek(to: elapsed + seconds) }

  private func landed() { seeks = max(0, seeks - 1) }

  private func tick(_ time: CMTime) {
    // A place kept from the last launch has no file loaded until it plays; its clock stands.
    guard current != nil, engine.currentItem != nil, seeks == 0 else { return }
    elapsed = max(0, time.seconds.isFinite ? time.seconds : 0)
    if let length = engine.currentItem?.duration.seconds, length.isFinite, length != duration {
      duration = length
      tellCenter()
    }
    if abs(elapsed - keptAt) >= Self.keepEvery { keep() }
    fadeIfEnding()
  }

  /// A song within `crossfade` of its end starts the song after it on the other player, silent,
  /// and the two volumes cross (`fadeTick`). The queue moves to the next song as the fade begins,
  /// as Apple Music's does, so the controls and the lock screen name the song coming in. Only song
  /// to song: a recitation runs verse after verse without a gap, and a Library recording ends and
  /// starts as it always has.
  private func fadeIfEnding() {
    guard isPlaying, fadingOut == nil, next == nil, repeats != .one,
          let playing = current, playing.isSong, duration > 0 else { return }
    let following: Int? = index + 1 < queue.count ? index + 1 : repeats == .all ? 0 : nil
    guard let following, queue[following].isSong, queue[following].id != playing.id else { return }
    let left = duration - elapsed
    guard left <= Self.crossfade, left >= Self.crossfadeLeast else { return }
    let outgoing = engine
    engine = spare
    spare = outgoing
    watch(engine, from: outgoing)
    // Silent before it loads, so the song coming in never sounds at full before its fade.
    engine.volume = 0
    load(following)
    fadingOut = outgoing
    fadeSpan = left
    // In the common modes, so a list scrolled during the fade does not hold it.
    let timer = Timer(timeInterval: 0.05, repeats: true) { [weak self] _ in
      MainActor.assumeIsolated { self?.fadeTick() }
    }
    RunLoop.main.add(timer, forMode: .common)
    fadeTimer = timer
  }

  /// The two volumes at this moment of a fade, each read from its own song's clock, so a song
  /// coming in that is still loading fades in from when it starts rather than jumping in.
  private func fadeTick() {
    guard let out = fadingOut else { return }
    let curve = { (p: Double) in Float(sin(min(1, max(0, p)) * .pi / 2)) }
    let length = out.currentItem?.duration.seconds ?? 0
    let left = length.isFinite ? length - out.currentTime().seconds : 0
    let coming = engine.currentTime().seconds
    out.volume = curve(left / fadeSpan)
    engine.volume = curve(coming / fadeSpan)
    if coming >= fadeSpan { settleFade() }
  }

  /// Ends a fade where one runs: the song fading out stops and the song in plays at full. A pause,
  /// a seek, a step or a stop does this first, so two songs never play past it.
  private func settleFade() {
    guard let out = fadingOut else { return }
    fadingOut = nil
    fadeTimer?.invalidate()
    fadeTimer = nil
    out.pause()
    out.replaceCurrentItem(with: nil)
    out.volume = 1
    engine.volume = 1
  }

  /// Plays `items` from `start`, each after the one before, then whatever `then` gives.
  /// `shuffle` sets shuffle for the list (a recitation never shuffles); nil keeps it as it is.
  func play(_ items: [Item], from start: Int = 0, shuffle: Bool? = nil, then next: (@MainActor () -> [Item]?)? = nil) {
    guard items.indices.contains(start) else { return }
    base = items
    self.next = next
    if let shuffle { self.shuffle = shuffle }
    if next != nil { self.shuffle = false }
    if self.shuffle {
      queue = Self.shuffled(items, first: items[start])
      load(0)
    } else {
      queue = items
      load(start)
    }
  }

  /// A list in a new order of chance, the item playing first.
  private static func shuffled(_ items: [Item], first: Item) -> [Item] {
    [first] + items.filter { $0.id != first.id }.shuffled()
  }

  /// Shuffle on reorders the list with the current first; off brings the list's own order back.
  func setShuffle(_ on: Bool) {
    shuffle = on
    guard let playing = current else { return }
    queue = on ? Self.shuffled(base, first: playing) : base
    index = queue.firstIndex { $0.id == playing.id } ?? 0
    keep()
  }

  /// Off, the list, the one track, round again.
  func cycleRepeat() {
    repeats = switch repeats {
    case .off: .all
    case .all: .one
    case .one: .off
    }
    keep()
  }

  /// The items after the one playing, as the queue holds them.
  var playingNext: [Item] { queue.indices.contains(index + 1) ? Array(queue[(index + 1)...]) : [] }

  /// Sets an item to play after the one playing, as Music's Play Next does, taking it from
  /// wherever it stood in the list. With nothing playing, or a recitation, which runs on to its
  /// next sura, it plays now.
  func playNext(_ item: Item) {
    guard let playing = current, next == nil, playing.verse == nil else { play([item]); return }
    guard playing.id != item.id else { return }
    var list = queue.filter { $0.id != item.id }
    let at = list.firstIndex { $0.id == playing.id } ?? 0
    list.insert(item, at: at + 1)
    queue = list
    index = at
    base.removeAll { $0.id == item.id }
    base.insert(item, at: base.firstIndex { $0.id == playing.id }.map { $0 + 1 } ?? base.endIndex)
    keep()
  }

  /// Plays an item of the queue by its place.
  func jump(to i: Int) {
    guard queue.indices.contains(i) else { return }
    load(i)
  }

  /// Past three seconds in, the item again from its start; else the item before, or the start.
  func back() {
    if elapsed > Self.restartAfter || index == 0 {
      restart()
    } else {
      load(index - 1)
    }
  }

  /// The item again from its start. A file streamed without byte ranges can refuse a seek, which
  /// left the track playing on from where it was as though Back did nothing: where the seek does
  /// not land, the item is loaded again from its start.
  private func restart() {
    settleFade()
    let playing = index
    seeks += 1
    engine.seek(to: .zero, toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] landed in
      Task { @MainActor in
        guard let self else { return }
        self.landed()
        if !landed, self.index == playing { self.load(playing) }
      }
    }
    elapsed = 0
    if !isPlaying { resume() }
    tellCenter()
  }

  /// The item after, or what follows the queue.
  func forward() { advance() }

  func toggle() { isPlaying ? pause() : resume() }

  func pause() {
    settleFade()
    engine.pause()
    isPlaying = false
    tellCenter()
    keep()
  }

  func resume() {
    guard let item = current else { return }
    // A place kept from the last launch: its file loads now, from where it was left. An item that
    // failed (no connection) is one the engine never plays again, so its file is made anew, from
    // the same moment.
    if engine.currentItem == nil || engine.currentItem?.status == .failed { prepare(item, from: elapsed) }
    engine.play()
    isPlaying = true
    tellCenter()
  }

  func stop() {
    settleFade()
    engine.replaceCurrentItem(with: nil)
    ahead.keep(playing: nil, upcoming: [])
    observeEnd(of: nil)
    next = nil
    queue = []
    base = []
    index = 0
    isPlaying = false
    elapsed = 0
    duration = 0
    showsNowPlaying = false
    MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
    keep()
  }

  /// A call or another app's audio took the session, and the system paused the sound: the controls
  /// pause with it. When it ends and the system says to resume, what was playing plays on.
  private func interrupted(_ type: AVAudioSession.InterruptionType?, resumes: Bool) {
    guard let type else { return }
    switch type {
    case .began:
      pausedByInterruption = isPlaying
      if isPlaying { pause() }
    case .ended:
      if pausedByInterruption, resumes {
        try? AVAudioSession.sharedInstance().setActive(true)
        resume()
      }
      pausedByInterruption = false
    @unknown default:
      break
    }
  }

  /// At an item's end: the one track again, or on.
  private func ended() {
    if repeats == .one, next == nil {
      seek(to: 0)
      engine.play()
      isPlaying = true
      tellCenter()
    } else {
      advance()
    }
  }

  /// The item after; past the list's end, what follows it (a recitation's next sura), or the
  /// list again with repeat, else the music ends where it is, paused at the last.
  private func advance() {
    if index + 1 < queue.count {
      load(index + 1)
    } else if let following = next?(), !following.isEmpty {
      queue = following
      base = following
      load(0)
    } else if next != nil {
      stop()
    } else if repeats == .all, !queue.isEmpty {
      load(0)
    } else {
      pause()
      seek(to: 0)
    }
  }

  private func load(_ i: Int) {
    settleFade()
    index = i
    guard let item = current else { return }
    prepare(item, from: item.start)
    engine.play()
    isPlaying = true
    duration = item.length ?? 0
    tellCenter()
    keep()
  }

  /// The item's file in the player, from `start` seconds where it is given, with the session set
  /// for it.
  private func prepare(_ item: Item, from start: Double?) {
    // Activating the session can block, so it leaves the main thread; playback begins in the
    // meantime and the session is active by the time sound reaches the output.
    let video = item.video
    Task.detached(priority: .userInitiated) {
      try? AVAudioSession.sharedInstance().setCategory(.playback, mode: video ? .moviePlayback : .default)
      try? AVAudioSession.sharedInstance().setActive(true)
    }
    // A verse fetched ahead plays from the phone; the verses after it are fetched now.
    let playerItem = AVPlayerItem(url: ahead.file(for: item.url) ?? item.url)
    fetchAhead(after: item)
    let request = UUID()
    preparation = request
    statusObserver = playerItem.observe(\.status) { [weak self] observed, _ in
      let status = observed.status
      Task { @MainActor in
        guard let self, self.preparation == request, self.engine.currentItem != nil else { return }
        self.changed(status)
      }
    }
    observeEnd(of: playerItem)
    engine.replaceCurrentItem(with: playerItem)
    if let voice = item.checkReciter, let key = item.verse {
      Task { [weak self] in
        guard await Recitation.missing(key, reciter: voice),
              let self, self.preparation == request, self.isPlaying,
              self.engine.currentItem?.status == .unknown else { return }
        self.statusObserver = nil
        self.engine.replaceCurrentItem(with: nil)
        self.unrecorded()
      }
    }
    elapsed = 0
    seeks = 0
    pendingStart = nil
    if let start, start > 0 {
      // The clock shows the moment at once; the seek waits for the item (`changed`).
      seeks += 1
      pendingStart = start
      elapsed = start
    }
  }

  /// The verses after `item` in the list, while it is a verse of a recitation; anything else lets
  /// go of what was fetched. A sura's last verses fetch none past its end, where the next sura is
  /// only asked for once it comes.
  private func fetchAhead(after item: Item) {
    guard item.verse != nil, let at = queue.firstIndex(where: { $0.id == item.id }) else {
      ahead.keep(playing: nil, upcoming: [])
      return
    }
    let upcoming = queue[(at + 1)...].prefix(Ahead.most).map(\.url)
    ahead.keep(playing: item.url, upcoming: Array(upcoming))
  }

  /// What the player keeps on the phone between launches, as the site's `ws.music.place`: the
  /// list as it plays and as it was chosen, the place in it and in the item, shuffle and repeat.
  private struct KeptPlace: Codable {
    var queue: [Item]
    var base: [Item]
    var index: Int
    var elapsed: Double
    var duration: Double
    var shuffle: Bool
    var repeats: Repeat
    /// When anything last played, paused or was chosen; nil in a place kept before it was.
    var playedAt: Date?
  }

  private static let keptKey = "ws.music.place"
  /// How long a place is kept after anything last played, in seconds: a return within it finds the
  /// player where it was left, and a later one finds none, as the site keeps it (`PLAYER_KEPT_FOR`).
  static let keptFor: TimeInterval = 60 * 60
  /// When the listener last played, paused or chose: what `keptFor` counts from. A place brought
  /// back from the last launch keeps that launch's time until it is played.
  @ObservationIgnored private var playedAt: Date?
  /// How far the item moves between keepings of its place while it plays, in seconds.
  private static let keepEvery: Double = 5
  /// The place last kept, so the clock keeps it only every few seconds.
  @ObservationIgnored private var keptAt: Double = 0

  /// Keeps the place, or forgets it with nothing in the player. A recitation is not kept: it runs
  /// on from the reader, which keeps its own place, and a song kept from before it would come back
  /// in its stead. Every keeping follows something the listener did or heard, and marks when, but
  /// the one as the app leaves (`leaving`), which marks it only while something plays.
  private func keep(leaving: Bool = false) {
    keptAt = elapsed
    if isPlaying || !leaving { playedAt = .now }
    guard let item = current, next == nil, item.verse == nil else {
      UserDefaults.standard.removeObject(forKey: Self.keptKey)
      return
    }
    let place = KeptPlace(
      queue: queue, base: base, index: index, elapsed: elapsed, duration: duration,
      shuffle: shuffle, repeats: repeats, playedAt: playedAt
    )
    if let data = try? JSONEncoder().encode(place) { UserDefaults.standard.set(data, forKey: Self.keptKey) }
  }

  /// Back in the app with the player paused since longer ago than `keptFor`, what it held goes,
  /// the mini player with it, as a relaunch would not bring it back. A recitation goes too.
  private func forgetIfStale() {
    guard current != nil, !isPlaying else { return }
    if let playedAt, Date.now.timeIntervalSince(playedAt) <= Self.keptFor { return }
    stop()
  }

  /// The place the last launch left, paused, its file not loaded until it plays (`resume`), so a
  /// launch neither plays nor takes the sound from another app.
  private func restore() {
    guard let data = UserDefaults.standard.data(forKey: Self.keptKey),
          let place = try? JSONDecoder().decode(KeptPlace.self, from: data),
          place.queue.indices.contains(place.index) else { return }
    guard let played = place.playedAt, Date.now.timeIntervalSince(played) <= Self.keptFor else {
      UserDefaults.standard.removeObject(forKey: Self.keptKey)
      return
    }
    playedAt = played
    queue = place.queue
    base = place.base.isEmpty ? place.queue : place.base
    index = place.index
    shuffle = place.shuffle
    repeats = place.repeats
    elapsed = max(0, place.elapsed)
    keptAt = elapsed
    duration = place.duration > 0 ? place.duration : place.queue[place.index].length ?? 0
    isPlaying = false
  }

  /// The item ready, it moves to the moment asked for; failed (no connection), it pauses rather
  /// than seeming to play.
  private func changed(_ status: AVPlayerItem.Status) {
    switch status {
    case .failed:
      if current?.skipsWhenMissing == true {
        unrecorded()
      } else {
        misses = 0
        pause()
      }
    case .readyToPlay:
      misses = 0
      guard let start = pendingStart else { return }
      pendingStart = nil
      engine.seek(to: CMTime(seconds: start, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
        Task { @MainActor in self?.landed() }
      }
    default:
      break
    }
  }

  /// A verse of a recitation in progress with no file yet. In front, the recitation pauses there
  /// and an alert says so, offering every verse the reciter has (`RecordedSheet`). Out of sight
  /// (the lock screen), nothing can be asked, so it passes over them, and a run of them stops it
  /// rather than walking the whole Quran. The site says the same (`UNRECORDED`).
  private func unrecorded() {
    guard let item = current else { return }
    if UIApplication.shared.applicationState != .active, misses < Self.maxMisses {
      misses += 1
      advance()
      return
    }
    pause()
    let voice = item.subtitle
    let verse = item.verse.map { $0.verse == 0 ? String(localized: "its Basmalah") : $0.description } ?? item.title
    let alert = UIAlertController(
      title: String(localized: "Not recorded yet"),
      message: String(localized: "\(voice) has not recorded \(verse) yet."),
      preferredStyle: .alert
    )
    misses = 0
    // Every verse the reciter has, to play together: a recitation in progress is vast and its
    // gaps are many, so one verse on at a time walks into the next gap.
    alert.addAction(UIAlertAction(title: String(localized: "Browse All"), style: .default) { [weak self] _ in
      MainActor.assumeIsolated {
        guard let self else { return }
        RecordedSheet.present(on: self)
      }
    })
    let voices = Catalog.shared.reciters.filter { $0.id != ReaderSettings.shared.reciter }
    if let key = item.verse, !voices.isEmpty {
      alert.addAction(UIAlertAction(title: String(localized: "Switch Reciter"), style: .default) { [weak self] _ in
        MainActor.assumeIsolated {
          guard let self, self.current == item else { return }
          self.chooseReciter(voices, at: key)
        }
      })
    }
    alert.addAction(UIAlertAction(title: String(localized: "OK"), style: .cancel))
    Self.present(alert)
  }

  private func chooseReciter(_ voices: [Reciter], at key: VerseKey) {
    let choices = UIAlertController(title: String(localized: "Switch Reciter"), message: nil, preferredStyle: .alert)
    for voice in voices {
      let name = "\(voice.shown) (\(NowPlaying.languageLabel(voice.language)))"
      let title = voice.isInProgress ? String(localized: "\(name), in progress") : name
      choices.addAction(UIAlertAction(title: title, style: .default) { [weak self] _ in
        MainActor.assumeIsolated {
          guard let self, self.current?.verse == key else { return }
          ReaderSettings.shared.reciter = voice.id
          ReaderSettings.shared.showLanguage(of: voice)
          Recitation.play(key.chapter, from: key.verse, includeOpening: false, on: self)
        }
      })
    }
    choices.addAction(UIAlertAction(title: String(localized: "Cancel"), style: .cancel))
    Self.present(choices)
  }

  /// A controller over whatever is on screen, atop any sheet: a recitation reaches a verse
  /// wherever the reader has gone since starting it, Now Playing included.
  static func present(_ controller: UIViewController) {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    guard let scene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first,
          var top = scene.keyWindow?.rootViewController else { return }
    while let next = top.presentedViewController, !next.isBeingDismissed { top = next }
    // One alert at a time: a second miss while one is up adds nothing.
    guard !(top is UIAlertController) else { return }
    top.present(controller, animated: true)
  }

  /// Watches only this player's item for its end, so another player's never moves the queue.
  private func observeEnd(of item: AVPlayerItem?) {
    if let endObserver { NotificationCenter.default.removeObserver(endObserver) }
    endObserver = nil
    guard let item else { return }
    endObserver = NotificationCenter.default.addObserver(
      forName: AVPlayerItem.didPlayToEndTimeNotification, object: item, queue: .main
    ) { [weak self] _ in
      MainActor.assumeIsolated { self?.ended() }
    }
  }

  /// The lock screen and Control Center: what plays, how long it is, where it is and whether it
  /// moves, so their scrubber keeps time.
  private func tellCenter() {
    guard let item = current else { return }
    let center = MPRemoteCommandCenter.shared()
    let skips = item.work != nil
    center.skipForwardCommand.isEnabled = skips
    center.skipBackwardCommand.isEnabled = skips
    center.nextTrackCommand.isEnabled = !skips
    center.previousTrackCommand.isEnabled = !skips
    var info: [String: Any] = [
      MPMediaItemPropertyTitle: item.title,
      MPMediaItemPropertyArtist: item.subtitle,
      MPNowPlayingInfoPropertyElapsedPlaybackTime: elapsed,
      MPNowPlayingInfoPropertyPlaybackRate: isPlaying ? 1.0 : 0.0,
    ]
    if duration > 0 { info[MPMediaItemPropertyPlaybackDuration] = duration }
    if let album = item.album { info[MPMediaItemPropertyAlbumTitle] = album }
    if let url = item.artwork {
      if let image = covers[url] {
        info[MPMediaItemPropertyArtwork] = Self.artwork(image)
      } else {
        loadCover(url)
      }
    } else if let mark = Self.markCover {
      // Without a cover, the app's icon, so the lock screen is never blank.
      info[MPMediaItemPropertyArtwork] = Self.artwork(mark)
    }
    MPNowPlayingInfoCenter.default().nowPlayingInfo = info
  }

  /// The lock screen's artwork where what plays has none: the app's own icon, as the system shows
  /// an app's sound without art, rather than a tile of our own; where the icon cannot be read, the
  /// mark on the page's black, as the icon stands.
  private static let markCover: UIImage? = {
    if let icon = appIcon { return icon }
    return MainActor.assumeIsolated {
      let side = WSTokens.Space.xl * 15
      let tile = ZStack {
        Color.black
        Image("Mark").resizable().scaledToFit().frame(width: side * 0.45, height: side * 0.45)
      }
      .frame(width: side, height: side)
      .environment(\.colorScheme, .dark)
      let renderer = ImageRenderer(content: tile)
      renderer.scale = 1
      return renderer.uiImage
    }
  }()

  /// The app's icon as the bundle names it: the largest of its primary icon's files.
  private static var appIcon: UIImage? {
    let icons = Bundle.main.infoDictionary?["CFBundleIcons"] as? [String: Any]
    let primary = icons?["CFBundlePrimaryIcon"] as? [String: Any]
    let files = primary?["CFBundleIconFiles"] as? [String] ?? []
    for name in files.reversed() + ["AppIcon"] {
      if let image = UIImage(named: name) { return image }
    }
    return nil
  }

  /// The lock screen's artwork, by its address, read once: a sura's cover serves all its verses.
  @ObservationIgnored private var covers: [URL: UIImage] = [:]
  @ObservationIgnored private var coverLoading: URL?

  /// The artwork as the center asks for it, off the main thread: made outside the player, so the
  /// handler is not bound to the main actor, which crashed when the center called it.
  nonisolated private static func artwork(_ image: UIImage) -> MPMediaItemArtwork {
    MPMediaItemArtwork(boundsSize: image.size) { _ in image }
  }

  /// Reads a cover for the lock screen, from the app or the network, and tells the center again.
  private func loadCover(_ url: URL) {
    guard coverLoading != url else { return }
    coverLoading = url
    Task {
      let data: Data? = url.isFileURL ? try? Data(contentsOf: url) : try? await URLSession.shared.data(from: url).0
      if coverLoading == url { coverLoading = nil }
      guard let data, let image = UIImage(data: data) else { return }
      covers[url] = image
      tellCenter()
    }
  }
}
