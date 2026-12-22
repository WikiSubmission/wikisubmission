import SwiftUI
import WSTokens

/// A sura, read as Apple Books holds a chapter (docs/Rules/ios.md): the bar names it, its words
/// are the page, and its options stand behind one menu. Three modes, the site's
/// (`docs/Features/reading-modes.md`): Reading, the sura as running prose in the voice's serif;
/// Verses, each verse as text with its languages, the Arabic (or with word by word its words, each
/// over its meaning) and its footnotes. Reading may be read in the original Arabic, or with the
/// Arabic, its transliteration and other translations set beside each paragraph. A tap on a verse opens
/// its sheet, on its actions; a long press offers them as a menu. Select, in the bar's menu or a
/// verse's, chooses several to copy, share, read as text or ask about at once.
/// The verse recited is marked and kept in view; the place read is remembered; the sura after
/// waits at the foot.
struct ReaderView: View {
  let route: ReaderRoute
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  @Environment(\.scenePhase) private var scenePhase
  @State private var text: Loadable<SuraText> = .idle
  @State private var words: [Int: [WordRow.Word]] = [:]
  /// The sura `words` were read for: they are keyed by verse alone, so a new sura reads its own
  /// rather than showing the last one's under its verse numbers.
  @State private var wordsSura: Int?
  /// The row at the top of the screen. Never read in `body`: the scroll moves it on every verse
  /// passed, and a read there laid the whole sura out again each time, which in Verses, every
  /// card built at once, made the scroll lag.
  @State private var position: String?
  /// A soft tick as each verse comes into view under the reader's hand (`ScrollTicks`).
  @State private var ticks = ScrollTicks()
  /// How far through the sura the screen stands, for the bar under the navigation bar, which
  /// jumps to a verse as it is held and moved (`progressBar`).
  @State private var progress = ScrollProgress()
  /// The verse whose sheet is open, held by reference and read only by the sheet's host and the
  /// rows that wash it, so opening and closing a sheet redraws those and not the whole sura,
  /// which in Reading had held the sheet back a beat each way.
  @State private var about = OpenVerse()
  /// A verse to bring into view once the sura is laid out: where a link or a step landed.
  @State private var landing: VerseKey?
  /// The sura the text on screen belongs to.
  @State private var loaded: Int?
  /// The rows and paragraphs standing whole on the screen, so a recitation never moves a page
  /// whose verse is already in sight. Held by reference, so a row coming into view changes no
  /// state the page is drawn from.
  @State private var inView = VisibleRows()
  /// Reading's paragraphs, so Listen can find the verse at the top of the screen.
  @State private var pages = BookPages()
  /// Counts a new sura read in place, which takes the page back to its opening.
  @State private var rewind = 0
  /// The verse just landed on, washed for a moment so the eye finds it.
  @State private var landed: VerseKey?
  /// The page's move to the verse recited, kept so the next verse's move replaces it rather than
  /// starting a glide on top of one still running.
  @State private var following: Task<Void, Never>?
  /// When the page's last glide comes to rest, so the next move waits for it.
  @State private var glide = Glide()
  /// Whether the page follows the verse recited, let go once the reader moves the page by hand
  /// past a nudge, and which way the verse recited lies while it is out of sight (`JumpToLive`).
  @State private var follow = Follow()
  /// The bookmarks, raised over the page once one is added here.
  @State private var bookmarking = false
  /// Reading's paragraphs and their set text, kept between passes, so a verse picked or recited
  /// sets again only the paragraph it washes.
  @State private var book = BookCache()
  /// Whether verses are being chosen, and those chosen: a tap chooses rather than opens, and
  /// the bar at the foot acts on them together.
  @State private var selecting = false
  @State private var chosen: Set<VerseKey> = []
  /// The chosen verses were just copied: Copy shows it until the choice changes.
  @State private var copiedChosen = false
  /// Words shown as plain text, a verse's or the chosen verses'.
  @State private var shown: ShownText?
  /// The screen the cover at the head is drawn against.
  @State private var space = HeroSpace()
  /// Whether the cover's name still stands on the screen, which the bar's title gives way to.
  @State private var heroUp = true
  @Environment(\.dynamicTypeSize) private var typeSize
  @Environment(\.colorScheme) private var scheme
  @Environment(\.screenWidth) private var width
  private let settings = ReaderSettings.shared
  private let catalog = Catalog.shared

  private var chapter: Chapter { route.chapter }

  /// The opening's id, where a new sura starts the page.
  private static let top = "opening"

  /// Where a verse landed on stands: a little down from the top of what is visible, so it is
  /// never flush under the bar's glass but has air above it, as a book opened at a page does.
  /// Centered across, as the page is: a horizontal anchor at the leading edge asks the scroll to
  /// line the card up with its own edge, and the page slid sideways by its margin while it glided.
  private static let landing = UnitPoint(x: 0.5, y: 0.08)
  /// Where the verse is set before the glide: its top at the foot of what is visible.
  private static let arriving = UnitPoint(x: 0.5, y: 1)
  /// Where the verse recited is held while the page follows it: its top a little under the bar,
  /// the same place verse after verse, as Music holds the line sung, so the eye stays put and the
  /// page moves beneath it.
  private static let steady = UnitPoint(x: 0.5, y: 0.12)
  /// How far the reader's hand moves the page before it is let go: a line or two read on is a
  /// nudge, past this a move away.
  private static let deliberate = WSTokens.Space.xl * 2

  /// Whether Reading's texts face each other, the translation and what is set beside it in two
  /// columns: on an iPad, as the site's Reading does from its wide breakpoint. On a phone they
  /// stand in its one column, under each paragraph.
  private var facing: Bool { settings.mode == .reading && !settings.beside.isEmpty && width == .wide }

  /// What is read and in what; a change reads it again.
  private var reading: [String] {
    settings.translations.map(\.rawValue) + [settings.mode.rawValue, settings.showsWords ? "words" : "", settings.readsOriginal ? "original" : "", "\(chapter.chapterNumber)"]
  }

