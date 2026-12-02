import SwiftUI

/// Where a reading has got to, as a screen measures it (`Visit.reach`).
struct Reach: Sendable {
  var progress: Double?
  var reached: String?
}

/// Counts reading as history counts it (docs/Features/history.md): every look at a thing, left out
/// only where it passed by. A screen showing one thing (`readingVisit`) is open here while it
/// stands, and a clock, running only while something is open, adds a second of active time for
/// each second the app is in front and the reader is with it, within three minutes of their last
/// scroll or while its recitation or recording plays. A visit begins once its active time reaches
/// its kind's few seconds, then is kept every 30 seconds of active time after and as the screen
/// goes or the app leaves the front. A verse looked at within a sura is a visit of its own: at
/// once where the reader lands on it or acts on it (`noteVerse`), and once it has held the place
/// read for 10 seconds (`focus`). Coming back to the same thing within 30 minutes carries the
/// visit on (`History.continuing`).
@MainActor
final class VisitTracker {
  static let shared = VisitTracker()

  /// How long after the last scroll the reader still counts as reading.
  static let idle: TimeInterval = 3 * 60
  /// How much active time passes between one keeping of a visit and the next.
  static let every: TimeInterval = 30
  /// How long a verse holds the place read before it is a visit of its own.
  static let dwell: TimeInterval = 10

  /// One thing on screen, read.
  private final class Reading {
    let kind: HistoryKind
    let ref: String
    var visit: Visit
    /// Active seconds, the visit's own carried on included.
    var active: TimeInterval
    /// Whether the visit has begun, its threshold reached, so it is kept.
    var begun: Bool
    /// The active time when it was last kept.
    var kept: TimeInterval
    let reach: @MainActor () -> Reach?
    let listening: @MainActor () -> Bool
    /// The verse the reader is on within it (a sura's), as its reference, and how long it has
    /// held there; and the verses already kept as looked at while it stands.
    let focus: @MainActor () -> String?
    var focused: String?
    var held: TimeInterval = 0
    var noted: Set<String> = []

    init(kind: HistoryKind, ref: String, carried: Visit?, reach: @escaping @MainActor () -> Reach?, listening: @escaping @MainActor () -> Bool, focus: @escaping @MainActor () -> String?) {
      self.kind = kind
      self.ref = ref
      self.reach = reach
      self.listening = listening
      self.focus = focus
      if let carried {
        visit = carried
        active = TimeInterval(carried.seconds)
        begun = true
        kept = active
      } else {
        visit = Visit(id: UUID(), kind: kind, ref: ref, startedAt: .now, lastAt: .now, seconds: 0)
        active = 0
        begun = false
        kept = 0
      }
    }
  }

  private var readings: [UUID: Reading] = [:]
  private var front = true
  private var touched = Date.now
  private var clock: Task<Void, Never>?
  private var ticked = Date.now

  /// Whether this phone reports a scroll's movement (iOS 18), the sign the reader is still with
  /// the page. Before it, a reader is taken as with the page while it stands in front.
  private var knowsTouches: Bool {
    if #available(iOS 18, *) { return true }
    return false
  }

  /// A screen showing `kind` and `ref` came, under its own token.
  func open(_ token: UUID, kind: HistoryKind, ref: String, reach: @escaping @MainActor () -> Reach?, listening: @escaping @MainActor () -> Bool, focus: @escaping @MainActor () -> String? = { nil }) {
    guard kind.isValid(ref) else { return }
    close(token)
    touch()
    readings[token] = Reading(kind: kind, ref: ref, carried: History.shared.continuing(kind, ref), reach: reach, listening: listening, focus: focus)
    startClock()
  }

  /// The screen went: what it read is kept, if it was a visit.
  func close(_ token: UUID) {
    guard let reading = readings.removeValue(forKey: token) else { return }
    if reading.begun { keep(reading) }
    if readings.isEmpty {
      clock?.cancel()
      clock = nil
    }
  }

  /// The reader moved the page or pressed something on it.
  func touch() { touched = .now }

  /// A verse the reader landed on or acted on (opened, copied, shared, kept, asked about, played):
  /// a visit of it at once, however brief.
  func noteVerse(_ key: VerseKey) { note(.verse, key.description) }

  /// A look at `kind` and `ref` kept now: the reading of it open here begins and is kept, else the
  /// visit of it within the window grows, else a new one of no time yet is kept.
  func note(_ kind: HistoryKind, _ ref: String) {
    guard kind.isValid(ref), !History.shared.paused else { return }
    touch()
    if let reading = readings.values.first(where: { $0.kind == kind && $0.ref == ref }) {
      reading.visit.lastAt = .now
      reading.begun = true
      keep(reading)
      return
    }
    var visit = History.shared.continuing(kind, ref)
      ?? Visit(id: UUID(), kind: kind, ref: ref, startedAt: .now, lastAt: .now, seconds: 0)
    visit.lastAt = .now
    History.shared.record(visit)
  }

