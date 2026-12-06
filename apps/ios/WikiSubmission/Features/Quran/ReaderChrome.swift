import SwiftUI
import WSTokens

/// The reader's one door (docs/Rules/ios.md, The system carries navigation): a menu in the bar,
/// Bookmark, Share and Select (several verses to act on at once) side by side at its top, then
/// Overview where the sura has one written ahead (the chat raised on the question it answers, the
/// overview as the answer, ready to be followed up, as the site's `SuraMenu` does), then
/// the reading style, the translation and the others beside it, what each card carries in Verses
/// (the Arabic, the words, the transliteration) and who recites. Whether the sura repeats is the
/// now playing bar's, beside the recitation it governs. Each is the site's setting (`PARAMS`), kept
/// on the phone.
struct ReaderMenu: View {
  let chapter: Chapter
  /// Starts choosing verses (`ReaderView`).
  let select: () -> Void
  @Environment(Player.self) private var player
  @Environment(Session.self) private var session
  @Environment(Router.self) private var router
  /// The bookmarks, raised over the page once one is added here.
  @State private var bookmarking = false
  /// The sura's overview written ahead, where it has one.
  @State private var overview: Overview?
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
      if let overview {
        Button("Overview", systemImage: "sparkles") {
          let n = chapter.chapterNumber
          let question = "What is sura \(n), \(chapter.title(in: .english)), about?"
          router.show(.chat(scope: "scripture", typing: true, opening: overview.opening(question)))
        }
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
        // translation stays chosen beneath it.
        Menu {
          if settings.mode == .reading {
            Toggle(isOn: Binding(get: { settings.original }, set: { if $0 { settings.original = true } })) {
              Text("Arabic")
              Text("The original")
            }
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
        // The others beside it, each verse carrying them under its own, in Verses only: Reading is
        // the one translation alone.
        if settings.mode == .verses {
          Menu {
            ForEach(Translation.allCases.filter { $0 != settings.primary }) { shown(.translation($0)) }
          } label: {
            // The ones shown, where any are, as the row's own name, so it reads in one line.
            let on = settings.additional.compactMap { if case .translation(let t) = $0 { t.label } else { nil } }
            Label(on.isEmpty ? "More translations" : on.formatted(.list(type: .and)), systemImage: "plus.square.on.square")
          }
          .menuActionDismissBehavior(.disabled)
        }
      }
      .menuActionDismissBehavior(.disabled)
      // What each card carries besides the translations, each a switch of its own at the menu's
      // first level, then the subtitles before verses and the footnotes beneath them. Verses only:
      // Reading is the translation alone.
      if settings.mode == .verses {
        Section("With each verse") {
          shown(.arabic)
          // A way of setting the Arabic, so offered only beneath it, as the site's is.
          if settings.additional.contains(.arabic) { shown(.words) }
          shown(.transliteration)
          Toggle(isOn: $settings.subtitles) { Label("Subtitles", systemImage: "text.line.first.and.arrowtriangle.forward") }
          Toggle(isOn: $settings.footnotes) { Label("Footnotes", systemImage: "asterisk") }
        }
        .menuActionDismissBehavior(.disabled)
      }
      if !catalog.reciters.isEmpty {
        Section("Recitation") {
          // A menu of the voices under their languages, the one chosen beneath its title.
          Menu {
            ReciterChoices(selection: $settings.reciter, reciters: catalog.reciters)
          } label: {
            if let reciter = catalog.reciter(settings.reciter) {
              Label("\(reciter.shown), \(NowPlaying.languageLabel(reciter.language))", systemImage: "person.wave.2")
            } else {
              Label("Reciter", systemImage: "person.wave.2")
            }
          }
        }
        .menuActionDismissBehavior(.disabled)
      }
    } label: {
      Label("More", systemImage: "ellipsis.circle")
    }
    .onChange(of: settings.reciter) {
      settings.showLanguage(of: catalog.reciter(settings.reciter))
      restart()
    }
    .bookmarksSheet(isPresented: $bookmarking)
    // Written in English, so offered to a reader reading in English, as the site offers it.
    .task(id: "\(chapter.chapterNumber) \(settings.primary.rawValue)") {
      guard settings.primary == .english else {
        overview = nil
        return
      }
      overview = try? await QuranAPI.overview("sura", "\(chapter.chapterNumber)")
    }
  }

  /// A switch for one thing a card can carry, on while it is shown.
  private func shown(_ language: Additional) -> some View {
    Toggle(isOn: Binding(get: { settings.additional.contains(language) }, set: { _ in settings.toggle(language) })) {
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
    Chooser(choices: Chapter.choices, recent: Chapter.recentChoices, current: "\(chapter.chapterNumber)", choose: { id in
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
