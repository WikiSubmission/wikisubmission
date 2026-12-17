import SwiftUI
import WSTokens

/// A verse set out of its place, as the reader's verse sheet draws one (`VerseRow`): its key on the
/// card opening the verse's sheet (`open`), the translation, the languages the settings turn on and
/// its footnotes beneath. Learn sets the verses its study leans on with it, and the deck the verses
/// a card rests on. Until the verse is read, and where it cannot be, the card holds the words a
/// study quotes (`quoted`), so it never stands empty. A card's verse quotes none, so the deck reads
/// its verses ahead (`StudyVerses.readAhead`) and a verse read once stands whole at once.
/// Compact, it is the key and the translation alone, for verses set side by side to compare (a
/// verse sheet's related verses): the rest is a tap away on the verse's own sheet.
struct StudyVerse: View {
  let key: VerseKey
  var quoted: String = ""
  /// The translation alone, with no Arabic, other languages or footnotes.
  var compact = false
  /// The words of the translation to mark, where an answer points at part of the verse.
  var phrase: String?
  let open: (VerseKey) -> Void
  @State private var read: StudyVerses.Read?
  private let settings = ReaderSettings.shared

  var body: some View {
    let shown = read ?? StudyVerses.stored(key, compact: compact)
    VerseRow(
      verse: shown?.verse ?? standIn, footnotes: settings.footnotes ? (shown?.footnotes ?? []) : [],
      live: false, picked: false, about: { open(key) }, compact: compact, phrase: phrase
    )
    .task(id: key) { read = await StudyVerses.read(key, compact: compact) }
  }

  /// The quoted words standing in for the verse until it is read.
  private var standIn: Verse {
    Verse(
      chapterNumber: key.chapter, verseNumber: key.verse, arabic: "", transliterated: "",
      texts: [settings.primary: quoted]
    )
  }
}

/// The verses `StudyVerse` has read, by key and the languages read in, kept while the app runs:
/// a verse folded open again stands whole at once, and the deck reads a card's verses ahead so
/// they never open as bare keys waiting on the read. A failed read is not kept, so the next ask
/// tries again.
@MainActor
enum StudyVerses {
  struct Read: Sendable {
    let verse: Verse
    let footnotes: [String]
  }

  private static var kept: [String: Read] = [:]
  private static var reading: [String: Task<Read?, Never>] = [:]

  /// The verse as already read, if it has been, in the languages the settings name now.
  static func stored(_ key: VerseKey, compact: Bool) -> Read? {
    kept[id(key, languages(compact: compact), compact: compact)]
  }

  /// The verse, read once however many ask for it at a time; nil where it cannot be read.
  static func read(_ key: VerseKey, compact: Bool) async -> Read? {
    let asked = languages(compact: compact)
    let name = id(key, asked, compact: compact)
    if let held = kept[name] { return held }
    if let pending = reading[name] { return await pending.value }
    let task = Task { await fetch(key, asked, compact: compact) }
    reading[name] = task
    let result = await task.value
    reading[name] = nil
    if let result { kept[name] = result }
    return result
  }

  /// Reads the verses together ahead of their being shown, returning once every read has ended.
  static func readAhead(_ keys: [VerseKey], compact: Bool = false) async {
    let tasks = keys.map { key in Task { await read(key, compact: compact) } }
    for task in tasks { _ = await task.value }
  }

  /// The primary translation alone for a compact card, else with the others the settings turn on.
  private static func languages(compact: Bool) -> [Translation] {
    let settings = ReaderSettings.shared
    let primary = settings.primary
    return compact ? [primary] : [primary] + settings.additional.compactMap { if case .translation(let t) = $0 { t } else { nil } }
  }

  private static func id(_ key: VerseKey, _ languages: [Translation], compact: Bool) -> String {
    "\(key.description) \(languages.map(\.rawValue).joined(separator: ",")) \(compact)"
  }

  private static func fetch(_ key: VerseKey, _ languages: [Translation], compact: Bool) async -> Read? {
    guard let primary = languages.first else { return nil }
    async let row = QuranAPI.verse(key, in: languages)
    async let notes = footnotes(key, in: primary, skip: compact)
    guard let first = try? await row else { return nil }
    let verse = Verse(
      chapterNumber: key.chapter, verseNumber: key.verse,
      arabic: first["arabic"]?.stringValue ?? "", transliterated: first["transliterated"]?.stringValue ?? "",
      texts: Dictionary(uniqueKeysWithValues: languages.map { ($0, first[$0.rawValue]?.stringValue ?? "") })
    )
    return Read(verse: verse, footnotes: (try? await notes) ?? [])
  }

  /// The verse's footnotes, or none for a compact card, which shows none and so reads none.
  private static func footnotes(_ key: VerseKey, in translation: Translation, skip: Bool) async throws -> [String] {
    skip ? [] : try await QuranAPI.footnotes(key, in: translation)
  }
}