  /// The app came to the front or left it; leaving keeps every visit as it stands.
  func scene(active: Bool) {
    guard active != front else { return }
    front = active
    ticked = .now
    if active { touch() } else { for reading in readings.values where reading.begun { keep(reading) } }
  }

  /// History was forgotten or paused: what is open starts over as new visits, so nothing counted
  /// before carries into what is kept next.
  func restart() {
    for (token, reading) in readings {
      readings[token] = Reading(kind: reading.kind, ref: reading.ref, carried: nil, reach: reading.reach, listening: reading.listening, focus: reading.focus)
    }
  }

  private func startClock() {
    guard clock == nil else { return }
    ticked = .now
    clock = Task { @MainActor [weak self] in
      while !Task.isCancelled {
        try? await Task.sleep(for: .seconds(1))
        self?.tick()
      }
    }
  }

  private func tick() {
    let now = Date.now
    // A second at a time, at most two: a clock held back (the app suspended) adds nothing more.
    let step = min(2, max(0, now.timeIntervalSince(ticked)))
    ticked = now
    guard front, !History.shared.paused else { return }
    for reading in readings.values {
      let listening = reading.listening()
      guard listening || !knowsTouches || now.timeIntervalSince(touched) <= Self.idle else { continue }
      reading.active += step
      reading.visit.lastAt = now
      reading.visit.seconds = min(86_400, Int(reading.active))
      if listening { reading.visit.listened = true }
      if let reach = reading.reach() { reading.visit.reach(progress: reach.progress, reached: reach.reached) }
      // A verse that holds the place read is a look at it, once while this stands.
      if let verse = reading.focus() {
        if verse == reading.focused { reading.held += step } else { reading.focused = verse; reading.held = step }
        if reading.held >= Self.dwell, reading.noted.insert(verse).inserted { note(.verse, verse) }
      } else {
        reading.focused = nil
        reading.held = 0
      }
      if !reading.begun, reading.active >= reading.kind.threshold {
        reading.begun = true
        keep(reading)
      } else if reading.begun, reading.active - reading.kept >= Self.every {
        keep(reading)
      }
    }
  }

  private func keep(_ reading: Reading) {
    reading.kept = reading.active
    History.shared.record(reading.visit)
  }
}

extension View {
  /// Counts this screen as reading `kind` and `ref` while it stands (`VisitTracker`): `reach`
  /// says how far the reader has got, `listening` whether its recitation or recording plays, and
  /// `focus` the verse being read (a sura's), which is a look at it once it holds there.
  func readingVisit(
    _ kind: HistoryKind, _ ref: String,
    reach: @escaping @MainActor () -> Reach? = { nil },
    listening: @escaping @MainActor () -> Bool = { false },
    focus: @escaping @MainActor () -> String? = { nil }
  ) -> some View {
    modifier(ReadingVisit(kind: kind, ref: ref, reach: reach, listening: listening, focus: focus))
  }

  /// A scroll whose movement says the reader is still with the page, from iOS 18, where a scroll
  /// reports its geometry. Read coarsely, so a scroll's frames are not each a call.
  @ViewBuilder
  func countsReading() -> some View {
    if #available(iOS 18, *) {
      onScrollGeometryChange(for: Int.self) { Int($0.contentOffset.y / 48) } action: { _, _ in
        VisitTracker.shared.touch()
      }
    } else {
      self
    }
  }
}

private struct ReadingVisit: ViewModifier {
  let kind: HistoryKind
  let ref: String
  let reach: @MainActor () -> Reach?
  let listening: @MainActor () -> Bool
  let focus: @MainActor () -> String?
  @Environment(\.scenePhase) private var scenePhase
  @State private var token = UUID()

  func body(content: Content) -> some View {
    content
      .onAppear {
        VisitTracker.shared.scene(active: scenePhase == .active)
        VisitTracker.shared.open(token, kind: kind, ref: ref, reach: reach, listening: listening, focus: focus)
      }
      .onDisappear { VisitTracker.shared.close(token) }
      .onChange(of: scenePhase) { _, phase in VisitTracker.shared.scene(active: phase == .active) }
      // The same screen turned to another thing (the next sura in place) is another reading.
      .onChange(of: ref) { _, next in
        VisitTracker.shared.open(token, kind: kind, ref: next, reach: reach, listening: listening, focus: focus)
      }
  }
}