  var body: some View {
    LoadState(state: text, retry: load) { text in
      ScrollViewReader { proxy in
        ScrollView {
          // Reading lays the whole sura out at once, so a step to a verse far down lands on real
          // heights. Verses is lazy: each verse is a card of glass, and a long sura laid out whole
          // (286 cards in the Heifer) dragged on every scroll; the landing below jumps first,
          // unseen, so the rows around the verse are built before the glide to it.
          // In Verses one gap from verse to verse, whether a verse ends in its card or in a note
          // under it.
          ReaderStack(lazy: settings.mode != .reading, spacing: settings.mode == .reading ? WSTokens.Space.xs : WSTokens.Space.md) {
            Opening(chapter: chapter, text: text, space: space, heroUp: $heroUp)
              .id(Self.top)
            switch settings.mode {
            case .verses: rows(text)
            case .reading: prose(text)
            }
            SuraSteps(chapter: chapter)
          }
          // Each mode is its own stack: a paragraph and a row share their first verse's id, and
          // one stack would keep the view it already built under it.
          .id(settings.mode)
          .pageMargins()
          .padding(.bottom, WSTokens.Space.xl)
          .frame(maxWidth: facing ? WSTokens.Screen.wide : WSTokens.Screen.reading)
          .frame(maxWidth: .infinity)
          .animation(.easeOut(duration: WSTokens.Motion.fast), value: chosen)
          // The verse recited is washed as it is reached, softly, never switched.
          .animation(.easeInOut(duration: WSTokens.Motion.settle), value: player.current?.id)
        }
        .scrollPosition(id: $position, anchor: .top)
        // Kept where the way back reads it, as a write that redraws nothing.
        .onChange(of: position, initial: true) { _, top in inView.top = top }
        .scrollTicks(ticks, idType: String.self)
        .tracksProgress(progress)
        .countsReading()
        // Only once the cover's name has gone under the bar, as the title takes its place: over the
        // opening, where the reading has not begun, a line along the bar's foot looked out of place.
        .progressBar(progress, name: "Place in the sura", hidden: selecting || heroUp) { fraction in
          Self.verse(at: fraction, in: text).map { VerseKey(chapter: chapter.chapterNumber, verse: $0).description }
        } jump: { fraction in
          guard let verse = Self.verse(at: fraction, in: text) else { return }
          let key = VerseKey(chapter: chapter.chapterNumber, verse: verse)
          var now = Transaction()
          now.disablesAnimations = true
          withTransaction(now) { proxy.scrollTo(anchor(for: key, in: text), anchor: Self.landing) }
          // A place chosen by hand is the reader's: the recitation no longer pulls the page.
          letGo()
        }
        // The page moved by hand, past a nudge, lets the recitation go on without pulling it back,
        // until the reader asks for the verse again or a new recitation begins. A nudge of a few
        // points to read a line is not a move away, and the page's own glide is never a hand.
        .onScrollTaken(beyond: Self.deliberate) { letGo() }
        // Where a link or a step landed, once the sura is laid out: the scroll's own position
        // first, which a lazy stack honors before it has built the rows, then the reader's.
        .task(id: landing) {
          guard let key = landing else { return }
          // Landed on (a link, a search, a bookmark, History): a look at the verse, kept at once.
          VisitTracker.shared.noteVerse(key)
          let place = anchor(for: key, in: text)
          // A breath on the sura's opening; then the page is set with the verse just at its foot,
          // unseen, and glides the last screen up to it. A lazy stack builds its rows as they
          // come, and a glide over rows not yet built jitters as each takes its true height;
          // the rows of one screen are already built, so the glide is smooth.
          try? await Task.sleep(for: .seconds(WSTokens.Motion.page))
          // A recitation's glide still running comes to rest first (see `Glide`).
          await glide.finish()
          guard !Task.isCancelled else { return }
          var jump = Transaction()
          jump.disablesAnimations = true
          withTransaction(jump) { proxy.scrollTo(place, anchor: Self.arriving) }
          try? await Task.sleep(for: .milliseconds(50))
          // To the mark just above the verse, its top under the bar with air above it: `landing`
          // places a point a fraction down the verse, and a verse taller than the screen landed
          // with its first lines above it. The verse is built by now, so its mark is there.
          glide.start(WSTokens.Motion.turn)
          withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.turn)) { proxy.scrollTo(LandingMark.id(place), anchor: .top) }
          // Once the page has come to rest, the verse is washed for a moment and lets go slowly,
          // so the eye finds it without hunting. `landing` is cleared only after: clearing it names
          // a new task and ends this one, which cut the wash off as it began.
          try? await Task.sleep(for: .seconds(WSTokens.Motion.turn))
          guard !Task.isCancelled else { return }
          withAnimation(.easeIn(duration: WSTokens.Motion.settle)) { landed = key }
          try? await Task.sleep(for: .seconds(WSTokens.Motion.pause))
          withAnimation(.easeOut(duration: WSTokens.Motion.turn * 2)) { landed = nil }
          landing = nil
        }
        // A new sura from the foot or the title's menu glides back to its opening.
        .onChange(of: rewind) {
          withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.turn)) { proxy.scrollTo(Self.top, anchor: .top) }
        }
        // The same sura asked at another verse goes there.
        .onChange(of: route.verse) { _, verse in
          if let verse { landing = VerseKey(chapter: chapter.chapterNumber, verse: verse) }
        }
        // A new mode keeps the place: the verse in view, or the paragraph that holds it.
        .onChange(of: settings.mode) {
          guard let key = position.flatMap(VerseKey.init) else { return }
          let place = anchor(for: key, in: text)
          Task { @MainActor in
            proxy.scrollTo(place, anchor: Self.landing)
            position = place
          }
        }
        // The verse recited is followed, held at the same place under the bar verse after verse
        // (`steady`), so the page moves smoothly beneath the eye rather than letting the verse drift
        // to the foot and turning a whole screen; a recitation that runs on into the next sura takes
        // the reader with it. A verse in the paragraph already followed leaves the page where it
        // is, and so does the first verse of a recitation begun on the screen, so Listen never
        // pulls the opening away. Once the reader moves the page by hand it is let go (`follow`):
        // the page stays where they took it, verse after verse, and the way back to the verse is
        // offered over it while the verse is out of sight. The recitation running on keeps it let
        // go; a new one, or a step to a verse that is not the next, takes the page up again.
        .onChange(of: player.current?.id) { old, id in
          guard let id, let key = VerseKey(id) else {
            follow.take()
            return
          }
          if key.chapter == chapter.chapterNumber {
            let place = anchor(for: key, in: text)
            follow.live = place
            let was = old.flatMap(VerseKey.init).map { anchor(for: $0, in: text) }
            if follow.letGo, let old, !Self.runsOn(from: old, to: id, in: player.queue) { follow.take() }
            guard place != was else { return }
            // One move at a time: the next verse's move replaces this one's.
            following?.cancel()
            following = Task { @MainActor in
              // A glide still running comes to rest first. Cancelling the task that started it
              // does not stop it, and a short verse ends inside it; the verse before was then not
              // yet whole on the screen, so the next move jumped over the running glide, which
              // snapped the page to the sura's top. Once the page is still, what stands on the
              // screen is true again, so the move is judged from there.
              await glide.finish()
              guard !Task.isCancelled, player.current?.id == id else { return }
              let shown = inView.ids.contains(place)
              if follow.letGo {
                // Let go, the page stays where the reader took it, the verse in sight or not; the
                // way back stands only while it is out of sight.
                follow.away = shown ? nil : Self.side(of: place, in: inView, sura: chapter.chapterNumber)
                return
              }
              if was == nil, shown { return }
              await glideTo(place, near: was.map { inView.ids.contains($0) } ?? false, id: id, proxy: proxy)
            }
          } else if key.chapter == chapter.chapterNumber + 1 {
            router.replaceSura(chapter.chapterNumber, with: .sura(key.chapter))
          }
        }
        // The way back to the verse recited, while the page has been taken elsewhere by hand, or
        // the way to it while it is recited in another sura, which opens the reader there.
        .overlay(alignment: .bottom) {
          JumpToLive(follow: follow, verse: player.current.flatMap { VerseKey($0.id) }, sura: chapter.chapterNumber, hidden: selecting) { key in
            guard key.chapter == chapter.chapterNumber else {
              router.read(key)
              return
            }
            follow.take()
            following?.cancel()
            following = Task { @MainActor in
              await glide.finish()
              guard !Task.isCancelled else { return }
              await glideTo(anchor(for: key, in: text), near: false, id: key.description, proxy: proxy)
            }
          }
          .padding(.bottom, WSTokens.Space.sm)
        }
        // While let go, the way back stands only while the verse recited is out of sight: it
        // goes as the reader's hand brings the verse into view and comes back as it leaves. The
        // page still stays theirs; only the way back or a new recitation takes it up again.
        .onAppear {
          let sura = chapter.chapterNumber
          let follow = self.follow
          let rows = inView
          rows.seen = { place, visible in
            guard place == follow.live, follow.letGo else { return }
            follow.away = visible ? nil : Self.side(of: place, in: rows, sura: sura)
          }
        }
      }
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
    .measuresHeroSpace($space)
    // The place read is kept when the reader leaves it, or the app goes to the background, rather
    // than written on every verse the scroll passes.
    .onDisappear(perform: keepPlace)
    .onChange(of: scenePhase) { _, phase in
      if phase != .active { keepPlace() }
    }
    // Read as history counts reading: how far by the furthest verse on screen, listened while its
    // recitation plays, and the verse being read a look at it of its own once it holds there.
    .readingVisit(
      .chapter, "\(chapter.chapterNumber)",
      reach: { reachInSura }, listening: { playingHere },
      focus: { verseInView()?.description }
    )
    .navigationTitle("")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      // In Reading a line holds several verses, so the count would guess: the name stands alone.
      TitleItem(chapter: chapter, shown: !heroUp && !selecting, progress: progress) {
        settings.mode == .reading ? nil : verseInView()?.verse
      }
      if !selecting {
        ToolbarItemGroup(placement: .topBarTrailing) {
          if !catalog.reciters.isEmpty {
            Button(playingHere ? "Pause" : "Listen", systemImage: playingHere ? "pause.fill" : "play.fill", action: reciteFromView)
              .contentTransition(.symbolEffect(.replace))
          }
          ReaderMenu(chapter: chapter, select: { selecting = true })
        }
      }
      if selecting { selectionBar }
    }
    // The tab bar steps aside while choosing, as Photos' and Mail's do, or it covered the
    // selection's actions at the foot.
    .toolbar(selecting ? .hidden : .automatic, for: .tabBar)
    .coverEdge(hidden: heroUp)
    .background {
      // The tapped verse as the reader holds it, so its sheet opens on it at once.
      VerseSheetHost(open: about, inSura: chapter.chapterNumber) { key in
        text.value?.numbered.first { $0.key == key }
      }
    }
    .bookmarksSheet(isPresented: $bookmarking)
    .textSheet($shown)
    // Another sura is a new page: the verses chosen were this one's.
    .onChange(of: chapter.chapterNumber) { endSelecting() }
    .onChange(of: chosen) { copiedChosen = false }
    .task(id: reading) { await load() }
    // A check as the sura comes into view, and a newer Quran pack read again as it lands, so a
    // correction shows in the sura that is open rather than at the next one opened.
    .readsPacks(["quran"]) { await load() }
    .task { await catalog.loadReciters() }
  }

  // MARK: Verses and Words

  @ViewBuilder
  private func rows(_ text: SuraText) -> some View {
    ForEach(text.numbered) { verse in
      VStack(alignment: .leading, spacing: WSTokens.Space.md) {
        if settings.subtitles, let subtitle = text.subtitles[verse.verseNumber] { SubtitleLine(text: subtitle) }
        OpenVerse.Reader(open: about) { open in
          VerseRow(
            verse: verse, words: words[verse.verseNumber] ?? [],
            footnotes: settings.footnotes ? text.footnotes[verse.verseNumber] ?? [] : [],
            live: isLive(verse.key), picked: selecting ? chosen.contains(verse.key) : open == verse.key || landed == verse.key,
            about: { pick(verse.key) },
            tap: { pick(verse.key) },
            chosen: selecting ? chosen.contains(verse.key) : nil
          )
        }
        // A footnote's references: a verse opens its sheet, as the verse's own key does; an
        // appendix or the introduction opens over the reader.
        .modifier(CitationLinks(openVerse: { about.show($0) }, openDocument: { router.show($0) }))
        .contextMenu { if !selecting { menu(for: verse) } }
      }
      .id(verse.id)
      .landingMark(verse.id)
      .watchesView(verse.id, in: inView)
    }
  }

  // MARK: Reading

  /// The sura as the site sets it as a book (`BookFlow`): paragraphs gathered by its rules
  /// (`gather()`), set by TextKit (`BookText`) justified and hyphenated, run on with each indented
  /// but the first, whose opening letter drops two lines where it is long enough; a section's
  /// heading in small caps, centered, and its first line in small caps; footnotes after their
  /// paragraph under a short rule. Its words can be selected; a press on a verse offers its
  /// actions and a press on its number opens its sheet. With texts set beside it
  /// (`ReaderSettings.beside`) each paragraph is shorter and flush, without the initial, and the
  /// same verses follow it in each: under it on a phone, the translation first; on an iPad in two
  /// facing columns, the Arabic and its transliteration across from the translation, or with
  /// neither on, the other translations. The subtitles and the footnotes are the reader's
  /// switches here as in Verses.
  @ViewBuilder
  private func prose(_ text: SuraText) -> some View {
    let beside = settings.beside
    let facing = self.facing
    let paragraphs = book.paragraphs(
      of: text, size: typeSize, scheme: scheme,
      shape: beside.map(\.id).joined(separator: ",") + "|\(settings.footnotes)"
    )
    let marked = Set([player.current?.id, landed?.description].compactMap { $0 } + (selecting ? chosen.map(\.description) : []))
    // In the original Arabic the verses run on alone: the translation's subtitles and footnotes,
    // which the Arabic does not carry, are left out, as the site's Arabic book leaves them.
    let original = settings.readsOriginal
    ForEach(Array(paragraphs.enumerated()), id: \.element.id) { index, paragraph in
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        if !original, settings.subtitles, let subtitle = paragraph.subtitle {
          Text(subtitle)
            .font(Font(Book.small(caps: true)))
            .tracking(WSTokens.Role.subhead.size * 0.08)
            .foregroundStyle(WSTokens.Color.ink2)
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity)
            .padding(.top, WSTokens.Space.lg)
            .accessibilityAddTraits(.isHeader)
        }
        // The initial drops beside a paragraph that stands alone, never one with texts beside it.
        let drops = !original && beside.isEmpty && index == 0 && Book.drops(paragraph.verses, in: settings.primary)
        // A paragraph that opens the sura or a section is flush, as print sets it, and takes its
        // first line in small caps.
        let opens = index == 0 || paragraph.subtitle != nil
        OpenVerse.Reader(open: about) { open in
          // The open verse is washed while choosing is not under way, as a picked row is.
          let washed = !selecting ? open.map { marked.union([$0.description]) } ?? marked : marked
          if beside.isEmpty {
            passage(paragraph, washed: washed, opens: opens, flush: opens, drops: drops)
          } else if facing {
            let across = Self.across(beside)
            HStack(alignment: .top, spacing: WSTokens.Space.xl) {
              VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
                passage(paragraph, washed: washed, opens: opens, flush: true, drops: false)
                ForEach(beside.filter { !across.contains($0) }) { pair($0, of: paragraph, washed: washed) }
                notes(of: paragraph)
              }
              .frame(maxWidth: .infinity, alignment: .topLeading)
              VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
                ForEach(across) { pair($0, of: paragraph, washed: washed) }
              }
              .frame(maxWidth: .infinity, alignment: .topLeading)
              // The Arabic's first line level with the translation's (`Book.arabicDrop`).
              .padding(.top, across.first == .arabic && !settings.primary.rightToLeft ? -Book.arabicDrop : 0)
            }
          } else {
            // Room between one language and the next, so the Arabic's marks stand clear of the
            // translation's last line.
            VStack(alignment: .leading, spacing: WSTokens.Space.md) {
              passage(paragraph, washed: washed, opens: opens, flush: true, drops: false)
              ForEach(beside) { pair($0, of: paragraph, washed: washed) }
            }
          }
        }
        // Facing, the notes stand in the translation's column, under it.
        if !facing { notes(of: paragraph) }
      }
      // Paragraphs with texts beside them stand apart, each with its own: run on, as the book
      // alone is, one's Arabic met the next one's translation.
      .padding(.bottom, beside.isEmpty ? 0 : WSTokens.Space.lg)
      .id(paragraph.id)
      .landingMark(paragraph.id)
      .watchesView(paragraph.id, in: inView)
    }
  }

  /// A paragraph in the translation read, or in the original: the book's own text, which Listen
  /// finds its place by (`pages`).
  private func passage(_ paragraph: Paragraph, washed: Set<String>, opens: Bool, flush: Bool, drops: Bool) -> some View {
    let original = settings.readsOriginal
    let notes = settings.footnotes
    return BookText(
      text: book.text(of: paragraph, marked: washed, flush: flush, dropping: drops) {
        Book.paragraph(paragraph.verses, in: settings.primary, marked: $0, flush: flush, dropping: drops, arabic: original, notes: notes)
      },
      initial: drops ? paragraph.verses.first?.text(settings.primary).first : nil,
      opens: opens,
      // The original keeps its justified page at every width, as the site's does.
      loose: !original,
      press: { press($0, in: paragraph) },
      pages: pages
    )
    // Read with each verse's number, and a verse acted on as a tap would, one action each:
    // the paragraph is one element, and its taps fall on the words a finger lands on.
    .accessibilityLabel(book.label(of: paragraph) {
      paragraph.verses.map { verse in
        String(localized: "Verse \(verse.verseNumber). \(original ? verse.arabic : verse.plain(settings.primary))")
      }.joined(separator: " ")
    })
    .accessibilityActions {
      ForEach(paragraph.verses) { verse in
        Button(selecting ? "Verse \(verse.key.description)" : "About verse \(verse.key.description)") { pick(verse.key) }
      }
    }
  }

  /// One of the texts beside a paragraph, the same verses in it (`Book.beside`): a press on a
  /// verse there is a press on the verse, and its wash is the verse's.
  private func pair(_ text: Additional, of paragraph: Paragraph, washed: Set<String>) -> some View {
    BookText(
      text: book.text(of: paragraph, part: text.id, marked: washed, flush: true, dropping: false) {
        Book.beside(paragraph.verses, text, marked: $0)
      },
      // The Arabic keeps its justified lines at every width, as the original's book does.
      loose: text != .arabic,
      press: { press($0, in: paragraph) }
    )
  }

  /// A paragraph's footnotes under a short rule; none in the original, which does not carry them,
  /// or with Footnotes off, when the paragraphs are gathered without them.
  @ViewBuilder
  private func notes(of paragraph: Paragraph) -> some View {
    if !settings.readsOriginal, !paragraph.footnotes.isEmpty {
      Rectangle().fill(WSTokens.Color.hairline2).frame(width: WSTokens.Space.hit * 2, height: WSTokens.hairline)
        .padding(.top, WSTokens.Space.xs)
      ForEach(paragraph.footnotes, id: \.note) { foot in
        BookText(text: book.note(foot.key, foot.note) { Book.note(foot.key, foot.note, in: settings.primary) })
      }
      // A footnote's references, as in Verses: a verse opens its sheet; an appendix or the
      // introduction opens over the reader.
      .modifier(CitationLinks(openVerse: { about.show($0) }, openDocument: { router.show($0) }))
      Spacer().frame(height: WSTokens.Space.xs)
    }
  }

  /// The texts that stand across from the translation where the two face each other: the Arabic
  /// and its transliteration, the other translations then under the translation's own; with
  /// neither on, the other translations, as the site's columns have them (`bookPair`).
  private static func across(_ beside: [Additional]) -> [Additional] {
    let script = beside.filter { $0 == .arabic || $0 == .transliteration }
    return script.isEmpty ? beside : script
  }

  /// A press on the book, on a verse's number or its words: its sheet, or while choosing, the
  /// verse chosen or let go, washed as a picked verse is.
  private func press(_ press: Book.Press?, in paragraph: Paragraph) {
    guard let press, let key = VerseKey(press.verse) else { return }
    pick(key)
  }

  // MARK: Acting on a verse

  /// A verse's long press (`VerseMenu`).
  private func menu(for verse: Verse) -> some View {
    VerseMenu(
      key: verse.key, text: VerseCopy.text([verse], in: text.value, settings: settings, reading: settings.mode == .reading),
      bookmarked: isBookmarked(verse.key), bookmark: { toggleBookmark(verse.key) },
      recite: catalog.reciters.isEmpty ? nil : { play(verse.key) },
      show: { shown = $0 }, ask: { ask(verse.key) },
      about: { about.show(verse.key) },
      select: {
        selecting = true
        chosen = [verse.key]
      }
    )
  }

  // MARK: Choosing verses

  /// A verse tapped: its sheet, felt as it opens, or while choosing, chosen or let go with a
  /// selection.
  private func pick(_ key: VerseKey) {
    if selecting {
      Haptics.play(.selection)
      chosen.formSymmetricDifference([key])
    } else {
      Haptics.play(.tap)
      about.show(key)
    }
  }

  private func endSelecting() {
    selecting = false
    chosen = []
  }

  /// The chosen verses as Copy takes them, in the book's order (`VerseCopy`).
  private var chosenText: String {
    let verses = text.value?.numbered.filter { chosen.contains($0.key) } ?? []
    // Reading's copy carries what it shows: the primary, the texts beside it, its subtitles and
    // its notes.
    return VerseCopy.text(verses, in: text.value, settings: settings, reading: settings.mode == .reading)
  }

  /// While choosing, as the system's lists select: the count where the title stands, Done to
  /// leave, and at the foot the whole sura chosen or let go, then what is done with the verses
  /// chosen: copy, share (the same words), read them as plain text, ask about them.
  @ToolbarContentBuilder
  private var selectionBar: some ToolbarContent {
    ToolbarItem(placement: .principal) {
      Text(chosen.isEmpty ? "Select Verses" : "\(chosen.count) Selected")
        .role(WSTokens.Role.label)
        .monospacedDigit()
        .foregroundStyle(WSTokens.Color.ink1)
    }
    ToolbarItem(placement: .topBarTrailing) {
      Button("Done", action: endSelecting)
    }
    ToolbarItemGroup(placement: .bottomBar) {
      let all = text.value?.numbered.map(\.key) ?? []
      let whole = !all.isEmpty && chosen.count == all.count
      Button(whole ? "Deselect All" : "Select All") { chosen = whole ? [] : Set(all) }
      Spacer()
      let words = chosenText
      Group {
        Button("Copy", systemImage: copiedChosen ? "checkmark" : "doc.on.doc") {
          UIPasteboard.general.string = words
          copiedChosen = true
          noteChosen()
        }
        ShareLink(item: words) { Label("Share", systemImage: "square.and.arrow.up") }
          .simultaneousGesture(TapGesture().onEnded { noteChosen() })
        Button("Text", systemImage: "doc.plaintext") {
          shown = ShownText(title: VerseCopy.label(chosen), text: words)
          noteChosen()
        }
        Button("Ask", systemImage: "sparkles") {
          noteChosen()
          // One verse is the chat's subject, its card and its questions; several, a question.
          if chosen.count == 1, let key = chosen.first {
            router.show(.chat(verse: key))
          } else {
            router.show(.chat(draft: VerseCopy.question(chosen)))
          }
          endSelecting()
        }
      }
      .disabled(chosen.isEmpty)
    }
  }

  private func isLive(_ key: VerseKey) -> Bool { player.current?.id == key.description }

  /// Glides the page to hold `place` where the recited verse is held (`steady`). Next to rows
  /// already built (`near`, the verse before on the screen) the glide is direct; otherwise the
  /// page is set with the verse at its foot, unseen, and glides the last screen, as a landing
  /// does, rather than gliding over rows not yet built, which jitters as each takes its height.
  private func glideTo(_ place: String, near: Bool, id: String, proxy: ScrollViewProxy) async {
    if !near {
      var jump = Transaction()
      jump.disablesAnimations = true
      withTransaction(jump) { proxy.scrollTo(place, anchor: Self.arriving) }
      try? await Task.sleep(for: .milliseconds(50))
      guard !Task.isCancelled, player.current?.id == id else { return }
    }
    glide.start(WSTokens.Motion.page)
    withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.page)) {
      proxy.scrollTo(LandingMark.id(place), anchor: Self.steady)
    }
  }

  /// Whether the recitation ran on from `old` to `id`, the item after it in the list playing, as a
  /// recitation goes verse by verse, rather than starting anew or stepping elsewhere. A list
  /// without `old` is the next sura run on into.
  private static func runsOn(from old: String, to id: String, in queue: [Player.Item]) -> Bool {
    guard let i = queue.firstIndex(where: { $0.id == old }) else { return queue.first?.id == id }
    return queue.indices.contains(i + 1) && queue[i + 1].id == id
  }

  /// The reader took the page by hand while this sura is recited: the page is theirs until they
  /// ask for the verse again or a new recitation begins.
  private func letGo() {
    guard player.current.flatMap({ VerseKey($0.id) })?.chapter == chapter.chapterNumber else { return }
    follow.letGo = true
    // A verse already gone from sight as the hand passed the nudge offers the way back at once.
    if let live = follow.live, !inView.ids.contains(live) {
      follow.away = Self.side(of: live, in: inView, sura: chapter.chapterNumber)
    }
  }

  /// Which way a row or paragraph lies from what stands on the screen: below where it comes after
  /// the verse at the top of the scroll, or where nothing is in view yet (the opening). The scroll's
  /// own top row comes first: a row with the Arabic and two translations is taller than what a
  /// phone shows whole, so the rows standing whole can be none at all, and the way back then
  /// pointed down to a verse above.
  private static func side(of place: String, in rows: VisibleRows, sura: Int) -> Follow.Side {
    let atTop = rows.top.flatMap(VerseKey.init).flatMap { $0.chapter == sura ? $0.verse : nil }
    guard let verse = VerseKey(place)?.verse,
      let top = atTop ?? rows.ids.compactMap(VerseKey.init).filter({ $0.chapter == sura }).map(\.verse).min()
    else { return .below }
    return verse > top ? .below : .above
  }

  /// How far through the sura the reader stands, for history: the verse at the top of the screen,
  /// or past it the one the scroll's fraction reaches, so the sura's foot reads its last verse.
  /// Read only when history asks, never in `body`.
  private var reachInSura: Reach? {
    var verse = position.flatMap(VerseKey.init).flatMap { $0.chapter == chapter.chapterNumber ? $0.verse : nil }
    if let text = text.value, progress.fraction > 0, let at = Self.verse(at: progress.fraction, in: text) {
      verse = max(verse ?? 0, at)
    }
    guard let verse, verse > 0 else { return nil }
    return Reach(progress: Double(verse) / Double(max(1, chapter.verseCount)), reached: "\(verse)")
  }

  private var playingHere: Bool {
    player.isPlaying && player.current.flatMap({ VerseKey($0.id) })?.chapter == chapter.chapterNumber
  }

  private func play(_ key: VerseKey) {
    VisitTracker.shared.noteVerse(key)
    follow.take()
    if isLive(key) { player.toggle() } else { Recitation.play(key.chapter, from: key.verse, on: player) }
  }

  /// The chat about the verse, as its own screen: the verse's card at its head and the questions
  /// to ask of it, one pressed waiting in the field for the reader to send or change.
  private func ask(_ key: VerseKey) {
    VisitTracker.shared.noteVerse(key)
    router.show(.chat(verse: key))
  }

  /// The verses chosen, each a look of its own, as a verse acted on alone is.
  private func noteChosen() {
    for key in chosen { VisitTracker.shared.noteVerse(key) }
  }

  /// Listen: the recitation from the verse in view, or a pause where it is this sura already.
  private func reciteFromView() {
    follow.take()
    if player.current.flatMap({ VerseKey($0.id) })?.chapter == chapter.chapterNumber {
      player.toggle()
    } else {
      Recitation.play(chapter.chapterNumber, from: max(1, verseInView()?.verse ?? 1), on: player)
    }
  }

  /// The verse being read: in Reading, the one on the first line under the bar, as its
  /// paragraphs say; in Verses, the row at the top of the scroll. Where neither names a verse
  /// (the scroll's position names the opening, or has not been reported), the first of the rows
  /// standing whole on the screen, which the rows report as they come into view.
  private func verseInView() -> VerseKey? {
    if settings.mode == .reading, let top = pages.verseAtTop().flatMap(VerseKey.init) { return top }
    if let top = position.flatMap(VerseKey.init), top.chapter == chapter.chapterNumber { return top }
    return inView.ids.compactMap(VerseKey.init).filter { $0.chapter == chapter.chapterNumber }.min { $0.verse < $1.verse }
  }

  /// Where a verse stands on the page: its row, or in Reading the paragraph that holds it.
  /// The verse a fraction of the way down the sura, for the progress bar, which reads the
  /// scroll's height: each verse weighed by its length, as its height on the page roughly is,
  /// with a row's own room added, so a long verse takes as much of the bar as of the page and
  /// the place let go is where the bar stays. 0 the first, 1 the last.
  static func verse(at fraction: Double, in text: SuraText) -> Int? {
    let verses = text.numbered
    guard !verses.isEmpty else { return nil }
    let weights = verses.map { verse in
      Double(verse.texts.values.reduce(0) { $0 + $1.utf16.count } + verse.arabic.utf16.count / 2) + Self.rowWeight
    }
    let target = min(1, max(0, fraction)) * weights.reduce(0, +)
    var reached = 0.0
    for (index, weight) in weights.enumerated() {
      reached += weight
      if reached >= target { return verses[index].verseNumber }
    }
    return verses.last?.verseNumber
  }

  /// A row's room apart from its words, in characters' worth: its number, padding and gap.
  private static let rowWeight = 80.0

  private func anchor(for key: VerseKey, in text: SuraText) -> String {
    guard settings.mode == .reading else { return key.description }
    return Paragraph.gather(text).first { $0.verses.contains { $0.key == key } }?.id ?? key.description
  }

  /// Remembers the verse at the top of the screen, which the Quran room offers to carry on from,
  /// and the sura among those read lately (`RecentReads`).
  private func keepPlace() {
    guard let id = position, let key = VerseKey(id) else { return }
    UserDefaults.standard.set(id, forKey: Preferences.Key.lastVerse)
    RecentReads.add(key)
  }

  private func isBookmarked(_ key: VerseKey) -> Bool { Bookmarks.has(.verse, key.description) }

  private func toggleBookmark(_ key: VerseKey) {
    VisitTracker.shared.noteVerse(key)
    bookmarking = Bookmarks.toggle(.verse, key.description, signedIn: session.user != nil)
  }

  private func load() async {
    if text.value == nil { text = .loading }
    do {
      let loaded = try await QuranAPI.sura(chapter.chapterNumber, in: settings.translations)
      if settings.showsWords, wordsSura != chapter.chapterNumber {
        // Marked read only once read: a failed read is asked again at the next load (word by word
        // turned on again, a language changed), rather than leaving the sura without its words.
        if let rows = try? await QuranAPI.words(chapter.chapterNumber) {
          wordsSura = chapter.chapterNumber
          words = Dictionary(rows.map { ($0.verseNumber, $0.words) }, uniquingKeysWith: { a, _ in a })
        } else {
          wordsSura = nil
          words = [:]
        }
      }
      let previous = self.loaded
      let first = previous != chapter.chapterNumber
      text = .loaded(loaded)
      book.reset()
      self.loaded = chapter.chapterNumber
      if first {
        if let verse = route.verse {
          landing = VerseKey(chapter: chapter.chapterNumber, verse: verse)
        } else if previous != nil {
          rewind += 1
        } else {
          position = nil
        }
        if route.listen, player.current.flatMap({ VerseKey($0.id) })?.chapter != chapter.chapterNumber {
          Recitation.play(chapter.chapterNumber, on: player)
        }
      }
    } catch {
      if text.value == nil { text = .failed(error.loadMessage) }
    }
  }
}

