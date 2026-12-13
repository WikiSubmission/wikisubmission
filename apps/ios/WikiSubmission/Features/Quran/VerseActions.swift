import SwiftUI
import WSTokens

/// What is done with verses as words: what Copy puts on the pasteboard, which Share sends and Text
/// holds as it is. Each verse as its own Copy has it, its key in brackets before its words and the
/// footnote marks left out, in the book's order whatever order they were chosen in, a blank line
/// between them, as the site joins them.
enum VerseCopy {
  /// Verses with their parts in the book's order, a blank line between each, so a pasted verse
  /// reads as its parts rather than one run of lines: the subtitle that stands before the verse
  /// (with Subtitles on), the key and the primary text, the Arabic, the other translations and
  /// the transliteration as the settings turn them on, then the verse's footnotes as the book
  /// prints them (with Footnotes on). The word by word is a way of setting the Arabic and adds
  /// nothing. `subtitles` and `footnotes` are by verse; a verse with neither has none. In `reading`
  /// the verse carries what Reading shows, the primary text with the texts set beside it, its
  /// subtitle and its footnotes, as the site's Reading copies it (`readingShown`).
  @MainActor
  static func text(
    _ verses: [Verse], settings: ReaderSettings = .shared,
    subtitles: [VerseKey: String] = [:], footnotes: [VerseKey: [String]] = [:], reading: Bool = false
  ) -> String {
    verses.sorted { $0.key < $1.key }
      .map { verse in
        let shown = reading ? settings.beside : settings.additional
        let others = shown.compactMap { language -> String? in
          if case .translation(let t) = language { verse.plain(t) } else { nil }
        }
        var parts: [String] = []
        if settings.subtitles, let subtitle = subtitles[verse.key] { parts.append(subtitle) }
        parts.append("[\(verse.key)] \(verse.plain(settings.primary))")
        if shown.contains(.arabic) { parts.append(verse.arabic) }
        parts += others
        if shown.contains(.transliteration) { parts.append(verse.transliterated) }
        if settings.footnotes { parts += (footnotes[verse.key] ?? []).map { footnotePlain(verse.key, $0) } }
        return parts
          .filter { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
          .joined(separator: "\n\n")
      }
      .joined(separator: "\n\n")
  }

  /// Verses of a sura as the reader holds it, its subtitles and footnotes taken with them; in
  /// `reading`, only what Reading shows.
  @MainActor
  static func text(_ verses: [Verse], in sura: SuraText?, settings: ReaderSettings = .shared, reading: Bool = false) -> String {
    var subtitles: [VerseKey: String] = [:]
    var footnotes: [VerseKey: [String]] = [:]
    for verse in verses {
      if let subtitle = sura?.subtitles[verse.verseNumber] { subtitles[verse.key] = subtitle }
      if let notes = sura?.footnotes[verse.verseNumber] { footnotes[verse.key] = notes }
    }
    return text(verses, settings: settings, subtitles: subtitles, footnotes: footnotes, reading: reading)
  }

  /// Verses known only by their words in one language, as a search result holds them.
  static func text(_ verses: [(key: VerseKey, text: String)]) -> String {
    verses.sorted { $0.key < $1.key }
      .map { "[\($0.key)] \(Marks.plain($0.text))" }
      .joined(separator: "\n\n")
  }

  /// The verses as the site names a passage: a run in one sura as "2:255-257", the runs listed.
  static func label(_ keys: some Collection<VerseKey>) -> String {
    runs(keys).formatted(.list(type: .and))
  }

  /// "Explain verse 2:255.", as the site asks about a verse, or for several, "Explain verses
  /// 2:255-257 and 3:7."
  static func question(_ keys: some Collection<VerseKey>) -> String {
    keys.count == 1 ? "Explain verse \(label(keys))." : "Explain verses \(label(keys))."
  }

  private static func runs(_ keys: some Collection<VerseKey>) -> [String] {
    var runs: [(chapter: Int, first: Int, last: Int)] = []
    for key in Set(keys).sorted() {
      if let run = runs.last, run.chapter == key.chapter, run.last + 1 == key.verse {
        runs[runs.count - 1].last = key.verse
      } else {
        runs.append((key.chapter, key.verse, key.verse))
      }
    }
    return runs.map { $0.first == $0.last ? "\($0.chapter):\($0.first)" : "\($0.chapter):\($0.first)-\($0.last)" }
  }
}

extension VerseKey: Comparable {
  static func < (a: VerseKey, b: VerseKey) -> Bool { (a.chapter, a.verse) < (b.chapter, b.verse) }
}

/// Words held for the Text sheet: a verse's, or the verses chosen.
struct ShownText: Identifiable {
  let id = UUID()
  let title: String
  let text: String
}

/// Verses as plain text, as a note holds it: the words Copy takes, in an editor of their own, so
/// any of them can be selected, marked or cut down before they are taken elsewhere. Nothing is
/// kept: closing it lets the text go.
struct TextSheet: View {
  let title: String
  @State private var text: String
  @FocusState private var focused: Bool
  @Environment(\.dismiss) private var dismiss

