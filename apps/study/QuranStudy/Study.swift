import Foundation
import Observation
import StudyContent
import StudyKit
import StudyLegacy

/// How the reader sets a passage: its verses' words flowed as lines, or its verses as text. The
/// names are the kept setting's values.
enum ReadLayout: String {
  case grid, list
}

/// What every screen shares: the phone's copy of the Quran, the passage being studied and its
/// words, what the person has marked, and what they hold of the app's products.
@MainActor @Observable
final class Study {
  enum Stage {
    /// No copy of the Quran is held yet and one is being fetched.
    case waiting
    /// None is held and none could be fetched.
    case failed
    case ready
  }

  /// The app's tabs, kept to three: the home, which the reader opens out of, the passage
  /// practiced, and what was saved. The reader and the drills are not tabs of their own.
  enum Tab: Hashable {
    case home, practice, saved
  }

  private(set) var stage: Stage = .waiting
  var tab: Tab = .home
  /// Whether the reader stands over the home.
  var showsReader = false
  /// The drill open over Practice, none while Practice itself is in view.
  var drill: [Drill] = []
  /// The word whose sheet is up, from the reader's words or the starred list.
  var word: StudyWord?
  private(set) var chapters: [StudyChapter] = []
  /// Every root of the Quran's words, the most used first; none until the home asks for them.
  private(set) var roots: [StudyRoot] = []
  /// The roots by their letters, for a word's own.
  @ObservationIgnored private var rootsByLetters: [String: StudyRoot] = [:]
  /// Counts each copy of the Quran read, so what was drawn from an older one is drawn again.
  private(set) var copy = 0
  private(set) var passage: Passage
  /// The passage's verses and its words, in the Quran's order.
  private(set) var verses: [StudyVerse] = []
  private(set) var words: [StudyWord] = [] {
    didSet {
      wordsByVerse = Dictionary(grouping: words, by: \.key.verse).mapValues { $0.sorted { $0.key < $1.key } }
    }
  }
  /// The passage's words under their verse, in the verse's order, kept with `words` so a screen
  /// that sets a verse's words has them on its first pass: grouped by the screen a pass later,
  /// a grid laid out empty stayed empty.
  private(set) var wordsByVerse: [Int: [StudyWord]] = [:]
  /// The verse at the top of Read, as it is scrolled, for the bar to say and the suras' sheet to
  /// start from.
  var place: VerseRef? {
    didSet {
      // Only a verse stood on is kept: the reader leaving the screen reports none, which is
      // not the person leaving their place.
      guard let verse = place?.verse, verse != stood else { return }
      stood = verse
      defaults.set(verse, forKey: Self.stoodKey)
    }
  }
  /// The verse of the passage last stood on in the reader, kept between launches, so the home
  /// can say where the person was and take them back; none until they have read past the top.
  private(set) var stood: Int?
  /// Whether the sheet of suras is up: one sheet over the tabs, raised by any screen's title.
  var choosing = false
  /// Whether the sheet of the verses studied is up, raised from a drill's menu.
  var ranging = false
  /// A verse Read is to land on, set by whatever opens one and cleared once it stands there.
  var landing: VerseRef?
  /// How Read sets the passage: its verses as text, or their words in a grid.
  var layout: ReadLayout {
    didSet { defaults.set(layout.rawValue, forKey: Self.layoutKey) }
  }
  /// Counts each change of `words`, so a drill under way knows to deal again.
  private(set) var reading = 0
  private(set) var progress = StudyProgress()
  private(set) var support: Support = .none
  /// Whether the old app's file is on this phone, so the person came here by an update.
  private(set) var cameFromEarlier = false
  /// Whether the welcome has been seen through.
  private(set) var welcomed: Bool
  /// How a deck is dealt, for both drills.
  var deck: Deck.Options {
    didSet { keep(deck, as: Self.deckKey) }
  }