/// The sura's title with the verse the reader has reached. The scroll's progress is the one thing
/// it observes, so a scroll draws this title again and nothing else; the verse itself is read
/// where Listen reads it, the row or line at the top of the screen, which the page tracks without
/// redrawing.
private struct SuraPlace: View {
  let chapter: Chapter
  let progress: ScrollProgress
  let verse: () -> Int?

  var body: some View {
    // Read only to be drawn again as the scroll moves.
    let _ = progress.fraction
    SuraTitle(chapter: chapter, verse: verse().flatMap { $0 >= 1 && $0 <= chapter.verseCount ? $0 : nil })
  }
}

/// The sura's name and number at the bar's leading end, bare of the bar's glass on iOS 26. It gives
/// way while the cover's name stands at the head of the page, as Apple Music's album title does,
/// so the name is never on the screen twice.
private struct TitleItem: ToolbarContent {
  let chapter: Chapter
  let shown: Bool
  let progress: ScrollProgress
  /// The verse at the top of the screen, as Listen starts from.
  let verse: () -> Int?

  var body: some ToolbarContent {
    if #available(iOS 26, *) {
      ToolbarItem(placement: .topBarLeading) { title }
        .sharedBackgroundVisibility(.hidden)
    } else {
      ToolbarItem(placement: .topBarLeading) { title }
    }
  }

  private var title: some View {
    SuraPlace(chapter: chapter, progress: progress, verse: verse)
      .opacity(shown ? 1 : 0)
      .allowsHitTesting(shown)
      .accessibilityHidden(!shown)
      .animation(.easeOut(duration: WSTokens.Motion.fast), value: shown)
  }
}