  init(_ shown: ShownText) {
    title = shown.title
    _text = State(initialValue: shown.text)
  }

  var body: some View {
    TextEditor(text: $text)
      .focused($focused)
      // Open to the cursor, so the words are worked at once.
      .task { focused = true }
      .role(WSTokens.Role.body)
      .foregroundStyle(WSTokens.Color.ink1)
      .scrollContentBackground(.hidden)
      .pageMargins()
      .background(WSTokens.Color.page.ignoresSafeArea())
      .navigationTitle(title)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) {
          Button("Close", systemImage: "xmark") { dismiss() }
        }
        ToolbarItem(placement: .topBarTrailing) {
          ShareLink(item: text)
        }
      }
  }
}

extension View {
  /// Raises the Text sheet over this view while `shown` holds words.
  func textSheet(_ shown: Binding<ShownText?>) -> some View {
    sheet(item: shown) { shown in
      NavigationStack { TextSheet(shown) }
        .presentationDetents([.large])
    }
  }
}

/// A sura's actions, held on its row wherever one stands (the Quran tab's shelf, the book's list,
/// Search), as the site's sura rows hold them: Share, the sura's address on the site; Copy, its
/// verses as the reader would copy them all in the settings chosen (`VerseCopy`); Ask, the chat
/// about the sura; Recite, from its first verse, where any reciter is known.
struct SuraMenu: View {
  let chapter: Chapter
  @Environment(Router.self) private var router
  @Environment(Player.self) private var player
  private let settings = ReaderSettings.shared

  var body: some View {
    ShareLink(item: AppConfig.siteURL.appending(path: "quran/\(chapter.chapterNumber)"), subject: Text("\(chapter.title), Sura \(chapter.chapterNumber)")) {
      Label("Share", systemImage: "square.and.arrow.up")
    }
    Button("Copy", systemImage: "doc.on.doc") { Task { await copy() } }
    Button("Ask", systemImage: "sparkles") {
      router.show(.chat(typing: true, sura: chapter.chapterNumber))
    }
    if !Catalog.shared.reciters.isEmpty {
      Button("Recite", systemImage: "play") { Recitation.play(chapter.chapterNumber, on: player) }
    }
  }

  /// The sura read in the reader's languages, then copied whole, felt once it is on the
  /// pasteboard; a read that fails copies nothing and is felt as a failure.
  private func copy() async {
    let reading = settings.mode == .reading
    guard let sura = try? await QuranAPI.sura(chapter.chapterNumber, in: settings.translations) else {
      Haptics.play(.failure)
      return
    }
    UIPasteboard.general.string = VerseCopy.text(sura.numbered, in: sura, settings: settings, reading: reading)
    Haptics.play(.success)
  }
}

/// A verse's long press, wherever it stands (docs/Rules/ios.md, Acting on content), in the order
/// its sheet sets its actions: Copy, Share (the same words), Bookmark, Recite, Text, Ask, then
/// the way into choosing several and, last, About, the way to its sheet. Each is offered where its caller can
/// do it.
struct VerseMenu: View {
  let key: VerseKey
  /// What Copy takes (`VerseCopy`).
  let text: String
  var bookmarked: Bool?
  var bookmark: () -> Void = {}
  var recite: (() -> Void)?
  let show: (ShownText) -> Void
  let ask: () -> Void
  var about: (() -> Void)?
  var select: (() -> Void)?

  var body: some View {
    // Each action on the verse is a look at it, kept in history at once (`noteVerse`).
    Button("Copy", systemImage: "doc.on.doc") {
      UIPasteboard.general.string = text
      VisitTracker.shared.noteVerse(key)
    }
    ShareLink(item: text) { Label("Share", systemImage: "square.and.arrow.up") }
    if let bookmarked {
      Button(bookmarked ? "Remove bookmark" : "Bookmark", systemImage: bookmarked ? "bookmark.slash" : "bookmark") {
        VisitTracker.shared.noteVerse(key)
        bookmark()
      }
    }
    if let recite {
      Button("Recite", systemImage: "play") {
        VisitTracker.shared.noteVerse(key)
        recite()
      }
    }
    Button("Text", systemImage: "doc.plaintext") {
      VisitTracker.shared.noteVerse(key)
      show(ShownText(title: key.description, text: text))
    }
    Button("Ask", systemImage: "sparkles") {
      VisitTracker.shared.noteVerse(key)
      ask()
    }
    if about != nil || select != nil {
      Section {
        if let select { Button("Select", systemImage: "checkmark.circle", action: select) }
        // Last, the way to everything else about the verse: its sheet.
        if let about { Button("About", systemImage: "info.circle", action: about) }
      }
    }
  }
}