  @ObservationIgnored private let store: QuranStore
  @ObservationIgnored private let defaults: UserDefaults
  @ObservationIgnored private let file = ProgressFile(StudyProgress.fileURL)
  @ObservationIgnored private var started = false
  @ObservationIgnored private var saving: Task<Void, Never>?
  /// Counts each change of `progress`, so an older copy is never written over a newer one.
  @ObservationIgnored private var edits = 0
  /// Counts each passage asked for, so the last one asked for is the one that stands.
  @ObservationIgnored private var asked = 0
  /// The copy `roots` was counted from.
  @ObservationIgnored private var rootsCopy = 0

  private static let passageKey = "study.passage"
  private static let deckKey = "study.deck"
  private static let welcomedKey = "study.welcomed"
  private static let layoutKey = "study.layout"
  private static let stoodKey = "study.stood"

  init(site: URL, defaults: UserDefaults = .standard) {
    store = QuranStore(site: site)
    self.defaults = defaults
    passage = Self.kept(Passage.self, from: defaults, as: Self.passageKey) ?? Passage(chapter: 1, verses: 1...7)
    deck = Self.kept(Deck.Options.self, from: defaults, as: Self.deckKey) ?? Deck.Options()
    welcomed = defaults.bool(forKey: Self.welcomedKey)
    layout = defaults.string(forKey: Self.layoutKey).flatMap(ReadLayout.init(rawValue:)) ?? .grid
    stood = (defaults.object(forKey: Self.stoodKey) as? Int).flatMap { passage.verses.contains($0) ? $0 : nil }
  }

  /// The sura the passage is in.
  var chapter: StudyChapter? { chapters.first { $0.number == passage.chapter } }

  /// The sura's name as a title says it, its number where it has no name.
  var suraName: String {
    let name = chapter?.english ?? ""
    return name.isEmpty ? String(localized: "Sura \(passage.chapter)") : name
  }

  /// Whether the passage is its whole sura.
  var isWholeSura: Bool {
    passage.verses.lowerBound == 1 && passage.verses.upperBound == (chapter?.verses ?? passage.verses.upperBound)
  }

  // MARK: Launch

  /// Reads what the old app left, once, then what the person has marked, then opens the Quran.
  /// Runs once however often the root comes into view.
  func start() async {
    guard !started else { return }
    started = true
    watchSupport()
    let file = file
    // The old app's file is large and Realm reads it whole, so it is read off the main thread.
    let found = await Task.detached(priority: .userInitiated) {
      EarlierStudy.adoptOnce()
      let earlier = FileManager.default.fileExists(atPath: EarlierStudy.oldFile.path)
      return (earlier, file.load())
    }.value
    cameFromEarlier = found.0
    progress = found.1
    await open()
  }

  /// Tries again after a first fetch that failed.
  func retry() async {
    guard stage == .failed else { return }
    stage = .waiting
    await open()
  }

  /// A copy already held is read at once and checked against the site behind the screens; with
  /// none held the screens wait for the first one.
  private func open() async {
    if await store.version() != nil, await read() {
      stage = .ready
      if case .taken? = try? await store.sync() { _ = await read() }
    } else {
      do {
        _ = try await store.sync()
        stage = await read() ? .ready : .failed
      } catch {
        stage = .failed
      }
    }
  }

  private func read() async -> Bool {
    do {
      let chapters = try await store.chapters()
      guard let first = chapters.first?.passage else { return false }
      self.chapters = chapters
      copy += 1
      // A passage kept from an earlier launch is held to its sura as it now stands.
      let kept = chapters.first { $0.number == passage.chapter }?
        .passage(from: passage.verses.lowerBound, to: passage.verses.upperBound)
      let passage = kept ?? first
      let fresh = try await store.words(in: passage)
      verses = try await store.verses(in: passage)
      self.passage = passage
      // Words that came back the same leave a drill under way as it is.
      if fresh != words || reading == 0 {
        words = fresh
        reading += 1
      }
      return true
    } catch {
      return false
    }
  }

  // MARK: The passage

