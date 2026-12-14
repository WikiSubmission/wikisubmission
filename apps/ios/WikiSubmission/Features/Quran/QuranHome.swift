import Combine
import SwiftUI
import WSTokens

/// The Quran's front on the backdrop, as Apple Books opens on Reading Now: a row that swipes, the
/// day's card, the day's verse on glass, whole, then the sura being read on its cover, where it
/// stands and how far through, which opens it there; Bookmarks, Random and the languages beneath. Then the book
/// laid out as the site's Quran front sets it, a row each, alternating between the band and the
/// page: Chapters, every sura a poster, with Recent beneath (`RecentShelf`), every kind of history
/// together; Appendices, the introduction and the appendices in the same
/// cards; Explore, the topics, themes and figures as Search's grid of cards, two dozen at random
/// (`ExploreGrid`). The first two headings open their shelf whole in a sheet of cards
/// (`BookSheet`), and the list button at their end in a sheet of rows, where the suras and the
/// appendices are found by number or name and the suras take their order; Explore's opens the
/// subjects found by name (`TopicsView`). Last, Ask SubmissionAI (`AskSection`).
struct QuranHome: View {
  @Environment(Router.self) private var router
  /// The shelf opened whole in a sheet from its row's heading, as cards, or as rows from the list
  /// button at its end. One value, so the sheet never reads the way it was opened a step late.
  @State private var sheet: BookSheet.Opening?
  @AppStorage(Preferences.Key.suraOrder) private var order: SuraOrder = .standard
  private let catalog = Catalog.shared
  private let history = History.shared

  var body: some View {
    LoadState(state: catalog.chapters, retry: catalog.load) { all in
      ScrollView {
        VStack(alignment: .leading, spacing: 0) {
          QuranHead()
            .pageSection(band: false)
            // The backdrop the site's Quran front opens on, reaching up under the title and the
            // status bar, and staying behind at half speed, fading, as the page scrolls.
            .background(alignment: .top) {
              Backdrop(drawing: .flourish, prominence: 1.5)
                .frame(height: WSTokens.Figure.hero * 1.6)
                .offset(y: -WSTokens.Figure.hero * 0.9)
                .visualEffect { content, proxy in
                  let risen = max(0, -proxy.frame(in: .scrollView).minY)
                  return content.offset(y: risen * 0.5).opacity(1 - min(1, risen / 360))
                }
            }
          // Recent under the suras, in their band, so the rows keep alternating; it draws nothing
          // while History is empty.
          VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
            shelf(.chapters, order: $order) {
              ChapterGrid(chapters: order.ordered(all))
            }
            if !RecentShelf.latest(history).isEmpty {
              RecentShelf(search: { router.show(.search($0)) }, more: { router.show(.history()) })
            }
          }
          .pageSection(band: true)
          shelf(.documents) {
            LoadState(state: catalog.documents, retry: catalog.loadDocuments) { documents in
              DocumentCards(documents: documents)
            }
          }
          .pageSection(band: false)
          ExploreGrid()
            .pageSection(band: true)
          // The card says what it is: no heading over it.
          AskSection()
            .pageSection(band: false)
        }
        .padding(.bottom, WSTokens.Space.xl)
      }
      .scrollIndicators(.hidden)
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
    .navigationTitle("Quran")
    // The packs are checked each time the tab comes into view (`Packs.engaged`); the names it
    // holds are read again by the app as a newer Quran lands. The day's verse is read again too
    // (`Suggestions.engaged`), and a new day's goes on to the widget.
    .onAppear {
      Packs.engaged()
      Task {
        await Suggestions.shared.engaged()
        await VerseWidgetShare.update()
      }
    }
    .sheet(item: $sheet) { BookSheet(shelf: $0.shelf, listed: $0.listed).environment(router) }
    .task {
      await catalog.load()
      await catalog.loadDocuments()
    }
  }

  /// A shelf's row under its heading, the heading the way to the whole shelf as cards and the
  /// list button at its end the way to it as rows; the suras' order, where given, after it.
  private func shelf<Content: View>(
    _ shelf: BookShelf, order: Binding<SuraOrder>? = nil, @ViewBuilder content: () -> Content
  ) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      SectionHeader(
        title: LocalizedStringKey(shelf.title),
        more: { sheet = .init(shelf: shelf) },
        list: { sheet = .init(shelf: shelf, listed: true) },
        order: order
      )
      content()
    }
  }
}

