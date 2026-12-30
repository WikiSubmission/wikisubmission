import SwiftUI
import WSTokens

/// The reader's one door (docs/Rules/ios.md, The system carries navigation): a menu in the bar,
/// Bookmark, Share and Select (several verses to act on at once) side by side at its top, then
/// Ask, the chat about the sura with the questions to ask of it, as the site's `SuraMenu` does, then
/// the reading style, the translation and the others beside it, what each card carries in Verses
/// (the Arabic, the words, the transliteration) or each paragraph has beside it in Reading (the
/// Arabic, the transliteration), the whole Quran as a book in the edition those
/// choices name (`EditionSheet`), and who recites. Whether the sura repeats is the now playing bar's,
/// beside the recitation it governs. Each is the site's setting (`PARAMS`), kept on the phone.
struct ReaderMenu: View {
  let chapter: Chapter
  /// Starts choosing verses (`ReaderView`).
  let select: () -> Void
  @Environment(Player.self) private var player
  @Environment(Session.self) private var session
  @Environment(Router.self) private var router
  /// The bookmarks, raised over the page once one is added here.
  @State private var bookmarking = false
  /// The voices, opened over the page from the menu's own button.
  @State private var voicing = false
  /// The edition raised as a book over the reader, once Book is chosen.
  @State private var book: BookEdition?
  private let settings = ReaderSettings.shared
  private let catalog = Catalog.shared

  var body: some View {
    @Bindable var settings = settings
    Menu {
      // What is most often done here, side by side at the top: keep the sura, send it, or choose
      // verses in it.
      ControlGroup {
        let kept = Bookmarks.has(.chapter, "\(chapter.chapterNumber)")
        Button(kept ? "Bookmarked" : "Bookmark", systemImage: kept ? "bookmark.fill" : "bookmark") {
          bookmarking = Bookmarks.toggle(.chapter, "\(chapter.chapterNumber)", signedIn: session.user != nil)
        }
        ShareLink(item: AppConfig.siteURL.appending(path: "quran/\(chapter.chapterNumber)"), subject: Text("\(chapter.title), Sura \(chapter.chapterNumber)")) {
          Label("Share", systemImage: "square.and.arrow.up")
        }
        Button("Select", systemImage: "checkmark.circle", action: select)
      }
      Button("Ask", systemImage: "sparkles") {
        router.show(.chat(typing: true, sura: chapter.chapterNumber))
      }
      // Every choice below keeps the menu open, so several are made in one visit. Each row
      // carries its symbol, as the system's menus set theirs, so a row is found by its shape; a
      // row that opens a list is named by the choice it holds, the section above saying what it
      // is, so no second line stands under it with the system's wide gap between the two.
      Section("Reading style") {
        ForEach(ReadingMode.allCases) { mode in
          Toggle(isOn: Binding(get: { settings.mode == mode }, set: { if $0 { settings.mode = mode } })) {
            Label(mode.label, systemImage: mode.symbol)
          }
        }
      }
      .menuActionDismissBehavior(.disabled)
      Section("Translation") {
        // Reading may be read in the original Arabic, first, as the site offers it; the
        // translation stays chosen beneath it. One line, as Android's: a menu sets a second line
        // under the first with a wide gap no style can close.
        Menu {
          if settings.mode == .reading {
            Toggle("Arabic", isOn: Binding(get: { settings.original }, set: { if $0 { settings.original = true } }))
          }
          ForEach(Translation.allCases) { t in
            Toggle(t.label, isOn: Binding(
              get: { !settings.readsOriginal && settings.primary == t },
              set: { if $0 { settings.primary = t; settings.original = false } }
            ))
          }
        } label: {
          Label(settings.readsOriginal ? "Arabic" : settings.primary.label, systemImage: "character.book.closed")
        }
        .menuActionDismissBehavior(.disabled)
        // The others with it: each verse carrying them under its own in Verses, each paragraph
        // beside its own in Reading. Not in the original, which stands alone.
        if !settings.readsOriginal {
          Menu {
            ForEach(Translation.allCases.filter { $0 != settings.primary }) { shown(.translation($0)) }
          } label: {
            // The ones shown, where any are, as the row's own name, so it reads in one line.
            let on = (settings.mode == .reading ? settings.beside : settings.additional)
              .compactMap { if case .translation(let t) = $0 { t.label } else { nil } }
            Label(on.isEmpty ? "More translations" : on.formatted(.list(type: .and)), systemImage: "plus.square.on.square")
          }
          .menuActionDismissBehavior(.disabled)
        }
      }
      .menuActionDismissBehavior(.disabled)
      // What each card carries besides the translations, each a switch of its own at the menu's
      // first level, then the subtitles before verses and the footnotes beneath them. Reading
      // has the same switches over a set of its own, for what stands beside each paragraph, but
      // for the word by word; read in the original it has none.
      if !settings.readsOriginal {
        let heading: LocalizedStringKey = settings.mode == .reading ? "With each paragraph" : "With each verse"
        Section(heading) {
          shown(.arabic)
          // A way of setting the Arabic, so offered only beneath it, as the site's is.
          if settings.mode == .verses, settings.additional.contains(.arabic) { shown(.words) }
          shown(.transliteration)
          Toggle(isOn: $settings.subtitles) { Label("Subtitles", systemImage: "text.line.first.and.arrowtriangle.forward") }
          Toggle(isOn: $settings.footnotes) { Label("Footnotes", systemImage: "asterisk") }
        }
        .menuActionDismissBehavior(.disabled)
      }
      // The whole Quran as a PDF, in the edition the choices above name, which is the row's own
      // name as a translation's row is; the site's sura menu carries the same row (`SuraMenu`).
      // It closes the menu, since the book rises over the reader.
      Section("Book") {
        Button { book = settings.book } label: {
          Label(settings.book.label, systemImage: "book.closed")
        }
      }
      if !catalog.reciters.isEmpty {
        Section("Recitation") {
          // The voice heard, as the row's own name. It closes the menu, since the voices open as a
          // list of their own from the same button (`ReciterList`).
          Button { voicing = true } label: {
            if let reciter = catalog.reciter(settings.reciter) {
              Label("\(reciter.shown), \(NowPlaying.languageLabel(reciter.language))", systemImage: "person.wave.2")
            } else {
              Label("Reciter", systemImage: "person.wave.2")
            }
          }
        }
      }
    } label: {
      Label("More", systemImage: "ellipsis.circle")
    }
    .popover(isPresented: $voicing) {
      ReciterList(sura: chapter.chapterNumber) {
        voicing = false
        restart()
      }
    }
    .bookmarksSheet(isPresented: $bookmarking)
    .sheet(item: $book) { EditionSheet(edition: $0) }
  }