  func choose(_ passage: Passage) async {
    guard passage != self.passage else { return }
    asked += 1
    let mine = asked
    guard let fresh = try? await store.words(in: passage),
      let verses = try? await store.verses(in: passage), mine == asked
    else { return }
    self.passage = passage
    self.verses = verses
    words = fresh
    reading += 1
    place = nil
    stood = nil
    defaults.removeObject(forKey: Self.stoodKey)
    keep(passage, as: Self.passageKey)
  }

  /// Where the passage stands, for a bar's second line and the home's tile: the verse last
  /// stood on where that is followed, else the sura's number and the verses studied.
  func standing(following: Bool) -> String {
    if following, let verse = place?.verse ?? stood {
      return String(localized: "Sura \(passage.chapter), verse \(verse)")
    }
    return isWholeSura
      ? String(localized: "Sura \(passage.chapter)")
      : String(localized: "Sura \(passage.chapter), verses \(passage.verses.lowerBound) to \(passage.verses.upperBound)")
  }

  /// Opens the reader where the person last stood in the passage.
  func resume() {
    if let stood { landing = VerseRef(chapter: passage.chapter, verse: stood) }
    showsReader = true
  }

  /// How far through the passage the person last stood, none before they have read past its top.
  var reached: Double? {
    guard let stood else { return nil }
    let verses = passage.verses
    return Double(stood - verses.lowerBound + 1) / Double(max(verses.count, 1))
  }

  /// Opens a sura whole in the reader, from its top unless it is the one already studied.
  func read(_ chapter: StudyChapter) async {
    if let whole = chapter.passage { await choose(whole) }
    showsReader = true
  }

  // MARK: Marks

  func mark(_ word: WordKey, _ mark: Mark, in drill: Drill) {
    progress[drill][word] = mark
    changed()
  }

  func isStarred(_ word: WordKey) -> Bool { progress.starred.contains(word) }

  func toggleStar(_ word: WordKey) {
    if progress.starred.contains(word) {
      progress.starred.remove(word)
    } else {
      progress.starred.insert(word)
    }
    changed()
  }

  /// The sura before the passage's and the one after it, where there is one.
  func neighbor(_ step: Int) -> StudyChapter? {
    chapters.first { $0.number == passage.chapter + step }
  }

  /// Opens a verse in the reader, from wherever it is asked for: its sura whole, landed on the
  /// verse, with a word's sheet put away.
  func open(_ verse: VerseRef) async {
    if let whole = chapters.first(where: { $0.number == verse.chapter })?.passage { await choose(whole) }
    landing = verse
    word = nil
    tab = .home
    showsReader = true
  }

  // MARK: Roots

  /// Counts the roots from the copy held, once for each copy.
  func loadRoots() async {
    guard rootsCopy != copy else { return }
    let asked = copy
    guard let counted = try? await store.roots(), asked == copy else { return }
    roots = counted
    rootsByLetters = Dictionary(counted.map { ($0.letters, $0) }) { first, _ in first }
    rootsCopy = asked
  }

  /// The root a word grows from, as counted over the whole Quran; none for a word with no root
  /// and until the roots are counted.
  func root(of word: StudyWord) -> StudyRoot? {
    guard let letters = word.root?.trimmingCharacters(in: .whitespacesAndNewlines), !letters.isEmpty else { return nil }
    return rootsByLetters[letters]
  }

  /// Every word of the Quran from a root, in the Quran's order.
  func words(of root: StudyRoot) async -> [StudyWord] {
    (try? await store.words(root: root.letters)) ?? []
  }

  /// A word drawn from the whole Quran by a number, the same word for the same number: one of
  /// the words of a root of three letters or more, so a day's word is never a particle and its
  /// sheet has a family to show. None until the roots are counted.
  func word(drawn number: Int) async -> StudyWord? {
    let full = roots.filter { $0.letters.split(separator: " ").count >= 3 }
    guard !full.isEmpty else { return nil }
    let root = full[Int(number.magnitude % UInt(full.count))]
    let words = await words(of: root).filter(\.isStudied)
    guard !words.isEmpty else { return nil }
    // A second number from the first, so the days do not walk a root's words in order.
    return words[Int((number.magnitude &* 2_654_435_761) % UInt(words.count))]
  }