/// The head of the Quran's front: the day's row (`TodayRow`), then the ways in that need no
/// choosing, Bookmarks and Random, and the languages the Quran is read in.
private struct QuranHead: View {
  @Environment(Router.self) private var router
  @Environment(\.pageMargin) private var margin
  private let catalog = Catalog.shared
  @State private var choosingLanguages = false

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      TodayRow()
      // Three labels outgrow a phone's width, which broke each onto two lines; the row scrolls
      // sideways instead, as the head row above does, each label whole on one line.
      ScrollView(.horizontal) {
        HStack(spacing: WSTokens.Space.sm) {
          // The languages read first, by name, raising their choices (`LanguagesSheet`).
          Button(ReaderSettings.shared.languagesMark, systemImage: "globe") { choosingLanguages = true }
            .glassAction(size: .small)
            .accessibilityLabel("Languages, \(ReaderSettings.shared.languagesLabel)")
          Button("Bookmarks", systemImage: "bookmark") { router.show(.bookmarks) }
            .glassAction(size: .small)
          Button("Random", systemImage: "dice") {
            if let key = Suggestions.random(from: catalog.chapters.value ?? []) { router.show(.sura(key.chapter, verse: key.verse)) }
          }
          .glassAction(size: .small)
          .accessibilityLabel("Random verse")
        }
        .lineLimit(1)
        .fixedSize()
      }
      .contentMargins(.horizontal, margin, for: .scrollContent)
      .scrollIndicators(.hidden)
      .scrollClipDisabled()
      .sheet(isPresented: $choosingLanguages) { LanguagesSheet() }
    }
  }
}

/// The day's row that swipes, as the site's: the Daily reading, its painting, title and passage,
/// opening its screen (`DailyCard`), where a day is written for today; the day's verse
/// (`DayVerse`); then where the reader is (`ContinueTile`). Whole at the head of the Quran tab;
/// compact on Explore, under Ask SubmissionAI: the same cards, a little lower, as the site's. The
/// row stands the height of its tallest card and at least 280 points, 240 compact, as the site's
/// `day-row` holds it, so a short verse or a day with no card never leaves it too low. The Daily
/// reading's card stands wider than the others where its Learn and Flashcards need the room
/// (`WideEnough`), so neither label is ever cut short.
struct TodayRow: View {
  var compact = false
  /// The width a card takes, read from the day's verse, which always stands.
  @State private var cardWidth: CGFloat = 0
  @Environment(\.pageMargin) private var margin
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  /// Today's day, whole, where one is written for today and could be read; none leaves no gap.
  @State private var today: QuranDay?
  /// Each time the row is shown, and each new day, so the day's card is read again.
  @State private var visits = 0

  var body: some View {
    // Each card the width of the page less a little, so the next one shows at the edge and says
    // the row swipes; they stand one height, the tallest's. It runs to the screen's edges.
    ScrollView(.horizontal) {
      HStack(alignment: .top, spacing: WSTokens.Space.sm) {
        if let today, cardWidth > 0 {
          WideEnough(width: cardWidth) {
            DailyCard(day: today)
              .frame(minHeight: height)
          }
          .transition(.opacity)
        }
        DayVerse()
          .frame(minHeight: height)
          .containerRelativeFrame(.horizontal) { length, _ in width(length) }
          .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { cardWidth = $0 }
        ContinueTile()
          .frame(minHeight: height)
          .containerRelativeFrame(.horizontal) { length, _ in width(length) }
      }
      .fixedSize(horizontal: false, vertical: true)
    }
    .contentMargins(.horizontal, margin, for: .scrollContent)
    // Freely, as every row scrolls: a swipe stops where it stops.
    .scrollIndicators(.hidden)
    // The glass's lift is not cut at the row's edges.
    .scrollClipDisabled()
    // Read again each time the row is shown, so a day written since shows on the card.
    .task(id: visits) {
      // The first read waits for the tab to be shown, which counts the first visit.
      guard visits > 0 else { return }
      // A read that fails keeps the card standing; none written for today takes it away.
      let read: QuranDay?
      do { read = try await DailyAPI.day(DailyCalendar.today) } catch { return }
      guard !Task.isCancelled else { return }
      // The card stands only once its day is read, and comes in with a short fade; Reduce Motion
      // shows it at once. A read again over a card already standing changes it in place.
      if today == nil, read != nil, !reduceMotion {
        withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { today = read }
      } else {
        today = read
      }
    }
    .onAppear { visits += 1 }
    // A phone left on the tab overnight comes back to the new day, and one open at midnight
    // moves on to it.
    .onChange(of: scenePhase) { _, now in
      if now == .active, today?.date != DailyCalendar.today { visits += 1 }
    }
    .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged).receive(on: DispatchQueue.main)) { _ in
      visits += 1
    }
  }

  /// A card's width: the page's less a little, so the next card shows at the edge. The compact
  /// row keeps it: narrower, the Daily reading's two buttons were cut short.
  private func width(_ length: CGFloat) -> CGFloat {
    length - WSTokens.Space.lg
  }

  /// The row's least height: 280 points, 240 on the compact row.
  private var height: CGFloat { WSTokens.Space.xl * (compact ? 6 : 7) }
}