  /// A switch for one thing a card can carry, or a paragraph can have beside it, on while it is
  /// shown in the mode read.
  private func shown(_ language: Additional) -> some View {
    Toggle(isOn: Binding(get: { settings.shows(language) }, set: { _ in settings.toggleShown(language) })) {
      Label(language.label, systemImage: language.symbol)
    }
  }

  /// A new voice restarts the verse being recited, as the site's does.
  private func restart() {
    guard let key = player.current.flatMap({ VerseKey($0.id) }) else { return }
    Recitation.play(key.chapter, from: key.verse, on: player)
  }
}

/// The sura's name over where it stands, at the bar's leading end after Back, close set, the door
/// to every sura (`Chooser`). With `verse`, the verse reached and the sura's count follow the
/// name ("The Livestock · 140/165"), so the reader knows exactly how far in they are.
struct SuraTitle: View {
  let chapter: Chapter
  var verse: Int?
  @Environment(Router.self) private var router

  var body: some View {
    Chooser(choices: Chapter.choices, current: "\(chapter.chapterNumber)", choose: { id in
      if let n = Int(id) { router.replaceTop(with: .sura(n)) }
    }) {
      VStack(alignment: .leading, spacing: 0) {
        // "Sura 11", then its name, as the site names a sura.
        HStack(spacing: WSTokens.Space.xs) {
          Text("Sura \(chapter.chapterNumber)").role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          Image(systemName: "chevron.down").font(.caption2.weight(.semibold)).foregroundStyle(WSTokens.Color.ink3)
        }
        Group {
          if let verse {
            Text(verbatim: "\(chapter.title) · \(verse)/\(chapter.verseCount)")
          } else {
            Text(chapter.title)
          }
        }
        .role(WSTokens.Role.caption)
        .foregroundStyle(WSTokens.Color.ink3)
        .monospacedDigit()
      }
      .lineLimit(1)
      // Its own width: as a button in the bar it was squeezed to "Sura 2" cut to an ellipsis.
      .fixedSize()
    }
    .accessibilityLabel(verse.map { "Sura \(chapter.chapterNumber), \(chapter.title), verse \($0) of \(chapter.verseCount). Choose a sura" }
      ?? "Sura \(chapter.chapterNumber), \(chapter.title). Choose a sura")
  }
}

/// What follows the sura, at its foot, as a book's next chapter: a row to the sura after.
struct SuraSteps: View {
  let chapter: Chapter
  @Environment(Router.self) private var router
  private let catalog = Catalog.shared

  var body: some View {
    let previous = catalog.chapter(chapter.chapterNumber - 1)
    let next = catalog.chapter(chapter.chapterNumber + 1)
    if previous != nil || next != nil {
      HStack(spacing: WSTokens.Space.sm) {
        if let previous { step(previous, back: true) } else { Spacer(minLength: 0) }
        if let next { step(next, back: false) } else { Spacer(minLength: 0) }
      }
      .padding(.top, WSTokens.Space.lg)
    }
  }

  /// A step to the sura before or after, a quiet button at its own end, each up to half the row:
  /// the chevron on the side it leads, "Sura 78" small above the sura's name, the name whole (a
  /// little smaller where it must be) rather than cut short.
  private func step(_ sura: Chapter, back: Bool) -> some View {
    Button { router.replaceTop(with: .sura(sura.chapterNumber)) } label: {
      HStack(spacing: WSTokens.Space.xs) {
        if back { Image(systemName: "chevron.left") }
        VStack(alignment: back ? .leading : .trailing, spacing: 0) {
          Text("Sura \(sura.chapterNumber)")
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink3)
          Text(sura.title)
            .lineLimit(1)
            .minimumScaleFactor(0.75)
        }
        if !back { Image(systemName: "chevron.right") }
      }
      .padding(.vertical, WSTokens.Space.xs / 2)
    }
    .glassAction(size: .regular)
    .frame(maxWidth: .infinity, alignment: back ? .leading : .trailing)
    .accessibilityLabel(back ? "Previous, Sura \(sura.chapterNumber), \(sura.title)" : "Next, Sura \(sura.chapterNumber), \(sura.title)")
  }
}