  /// The verse at an address where the passage holds it, with no read of the copy.
  func held(_ ref: VerseRef) -> StudyVerse? {
    verses.first { $0.ref == ref }
  }

  /// The verse at an address, from the passage where it is in it, else from the copy.
  func verse(at ref: VerseRef) async -> StudyVerse? {
    if let held = held(ref) { return held }
    return try? await store.verses(at: [ref]).first
  }

  /// A verse's words in its order, from the passage where it is in it, else from the copy.
  func words(in ref: VerseRef) async -> [StudyWord] {
    if ref.chapter == passage.chapter, let held = wordsByVerse[ref.verse] { return held }
    return (try? await store.words(in: Passage(chapter: ref.chapter, verses: ref.verse...ref.verse))) ?? []
  }

  func isBookmarked(_ verse: VerseRef) -> Bool { progress.bookmarks[verse] != nil }

  func toggleBookmark(_ verse: VerseRef) {
    if progress.bookmarks[verse] == nil {
      progress.bookmarks[verse] = .now
    } else {
      progress.bookmarks[verse] = nil
    }
    changed()
  }

  /// The verses a person bookmarked, the latest first.
  func bookmarkedVerses() async -> [StudyVerse] {
    let marks = progress.bookmarks
    let verses = (try? await store.verses(at: marks.keys)) ?? []
    return verses.sorted { (marks[$0.ref] ?? .distantPast, $1.ref) > (marks[$1.ref] ?? .distantPast, $0.ref) }
  }

  /// The words a person starred, anywhere in the Quran, in its order.
  func starredWords() async -> [StudyWord] {
    (try? await store.words(at: progress.starred)) ?? []
  }

  /// Writes the marks a moment after the last change, so a run of answers is one write.
  private func changed() {
    edits += 1
    saving?.cancel()
    saving = Task {
      try? await Task.sleep(for: .milliseconds(400))
      guard !Task.isCancelled else { return }
      let (file, progress, edit) = (file, progress, edits)
      Task.detached(priority: .utility) { file.save(progress, edit: edit) }
    }
  }

  /// Writes the marks now, as the app leaves the screen, where a write a moment later may never
  /// run.
  func flush() {
    saving?.cancel()
    saving = nil
    file.save(progress, edit: edits)
  }

  // MARK: The welcome

  func finishWelcome() {
    welcomed = true
    defaults.set(true, forKey: Self.welcomedKey)
  }

  // MARK: Support

  /// What the person holds now, and each change to it while the app runs, which also marks a
  /// purchase made outside the app as received.
  private func watchSupport() {
    Task {
      support = await Supporter.current()
      for await now in Supporter.changes() { support = now }
    }
  }

  // MARK: Kept choices

  private func keep<Value: Encodable>(_ value: Value, as key: String) {
    guard let data = try? JSONEncoder().encode(value) else { return }
    defaults.set(data, forKey: key)
  }

  private static func kept<Value: Decodable>(_ type: Value.Type, from defaults: UserDefaults, as key: String) -> Value? {
    defaults.data(forKey: key).flatMap { try? JSONDecoder().decode(type, from: $0) }
  }
}

/// The file of what a person has marked, written from any thread, one write at a time and never
/// an older copy over a newer one.
final class ProgressFile: @unchecked Sendable {
  private let url: URL
  private let lock = NSLock()
  private var written = 0

  init(_ url: URL) { self.url = url }

  /// What the file holds. One that cannot be read is set aside under another name rather than
  /// written over, and the person starts from nothing.
  func load() -> StudyProgress {
    lock.withLock {
      do {
        return try StudyProgress.load(from: url)
      } catch {
        let aside = url.deletingPathExtension().appendingPathExtension("unread.json")
        try? FileManager.default.removeItem(at: aside)
        try? FileManager.default.moveItem(at: url, to: aside)
        return StudyProgress()
      }
    }
  }

  func save(_ progress: StudyProgress, edit: Int) {
    lock.withLock {
      guard edit > written else { return }
      if (try? progress.save(to: url)) != nil { written = edit }
    }
  }
}