/// A card at a row's width, or wider where what it holds needs more: its content is offered the
/// width and the card stands as wide as it comes back, never narrower. A row's card whose buttons
/// stand whole beside each other (`DailyCard`) grows to hold them rather than cutting a label.
private struct WideEnough: Layout {
  let width: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    guard let card = subviews.first else { return .zero }
    let size = card.sizeThatFits(ProposedViewSize(width: width, height: proposal.height))
    return CGSize(width: max(width, size.width), height: size.height)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(width: bounds.width, height: bounds.height))
  }
}

/// Where the reader is, as Apple Books holds up the book being read, from History: the latest
/// look at the Quran, a sura with the verses read ("2:12-40"), a verse to return to, or an
/// appendix or the introduction, on its cover (its tile's tone and geometry where it has none),
/// darkened at its head and foot, with a bar of how far through where that is known; a tap opens
/// it where it was left. Without history (none yet, or paused) it is the reader's kept place, and
/// before anything is read, the first sura, to begin. It fills the height of the row it stands in.
private struct ContinueTile: View {
  @Environment(Router.self) private var router
  @AppStorage(Preferences.Key.lastVerse) private var lastVerse = ""
  @State private var image: UIImage?
  private let catalog = Catalog.shared
  private let history = History.shared

  /// What the card holds up.
  private struct Face {
    var caption: String
    var title: String
    var subtitle: String?
    var foot: String
    var progress: Double?
    var visual: String
    var tone: Color
    var route: Route
    var label: String
  }

  /// The latest look at the Quran in History, while it keeps one and is not paused.
  private var latest: Visit? {
    guard !history.paused else { return nil }
    return history.visits.first { $0.kind != .work && $0.kind.isValid($0.ref) }
  }

  private var face: Face? {
    if let visit = latest, let shown = face(of: visit) { return shown }
    return kept
  }

  /// The reader's kept place, or the first sura to begin.
  private var kept: Face? {
    let last = VerseKey(lastVerse)
    let key = last ?? VerseKey(chapter: 1, verse: 1)
    guard let chapter = catalog.chapter(key.chapter) else { return nil }
    let n = chapter.chapterNumber
    let count = chapter.verseCount
    return Face(
      caption: last == nil ? String(localized: "Begin") : String(localized: "Continue"),
      title: chapter.title,
      subtitle: chapter.titleTransliterated,
      foot: last == nil ? String(localized: "Sura \(n), \(count) verses") : String(localized: "Verse \(key.verse) of \(count)"),
      progress: last == nil ? nil : Double(min(key.verse, count)) / Double(max(count, 1)),
      visual: "sura-\(n)",
      tone: ChapterTile.tone(n),
      route: .sura(n, verse: last?.verse),
      label: last == nil
        ? String(localized: "Begin with Sura \(n), \(chapter.title)")
        : String(localized: "Continue Sura \(n), \(chapter.title), at verse \(key.verse) of \(count)")
    )
  }