/// How the sura opens, the same in every mode: its cover at the head (`CoverHead`), its name the
/// door to every sura, its transliteration and its facts beneath. Then the Basmalah where the sura
/// has one, centered and set apart by space, never numbered: its subtitle, ﷽, and its translation
/// beneath as an epigraph, whole in every mode (never word by word). While it is recited (verse 0),
/// both breathe in the accent (`breathing`), as a verse recited takes the wash.
private struct Opening: View {
  let chapter: Chapter
  let text: SuraText
  let space: HeroSpace
  @Binding var heroUp: Bool
  @Environment(Router.self) private var router
  @Environment(Player.self) private var player
  private let settings = ReaderSettings.shared
  @ScaledMetric(relativeTo: .title) private var basmalahSize = WSTokens.Role.title.size

  /// Whether the Basmalah is being recited: the recitation's verse 0 of this sura.
  private var recited: Bool { player.current?.id == "\(chapter.chapterNumber):0" }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      CoverHead(
        visual: "sura-\(chapter.chapterNumber)", tone: ChapterTile.tone(chapter.chapterNumber), space: space, up: $heroUp,
        name: chapter.title, subtitle: chapter.titleTransliterated, facts: chapter.facts,
        choices: Chapter.choices, current: "\(chapter.chapterNumber)",
        choose: { id in if let n = Int(id) { router.replaceTop(with: .sura(n)) } }
      )
      if let basmalah = text.basmalah {
        VStack(spacing: WSTokens.Space.md) {
          if let subtitle = text.subtitles[0] { SubtitleLine(text: subtitle) }
          // The one-glyph Basmalah in the system's Arabic: the Quran face draws it as a line the
          // width of a page. Its strokes fall well below its line, so it keeps room beneath them
          // and never touches the words under it.
          Text("\u{FDFD}")
            .font(Font.system(size: basmalahSize))
            .breathing(recited, ink: WSTokens.Color.ink1)
            .padding(.bottom, WSTokens.Space.sm)
            .accessibilityHidden(true)
          // The Basmalah stands whole in every mode, Words included: it opens the sura rather than
          // being one of its verses, so it is never broken into word blocks.
          // In the book's voice, small caps with their capitals whole, as an epigraph is set, and
          // held in from the sides, so it reads as a quiet line under the Basmalah rather than a
          // label across the page.
          Text(Marks.plain(basmalah.text(settings.primary)))
            .font(Font(Book.small(caps: true, capitals: true)))
            .tracking(WSTokens.Role.subhead.size * 0.06)
            .breathing(recited, ink: WSTokens.Color.ink2)
            .multilineTextAlignment(.center)
            .padding(.horizontal, WSTokens.Space.lg)
        }
        .frame(maxWidth: .infinity)
        .padding(.top, WSTokens.Space.xl)
        .padding(.bottom, WSTokens.Space.lg)
      } else {
        Spacer().frame(height: WSTokens.Space.lg)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// A paragraph of Reading mode: its verses, its subtitle where it starts at one, and the footnotes
/// that follow it.
/// What Reading builds of a sura, kept between the reader's passes: the paragraphs gathered once
/// for the text loaded, and each paragraph's set text under the verses washed in it. A pass that
/// changes one wash (a verse picked for its sheet, a verse reached in a recitation) builds that
/// paragraph alone; before, every pass gathered the sura and set every paragraph again, which in
/// a long sura held a picked verse's sheet back by a second. Held by reference and never
/// observed, so keeping it changes nothing the page is drawn from.
@MainActor
final class BookCache {
  private var gathered: [Paragraph]?
  private var texts: [String: NSAttributedString] = [:]
  private var labels: [String: String] = [:]
  private var notes: [String: NSAttributedString] = [:]
  /// The type size and appearance the text was set in; either changing sets it again.
  private var look: String?
  /// What the paragraphs were gathered for (the texts beside them, the footnotes); a change
  /// gathers and sets them again.
  private var shape: String?

  /// Forgets everything, for a text newly loaded (a sura, a language).
  func reset() {
    gathered = nil
    texts = [:]
    labels = [:]
    notes = [:]
  }

  func paragraphs(of text: SuraText, size: DynamicTypeSize, scheme: ColorScheme, shape: String) -> [Paragraph] {
    if self.shape != shape {
      self.shape = shape
      reset()
    }
    let now = "\(size)|\(scheme)"
    if look != now {
      look = now
      texts = [:]
      notes = [:]
    }
    if let gathered { return gathered }
    let made = Paragraph.gather(text)
    gathered = made
    return made
  }

  /// A paragraph's text with the washes that fall in it, set by `make` the first time. `part`
  /// names one of the texts beside it, each kept apart from the paragraph's own.
  func text(of paragraph: Paragraph, part: String = "", marked: Set<String>, flush: Bool, dropping: Bool, make: (Set<String>) -> NSAttributedString) -> NSAttributedString {
    let here = marked.filter { key in paragraph.verses.contains { $0.id == key } }
    let key = "\(paragraph.id)|\(part)|\(here.sorted().joined(separator: ","))|\(flush)|\(dropping)"
    if let kept = texts[key] { return kept }
    let made = make(here)
    texts[key] = made
    return made
  }

  func label(of paragraph: Paragraph, make: () -> String) -> String {
    if let kept = labels[paragraph.id] { return kept }
    let made = make()
    labels[paragraph.id] = made
    return made
  }

  func note(_ key: VerseKey, _ note: String, make: () -> NSAttributedString) -> NSAttributedString {
    let id = "\(key)|\(note)"
    if let kept = notes[id] { return kept }
    let made = make()
    notes[id] = made
    return made
  }
}

struct Paragraph: Identifiable {
  let verses: [Verse]
  let subtitle: String?
  let footnotes: [(key: VerseKey, note: String)]
  var id: String { verses.first?.id ?? "" }

  /// The site's rules (`gather()`): a subtitle starts a paragraph; one ends after a verse with
  /// footnotes once it holds 60 words or more, and after 170 in any case. With texts set beside
  /// it a paragraph is 30 to 80 words: each stands with its own in every text, and a long one
  /// sent the eye too far to find its place in the next. With Footnotes off none is kept, and
  /// only the length ends a paragraph, as the site gathers a book without its notes.
  static let fewest = 60
  static let most = 170
  static let pairedFewest = 30
  static let pairedMost = 80

  @MainActor
  static func gather(_ text: SuraText) -> [Paragraph] {
    var result: [Paragraph] = []
    var verses: [Verse] = []
    var subtitle: String?
    var notes: [(key: VerseKey, note: String)] = []
    var count = 0
    let settings = ReaderSettings.shared
    let primary = settings.primary
    let paired = !settings.beside.isEmpty
    let fewest = paired ? pairedFewest : Self.fewest
    let most = paired ? pairedMost : Self.most
    let noted = settings.footnotes

    func close() {
      guard !verses.isEmpty else { return }
      result.append(Paragraph(verses: verses, subtitle: subtitle, footnotes: notes))
      verses = []
      subtitle = nil
      notes = []
      count = 0
    }

    for verse in text.numbered {
      if let heading = text.subtitles[verse.verseNumber] {
        close()
        subtitle = heading
      }
      verses.append(verse)
      count += verse.text(primary).split(separator: " ").count
      let own = noted ? text.footnotes[verse.verseNumber] ?? [] : []
      notes += own.map { (key: verse.key, note: $0) }
      if (!own.isEmpty && count >= fewest) || count >= most { close() }
    }
    close()
    return result
  }
}

#Preview {
  NavigationStack {
    ReaderView(route: ReaderRoute(
      chapter: Chapter(chapterNumber: 1, verseCount: 7, revelationOrder: 5, titleEnglish: "The Key",
                       titleArabic: "الفاتحة", titleTransliterated: "Al-Fatehah"),
      verse: nil))
  }
  .previewEnvironment()
}

extension View {
  /// Keeps `id` in `rows` while this stands whole on the screen (iOS 18); before, nothing is
  /// known to be in sight and the reader follows as it did.
  @ViewBuilder
  func watchesView(_ id: String, in rows: VisibleRows) -> some View {
    if #available(iOS 18, *) {
      onScrollVisibilityChange(threshold: 0.95) { visible in
        if visible { rows.ids.insert(id) } else { rows.ids.remove(id) }
        rows.seen?(id, visible)
      }
    } else {
      self
    }
  }
}

