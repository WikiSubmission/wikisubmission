import SwiftUI
import WSTokens

/// A verse set out of its place, as the reader's verse sheet draws one (`VerseRow`): its key on the
/// card opening the verse's sheet (`open`), the translation, the languages the settings turn on and
/// its footnotes beneath. Learn sets the verses its study leans on with it, and the deck the verses
/// a card rests on. Until the verse is read, and where it cannot be, the card holds the words a
/// study quotes (`quoted`), so it never stands empty; a card's verse has none and waits blank.
/// Compact, it is the key and the translation alone, for verses set side by side to compare (a
/// verse sheet's related verses): the rest is a tap away on the verse's own sheet.
struct StudyVerse: View {
  let key: VerseKey
  var quoted: String = ""
  /// The translation alone, with no Arabic, other languages or footnotes.
  var compact = false
  let open: (VerseKey) -> Void
  @State private var verse: Verse?
  @State private var footnotes: [String] = []
  private let settings = ReaderSettings.shared

  var body: some View {
    VerseRow(
      verse: verse ?? standIn, footnotes: settings.footnotes ? footnotes : [],
      live: false, picked: false, about: { open(key) }, compact: compact
    )
    .task(id: key) { await read() }
  }

  /// The quoted words standing in for the verse until it is read.
  private var standIn: Verse {
    Verse(
      chapterNumber: key.chapter, verseNumber: key.verse, arabic: "", transliterated: "",
      texts: [settings.primary: quoted]
    )
  }

  private func read() async {
    let primary = settings.primary
    let translations: [Translation] = compact ? [primary] : [primary] + settings.additional.compactMap { if case .translation(let t) = $0 { t } else { nil } }
    async let row = QuranAPI.verse(key, in: translations)
    async let notes = Self.footnotes(key, in: primary, skip: compact)
    guard let first = try? await row else { return }
    verse = Verse(
      chapterNumber: key.chapter, verseNumber: key.verse,
      arabic: first["arabic"]?.stringValue ?? "", transliterated: first["transliterated"]?.stringValue ?? "",
      texts: Dictionary(uniqueKeysWithValues: translations.map { ($0, first[$0.rawValue]?.stringValue ?? "") })
    )
    footnotes = (try? await notes) ?? []
  }

  /// The verse's footnotes, or none for a compact card, which shows none and so reads none.
  private static func footnotes(_ key: VerseKey, in translation: Translation, skip: Bool) async throws -> [String] {
    skip ? [] : try await QuranAPI.footnotes(key, in: translation)
  }
}