  /// A visit as the card holds it up, opening where History opens it (`Visit.route`).
  private func face(of visit: Visit) -> Face? {
    switch visit.kind {
    case .chapter:
      guard let chapter = catalog.chapter(Int(visit.ref) ?? 0) else { return nil }
      let n = chapter.chapterNumber
      let count = chapter.verseCount
      let read = visit.isFinished(verses: count)
      let range = visit.verseRange ?? String(localized: "Sura \(n)")
      let reached = visit.reached.flatMap(Int.init)
      return Face(
        caption: read ? String(localized: "Read Again") : String(localized: "Continue"),
        title: chapter.title,
        subtitle: chapter.titleTransliterated,
        foot: range,
        progress: reached.map { Double(min($0, count)) / Double(max(count, 1)) },
        visual: "sura-\(n)",
        tone: ChapterTile.tone(n),
        route: visit.route(catalog),
        label: read
          ? String(localized: "Read Sura \(n), \(chapter.title), again")
          : String(localized: "Continue Sura \(n), \(chapter.title), having read \(range)")
      )
    case .verse:
      guard let key = VerseKey(visit.ref), let chapter = catalog.chapter(key.chapter) else { return nil }
      return Face(
        caption: String(localized: "Return To"),
        title: chapter.title,
        subtitle: chapter.titleTransliterated,
        foot: visit.ref,
        progress: nil,
        visual: "sura-\(key.chapter)",
        tone: ChapterTile.tone(key.chapter),
        route: visit.route(catalog),
        label: String(localized: "Return to verse \(visit.ref), in \(chapter.title)")
      )
    case .appendix, .introduction:
      let number = visit.kind == .appendix ? Int(visit.ref) : nil
      let document = catalog.documents.value?.first { $0.appendixNumber == number && (number != nil || $0.key == "introduction") }
      let title = visit.title(catalog)
      let read = visit.isFinished(verses: nil)
      return Face(
        caption: read ? String(localized: "Read Again") : String(localized: "Continue"),
        title: title,
        subtitle: nil,
        foot: number.map { String(localized: "Appendix \($0)") } ?? String(localized: "Introduction"),
        progress: visit.progress,
        visual: document?.key ?? (number.map { "appendix-\($0)" } ?? "introduction"),
        tone: number.map(ChapterTile.tone) ?? WSTokens.Color.tilePlum,
        route: visit.route(catalog),
        label: read ? String(localized: "Read \(title) again") : String(localized: "Continue \(title)")
      )
    case .work:
      return nil
    }
  }

  var body: some View {
    if let face {
      let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
      Button {
        router.show(face.route)
      } label: {
        VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
          Text(face.caption)
            .role(WSTokens.Role.caption, weight: .semibold)
            .textCase(.uppercase)
            .tracking(WSTokens.Role.caption.size * 0.08)
            .opacity(0.85)
          Text(face.title)
            .role(WSTokens.Role.title)
            .lineLimit(2)
          if let subtitle = face.subtitle {
            Text(subtitle)
              .role(WSTokens.Role.subhead)
              .opacity(0.85)
              .lineLimit(1)
          }
          Spacer(minLength: WSTokens.Space.md)
          HStack(alignment: .firstTextBaseline) {
            Text(face.foot)
              .role(WSTokens.Role.subhead)
              .monospacedDigit()
            Spacer(minLength: WSTokens.Space.sm)
            Image(systemName: "arrow.right").font(.body.weight(.semibold))
          }
          if let progress = face.progress {
            ProgressView(value: min(1, max(0, progress)))
              .progressViewStyle(.linear)
              .tint(WSTokens.Color.accentInk)
          }
        }
        .padding(WSTokens.Space.md)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .foregroundStyle(WSTokens.Color.accentInk)
        .background { backdrop(face.tone) }
        .clipShape(shape)
        .contentShape(shape)
      }
      .buttonStyle(.plain)
      .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: image != nil)
      .task(id: face.visual) {
        image = nil
        image = await Covers.image(face.visual, pixels: 1200)
      }
      // An appendix's title is read from the documents, which this page may not have asked for.
      .task(id: latest?.kind) {
        if latest?.kind == .appendix || latest?.kind == .introduction { await catalog.loadDocuments() }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(face.label))
      .accessibilityAddTraits(.isButton)
    }
  }

  /// The sura's cover, cropped about its middle, darkened at the head and foot where the words
  /// stand; its tile until it loads, or where it has none.
  private func backdrop(_ tone: Color) -> some View {
    ZStack {
      TileBackdrop(tone: tone, flip: true)
      if let image {
        Image(uiImage: image).resizable().scaledToFill().transition(.opacity)
      }
      LinearGradient(
        stops: [
          .init(color: .black.opacity(0.6), location: 0),
          .init(color: .clear, location: 0.45),
          .init(color: .black.opacity(0.7), location: 1),
        ],
        startPoint: .top,
        endPoint: .bottom
      )
    }
  }
}