/// When the page's last glide comes to rest. A move waits it out rather than starting over it: a
/// scroll begun while an animated one still runs snapped the page to its top, and cancelling the
/// task that began a glide does not stop the glide. A class, so a write redraws nothing.
@MainActor
final class Glide {
  private var settles = ContinuousClock.now

  /// A glide of `seconds` begins now.
  func start(_ seconds: Double) {
    settles = ContinuousClock.now + .seconds(seconds)
  }

  /// Returns once the glide running, if any, has come to rest, or at once when cancelled.
  func finish() async {
    let left = settles - ContinuousClock.now
    if left > .zero { try? await Task.sleep(for: left) }
  }
}

/// The ids of what stands whole on the screen, written as the scroll moves and read only when a
/// recitation would move the page. A class, so a write is not a change the reader redraws for.
@MainActor
final class VisibleRows {
  var ids: Set<String> = []
  /// The row at the top of the scroll, as its position names it, whole on the screen or not.
  var top: String?
  /// Told each time a row comes whole into sight or leaves it.
  var seen: (@MainActor (String, Bool) -> Void)?
}

/// Whether the reader's page follows the verse recited. The reader moving the page by hand lets it
/// go (`letGo`), read only when a verse changes, so it redraws nothing; while let go and the verse
/// is out of sight, which way it lies (`away`), which the way back over the page alone draws.
@MainActor @Observable
final class Follow {
  enum Side { case above, below }
  @ObservationIgnored var letGo = false
  /// The verse recited's place on the page: its row, or in Reading the paragraph that holds it.
  @ObservationIgnored var live: String?
  var away: Side?

  /// The page follows again.
  func take() {
    letGo = false
    if away != nil { away = nil }
  }
}

extension View {
  /// Calls `taken` once the person's hand has moved this scroll more than `beyond` points, from
  /// iOS 18, where a scroll reports its phase; before, a hand cannot be told from the app's own
  /// glide. A drag and the coast after it are one move, measured from where the finger first
  /// took the page; the app's own scroll (`animating`) is never a hand.
  @ViewBuilder
  func onScrollTaken(beyond: CGFloat, _ taken: @escaping () -> Void) -> some View {
    if #available(iOS 18, *) {
      modifier(ScrollTaken(beyond: beyond, taken: taken))
    } else {
      self
    }
  }
}

@available(iOS 18, *)
private struct ScrollTaken: ViewModifier {
  let beyond: CGFloat
  let taken: () -> Void
  /// Where the hand took the page, while it moves it. A class, so a write redraws nothing.
  @State private var hand = Hand()

  @MainActor
  final class Hand {
    var from: CGFloat?
  }

  func body(content: Content) -> some View {
    content
      .onScrollPhaseChange { _, phase, context in
        switch phase {
        case .tracking, .interacting:
          if hand.from == nil { hand.from = context.geometry.contentOffset.y }
        case .decelerating:
          break
        default:
          hand.from = nil
        }
      }
      .onScrollGeometryChange(for: CGFloat.self, of: { $0.contentOffset.y }) { _, y in
        guard let from = hand.from, abs(y - from) > beyond else { return }
        hand.from = nil
        taken()
      }
  }
}