/// The day's verse on glass, whole, in the book's serif, under the day's theme, with its citation,
/// the two at the card's foot; a tap opens it in its sura. Another draws a verse from the whole
/// book in its place for as long as the page stands, the one shown crossing to it; each launch
/// opens on the day's verse again.
/// When the day's verse cannot be read (no connection and none kept), one drawn for the day from
/// the whole book stands in, read from the phone's packs. Until its words come, the card holds
/// their room as the system's placeholder.
private struct DayVerse: View {
  @Environment(Router.self) private var router
  @State private var verse: Verse?
  @State private var ready = false
  /// A verse drawn in place of the day's, for as long as the page stands.
  @State private var drawn: VerseKey?
  private let suggestions = Suggestions.shared
  private let catalog = Catalog.shared
  private let settings = ReaderSettings.shared

  private var key: VerseKey? {
    guard ready || suggestions.today != nil else { return nil }
    return drawn ?? suggestions.today?.key ?? Suggestions.random(from: catalog.chapters.value ?? [], day: .now)
  }

  var body: some View {
    let key = self.key
    let text = verse.flatMap { v in key.flatMap { v.key == $0 ? v.plain(settings.primary) : nil } }
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      HStack(alignment: .center) {
        Text(drawn == nil ? suggestions.today?.theme ?? "Verse of the day" : "Another verse")
          .role(WSTokens.Role.caption, weight: .semibold)
          .textCase(.uppercase)
          .tracking(WSTokens.Role.caption.size * 0.08)
          .foregroundStyle(WSTokens.Color.ink3)
          .lineLimit(1)
        Spacer(minLength: WSTokens.Space.sm)
        Button("Another verse", systemImage: "arrow.clockwise") { draw() }
          .labelStyle(.iconOnly)
          .glassAction(size: .small)
          .disabled(key == nil)
      }
      // The verse under its theme; its citation at the card's foot, however tall the row makes it.
      // Persian and Urdu in the system's Naskh, set from the right, as the reader sets them: left
      // to the book's serif they fell to a slanted Nastaliq face with its lines all but touching.
      Text(text.map { Quotation.marks($0, rightToLeft: settings.primary.rightToLeft) } ?? "Placeholder words held for the day's verse while it is read in its sura.")
        .font(Font(settings.primary.rightToLeft ? Book.naskh(size) ?? Book.text(size) : Book.text(size)))
        .foregroundStyle(WSTokens.Color.ink1)
        .fixedSize(horizontal: false, vertical: true)
        .directed(settings.primary)
        .redacted(reason: text == nil ? .placeholder : [])
        .id("verse \(key?.description ?? "")")
        .transition(.opacity)
      Spacer(minLength: 0)
      Text(key.map(citation) ?? "The Opening, 1:1")
        .role(WSTokens.Role.subhead)
        .foregroundStyle(WSTokens.Color.ink2)
        .redacted(reason: text == nil ? .placeholder : [])
        .id("citation \(key?.description ?? "")")
        .transition(.opacity)
    }
    .padding(WSTokens.Space.md)
    // The row's height, the tallest card's, so the glass stands as tall as the card beside it.
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .glassSurface()
    .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .onTapGesture { if let key { router.show(.sura(key.chapter, verse: key.verse)) } }
    .accessibilityElement(children: .combine)
    .accessibilityHint("Opens the verse in its sura")
    .animation(.easeInOut(duration: WSTokens.Motion.page), value: text)
    .task {
      await suggestions.load()
      ready = true
      // The widget shows the same day's verse, in the reader's translation (`VerseWidgetShare`).
      await VerseWidgetShare.update()
    }
    .task(id: key) { if let key { await read(key) } }
  }

  /// The verse's size: the quote's.
  private var size: CGFloat { WSTokens.Role.quote.size }

  private func draw() {
    guard let next = Suggestions.random(from: catalog.chapters.value ?? []) else { return }
    withAnimation(.easeInOut(duration: WSTokens.Motion.page)) { drawn = next }
  }

  /// "The Bee, 16:60".
  private func citation(_ key: VerseKey) -> String {
    "\(catalog.chapter(key.chapter)?.title ?? "Sura \(key.chapter)"), \(key.description)"
  }

  private func read(_ key: VerseKey) async {
    let ref = SearchQuery.Reference(chapter: key.chapter, first: key.verse, last: key.verse)
    verse = (try? await SearchService.passage(ref, in: settings.primary))?.first
  }
}

/// A sura's reader, by the sura and where to start.
struct ReaderRoute: Hashable {
  let chapter: Chapter
  let verse: Int?
  /// Starts the recitation from the first verse as the sura opens, as the site's Listen door does.
  var listen = false
}

#Preview { NavigationStack { QuranHome() }.previewEnvironment() }