/// The way back to the verse recited, while the reader has taken the page elsewhere and the verse
/// is out of sight: a small glass capsule at the page's foot, above the bars, with the verse and
/// which way it lies. Gone once the page follows again or the verse is back in sight. With the verse recited in another sura, the same capsule stands with that
/// verse and an arrow forward, and opens the reader there. Never while verses are chosen.
private struct JumpToLive: View {
  let follow: Follow
  /// The verse recited, in whatever sura.
  let verse: VerseKey?
  /// The sura on the page.
  let sura: Int
  let hidden: Bool
  let jump: (VerseKey) -> Void

  /// The arrow the capsule shows, none while it is gone.
  private var arrow: String? {
    guard !hidden, let verse else { return nil }
    if verse.chapter != sura { return "arrow.forward" }
    return follow.away.map { $0 == .below ? "arrow.down" : "arrow.up" }
  }

  var body: some View {
    Group {
      if let arrow, let verse {
        Button { jump(verse) } label: {
          Label(verse.description, systemImage: arrow)
            .monospacedDigit()
        }
        .glassAction(size: .small)
        .accessibilityLabel(
          verse.chapter == sura
            ? String(localized: "Back to verse \(verse.description)")
            : String(localized: "Go to verse \(verse.description)")
        )
        .transition(.scale(scale: 0.8).combined(with: .opacity))
      }
    }
    .animation(.easeOut(duration: WSTokens.Motion.fast), value: arrow)
  }
}

/// The reader's column: eager, or lazy for a mode whose rows are heavy, either one the scroll's
/// target layout.
private struct ReaderStack<Content: View>: View {
  let lazy: Bool
  let spacing: CGFloat
  @ViewBuilder var content: Content

  var body: some View {
    if lazy {
      LazyVStack(alignment: .leading, spacing: spacing) { content }.scrollTargetLayout()
    } else {
      VStack(alignment: .leading, spacing: spacing) { content }.scrollTargetLayout()
    }
  }
}

/// The verse whose sheet is open in the reader. Read only where it shows (the sheet's host, and
/// the rows and paragraphs it washes, each through `Reader`), so a sheet opened or closed redraws
/// those alone. Its wash comes and goes quickly, as a tap's does.
@MainActor @Observable
final class OpenVerse {
  var key: VerseKey?

  func show(_ key: VerseKey?) {
    withAnimation(.easeOut(duration: WSTokens.Motion.fast)) { self.key = key }
  }

  /// Its content drawn with the open verse, read here rather than in the view around it.
  struct Reader<Content: View>: View {
    let open: OpenVerse
    @ViewBuilder let content: (VerseKey?) -> Content

    var body: some View { content(open.key) }
  }
}

/// The open verse's sheet, presented from a view of its own so the reader around it is not drawn
/// again as it opens and closes.
private struct VerseSheetHost: View {
  let open: OpenVerse
  let inSura: Int
  /// The verse as the reader already holds it, which the sheet opens on before reading the rest.
  let seed: (VerseKey) -> Verse?
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session

  var body: some View {
    // Read here in the body, so the host is drawn again as the verse changes; a read only in the
    // binding would be seen by no one.
    let key = open.key
    Color.clear
      .sheet(item: Binding(get: { key }, set: { open.show($0) })) { key in
        NavigationStack { VerseSheet(key: key, inSura: inSura, seed: seed(key)) }
          .environment(player).environment(router).environment(session)
          .presentationDetents([.medium, .large])
      }
  }
}

/// A point just above a verse or a paragraph, which a landing scrolls to with its top: the verse's
/// top then stands under the bar with air above it however tall the verse is.
enum LandingMark {
  static func id(_ place: String) -> String { "\(place)#top" }
}

private extension View {
  func landingMark(_ place: String) -> some View {
    background(alignment: .top) {
      Color.clear
        .frame(width: 1, height: 1)
        .offset(y: -WSTokens.Space.lg)
        .id(LandingMark.id(place))
        .accessibilityHidden(true)
    }
  }
}

extension View {
  /// A line set in `ink` that, while `on` (the line being recited), fades into the accent and back
  /// on a slow breath (`Motion.breathe`), as the site's Basmalah does; under Reduce Motion it holds
  /// the accent still.
  func breathing(_ on: Bool, ink: Color) -> some View { modifier(Breathing(on: on, ink: ink)) }
}

private struct Breathing: ViewModifier {
  let on: Bool
  let ink: Color
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  func body(content: Content) -> some View {
    if on, !reduceMotion {
      content.phaseAnimator([false, true]) { view, lit in
        view.foregroundStyle(lit ? WSTokens.Color.accent : ink)
      } animation: { _ in
        .easeInOut(duration: WSTokens.Motion.breathe)
      }
    } else {
      content
        .foregroundStyle(on ? WSTokens.Color.accent : ink)
        .animation(.easeOut(duration: WSTokens.Motion.settle), value: on)
    }
  }
}
