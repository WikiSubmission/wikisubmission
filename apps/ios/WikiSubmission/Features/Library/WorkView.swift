import AVKit
import SafariServices
import SwiftUI
import WSTokens

/// A work of the Library, by its slug, as the site's work page leads (`work/[slug]/page.tsx`):
/// the title and its about, or its credit where it has none, and its topics closing the head,
/// each opening its page; then the work itself as the Library holds it,
/// scripture read in the reader, a recording played in the app's one player (a video's picture in
/// Now Playing) from the moment a citation names, a PDF read in place at the page a citation
/// names and whole from Open PDF; then Ask, Download and where it also lives; what an issue
/// holds (In this issue); where the text was read from a page
/// of prose, the text itself, or for a long work its contents, each page opening alone
/// (`WorkPageView`); then what the Library knows of it and its identifiers.
struct WorkView: View {
  let slug: String
  /// The page of its PDF a citation names, from one.
  var page: Int?
  /// The moment of its recording a citation names, in seconds.
  var at: Int?
  /// The part of its text a citation names, by position (the site's `?part=` and `?at=`): the
  /// page holding it, for a work read by its contents, else the text scrolled to it.
  var part: Int?
  @Environment(Router.self) private var router
  @Environment(Player.self) private var player
  @Environment(Session.self) private var session
  @State private var study: Loadable<Study> = .idle
  /// The other places the work stands, raised from Also at.
  @State private var choosingElsewhere = false
  @Environment(\.openURL) private var openURL
  /// The bookmarks, raised over the page once one is added here.
  @State private var bookmarking = false
  /// The page of the PDF in view, which Open PDF opens at, and the PDF once it is on the phone.
  @State private var pdfPage = 1
  @State private var pdfFile: URL?
  @State private var showsPDF = false
  /// Whether the moment a citation named (`at`) has been played, so a recording already playing
  /// moves there on the first tap and only pauses or resumes after.
  @State private var reachedMoment = false
  /// The text read here as far as it is held: the first run, then a run more each time the
  /// reader nears its end, until `textDone`.
  @State private var parts: [WorkTextPart] = []
  @State private var textDone = false
  /// Whether a run of the text is being read, so two never read the same run.
  @State private var fetching = false
  /// The part a citation names, once its text is held, for the page to scroll to.
  @State private var cited: Int?
  /// A long work's contents, which its page lists in place of its text, and the page of it open.
  @State private var outline: [WorkOutlineEntry] = []
  @State private var reading: WorkOutlineEntry?

  /// How many parts a run of the text holds.
  private static let run = 200

  struct Study {
    let work: Work
    let resources: [WorkResource]
    let topics: [LibraryAPI.WorkTopic]
    let reader: Route?
    let text: [WorkTextPart]
    /// A recording's YouTube thumbnail, the poster its video stands behind until it plays.
    let poster: URL?
    /// What its record says of it beyond the catalog's row: its standing, its editor, the
    /// articles an issue lists; nil where it could not be read.
    let details: WorkDetails?

    var kept: [WorkResource] { resources.filter(\.isKept) }
    var hosted: WorkResource? { kept.first { $0.kind == "video" } ?? kept.first { $0.kind == "audio" } }
    var pdf: WorkResource? { kept.first { $0.kind == "pdf" } }
    /// Whether the work itself is played or drawn on the page, rather than only led to from it.
    var shown: Bool { hosted != nil || pdf != nil }
    /// The files offered to download: every one kept, but the PDF read in place, which Open PDF
    /// shares.
    var downloads: [WorkResource] { hosted == nil ? kept.filter { $0.id != pdf?.id } : kept }
    var links: [WorkResource] { resources.filter { $0.link != nil } }
    /// Only text read from a page of prose is shown: a post's, or an issue's pages where it has no
    /// PDF to open, as the site shows them. A book's pages and a transcript stay for search.
    var prose: [WorkTextPart] {
      switch text.first?.locationKind {
      case "paragraph"?: text
      case "page"? where pdf == nil: text
      default: []
      }
    }
  }

  var body: some View {
    LoadState(state: study, retry: load) { study in
      ScrollViewReader { proxy in
        ScrollView {
          VStack(spacing: 0) {
            VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
              head(study.work)
              // Where nothing is played or drawn here, its ways in stand under the title, as on the site.
              if !study.shown { lead(study) }
              if !study.topics.isEmpty {
                // Its topics close the head, each opening its own page, as the site links them:
                // chips say what they are, so they carry no title.
                FlowLayout(spacing: WSTokens.Space.xs, lineSpacing: WSTokens.Space.xs) {
                  ForEach(study.topics) { topic in
                    Button(topic.title) { router.show(.topic(topic.slug)) }.glassAction(size: .small)
                  }
                }
                .accessibilityElement(children: .contain)
                .accessibilityLabel("Topics")
              }
            }
            // The shelves the site's work page opens on, behind its title and fading into the page.
            .pageHead(drawing: .shelves)
            VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
              if study.shown { lead(study) }
              if let articles = study.details?.articles, !articles.isEmpty {
                issue(articles, pdf: study.pdf != nil)
              }
              if !study.prose.isEmpty, !outline.isEmpty {
                // A long work reads as GitBook does: its contents here, each page opened alone.
                WorkContents(outline: outline) { reading = $0 }
              } else if !study.prose.isEmpty {
                WorkArticle(parts: parts)
                if !textDone {
                  // Reached as the reader nears the end of what is held: the next run comes in.
                  ProgressView()
                    .frame(maxWidth: .infinity)
                    .task(id: parts.count) { await loadMore() }
                }
              }
              // What the Library knows of the work, then the identifiers a citation, a backup or a
              // correction names it by: quiet, beneath the work, as the site keeps them.
              facts("About this work", about(study))
              facts("Identifiers", identifiers(study))
            }
            .pageMargins()
            .padding(.vertical, WSTokens.Space.md)
            .frame(maxWidth: WSTokens.Screen.reading, alignment: .leading)
            .frame(maxWidth: .infinity)
          }
        }
        .countsReading()
        .task(id: cited) {
          guard let cited else { return }
          // Once the text it stands in has been laid out.
          try? await Task.sleep(for: .milliseconds(250))
          withAnimation { proxy.scrollTo(WorkArticle.anchor(cited), anchor: .top) }
        }
      }
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
    // Read as history counts reading: how far by its recording's moment or its PDF's page,
    // listened while its recording plays. A page turned in the PDF is the reader at it.
    .readingVisit(.work, slug, reach: { workReach }, listening: { player.isPlaying && player.current?.work == slug })
    .onChange(of: pdfPage) { VisitTracker.shared.touch() }
    .navigationTitle(study.value?.work.shelfTitle ?? "")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItemGroup(placement: .topBarTrailing) {
        let kept = Bookmarks.has(.work, slug)
        Button(kept ? "Remove bookmark" : "Bookmark", systemImage: kept ? "bookmark.fill" : "bookmark") {
          bookmarking = Bookmarks.toggle(.work, slug, signedIn: session.user != nil)
        }
        ShareLink(item: AppConfig.siteURL.appending(path: "library/work/\(slug)"))
      }
    }
    .sheet(isPresented: $showsPDF) {
      if let pdfFile { PDFSheet(file: pdfFile, title: study.value?.work.title ?? "", page: $pdfPage) }
    }
    .navigationDestination(item: $reading) { entry in
      if let work = study.value?.work { WorkPageView(work: work, outline: outline, entry: entry) }
    }
    .bookmarksSheet(isPresented: $bookmarking)
    // A check as the work comes into view, and a newer copy of the Library or its text: the
    // work read again, the page standing meanwhile.
    .readsPacks(["library", "library-text"]) { await load() }
    .task {
      if let page { pdfPage = page }
      if study.value == nil { await load() }
    }
  }

  /// The title, then one line beneath it (`Lede`), as the site's: an article's byline, who, what
  /// and the day it was published; any other work's about, or where it has none its credit and year,
  /// which About this work gives either way.
  private func head(_ work: Work) -> some View {
    let article = work.format == "article"
    let credit = (article ? [work.credit, work.kind, work.date] : [work.credit, work.year ?? ""])
      .filter { !$0.isEmpty }.joined(separator: article ? " · " : ", ")
    let about = article ? "" : work.description ?? ""
    let line = about.isEmpty ? credit : about
    return VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      Text(work.title).role(WSTokens.Role.title).foregroundStyle(WSTokens.Color.ink1)
        .accessibilityAddTraits(.isHeader)
      if !line.isEmpty { Lede(Text(line)) }
    }
  }

  /// The work itself first, then the actions in a row that scrolls.
  @ViewBuilder
  private func lead(_ study: Study) -> some View {
    let work = study.work
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      if let hosted = study.hosted {
        if hosted.kind == "video" {
          video(hosted, work: work, poster: study.poster)
        } else {
          recording(hosted, work: work)
        }
      } else if let pdf = study.pdf {
        WorkPDF(url: pdf.fileURL(title: work.title), page: $pdfPage, file: $pdfFile)
      }
      ScrollView(.horizontal) {
        HStack(spacing: WSTokens.Space.sm) {
          if let reader = study.reader {
            Button { router.show(reader) } label: { Label("Read in the Quran reader", systemImage: "book") }
              .primaryAction(size: .regular)
          } else if study.hosted == nil, study.pdf != nil {
            // The PDF read in place, whole over the page; Share there hands on the file, so it
            // needs no Download of its own.
            Button { showsPDF = true } label: { Label("Open PDF", systemImage: "doc.richtext") }
              .primaryAction(size: .regular)
              .disabled(pdfFile == nil)
          } else if study.hosted == nil, let first = study.links.first {
            Link(destination: first.link!) { Label(first.linkLabel, systemImage: "arrow.up.right") }
              .primaryAction(size: .regular)
          }
          if work.aiAllowed == true {
            // A conversation about this one work, the answers drawn from it alone, as the site's.
            Button { router.show(.chat(typing: true, work: work.id, workTitle: work.title)) } label: { Label("Ask", systemImage: "sparkles") }
              .glassAction(size: .regular)
          }
          // Each kept file fetched in the background with its progress on its own button, then
          // offered in the share sheet to save or send (`Downloads`), rather than a sheet over
          // the page that waited on it.
          ForEach(study.downloads) { file in
            DownloadButton(
              url: file.fileURL(title: work.title),
              title: study.downloads.count == 1 ? "Download" : download(file, among: study.downloads)
            )
          }
          if !study.links.isEmpty, study.hosted != nil || study.pdf != nil || study.reader != nil {
            // The other places, in the system's sheet from a glass button as its neighbors are: a
            // menu stands bare of its glass on iOS 26. The sheet hangs inside the button's ink, so
            // its choices read in ink rather than the accent, which on the gray glass was faint.
            Button { choosingElsewhere = true } label: { Label("Also at", systemImage: "ellipsis") }
              .confirmationDialog("Also at", isPresented: $choosingElsewhere, titleVisibility: .visible) {
                ForEach(study.links) { link in
                  if let url = link.link {
                    Button(link.linkLabel) { openURL(cited(url, kind: link.kind)) }
                  }
                }
              }
              .glassAction(size: .regular)
          }
        }
      }
      .scrollIndicators(.hidden)
      .scrollClipDisabled()
    }
  }

  /// A backup's address at the moment a citation names, where the host can open there: a
  /// recording's video on YouTube, as the site's `linkTo` does.
  private func cited(_ url: URL, kind: String) -> URL {
    guard kind == "video", let at, let host = url.host()?.lowercased(),
          host.hasSuffix("youtube.com") || host == "youtu.be",
          var components = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return url }
    components.queryItems = (components.queryItems ?? []).filter { $0.name != "t" } + [URLQueryItem(name: "t", value: "\(at)s")]
    return components.url ?? url
  }

  /// A line of what the Library knows of a work: its name, and its value; `wide` sets the value
  /// under the name, selectable, as an address or a hash is; `open` goes where the value names.
  private struct Fact: Identifiable {
    let name: String
    let value: String
    var wide = false
    var open: (() -> Void)? = nil
    var id: String { name }
  }

  /// The site's About this work: its kind, its credits, its editor, publisher and date, its
  /// collection (the way to it), its standing, and each kept file's type and size.
  private func about(_ study: Study) -> [Fact] {
    let work = study.work
    let details = study.details
    var facts = [Fact(name: String(localized: "Kind"), value: work.kind)]
    if let author = work.author, !author.isEmpty {
      facts.append(Fact(name: details?.authorsOnly == false ? String(localized: "Credits") : String(localized: "Author"), value: author))
    }
    if let editor = details?.editor { facts.append(Fact(name: String(localized: "Editor"), value: editor)) }
    if let publisher = work.publisher, !publisher.isEmpty { facts.append(Fact(name: String(localized: "Publisher"), value: publisher)) }
    if !work.date.isEmpty { facts.append(Fact(name: String(localized: "Published"), value: work.date)) }
    if let shelf = work.shelfTitle, !shelf.isEmpty {
      let section = work.sectionSlug
      let series = work.shelfSlug == section ? nil : work.shelfSlug
      var open: (() -> Void)?
      if let section { open = { router.show(.library(section: section, series: series)) } }
      facts.append(Fact(name: String(localized: "Collection"), value: shelf, open: open))
    }
    if let standing = details?.standing { facts.append(Fact(name: String(localized: "Standing"), value: standing)) }
    for file in study.kept {
      let value = [file.mediaName, file.size].filter { !$0.isEmpty }.joined(separator: ", ")
      guard !value.isEmpty else { continue }
      let name = study.kept.count > 1 && !file.label.isEmpty ? file.label : String(localized: "File")
      facts.append(Fact(name: name, value: value))
    }
    return facts
  }

  /// The site's Identifiers: the work's address and id, and each kept file's address and hash,
  /// named for the file where the work keeps more than one.
  private func identifiers(_ study: Study) -> [Fact] {
    let work = study.work
    var facts = [
      Fact(name: String(localized: "Address"), value: AppConfig.siteURL.appending(path: "library/work/\(work.slug)").absoluteString, wide: true),
      Fact(name: String(localized: "ID"), value: work.id, wide: true),
    ]
    for file in study.kept {
      let named = study.kept.count > 1 && !file.label.isEmpty
      facts.append(Fact(
        name: named ? String(localized: "\(file.label), address") : String(localized: "File address"),
        value: file.fileURL(title: work.title).absoluteString, wide: true
      ))
      if let hash = file.fileHash, !hash.isEmpty {
        facts.append(Fact(name: named ? String(localized: "\(file.label), SHA-256") : String(localized: "SHA-256"), value: hash, wide: true))
      }
    }
    return facts
  }

  /// Facts under their heading, as rows on a card divided by hairlines, as the contents are.
  private func facts(_ title: LocalizedStringKey, _ facts: [Fact]) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      Text(title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        .accessibilityAddTraits(.isHeader)
      VStack(alignment: .leading, spacing: 0) {
        ForEach(Array(facts.enumerated()), id: \.offset) { index, fact in
          if index > 0 { Divider().padding(.leading, WSTokens.Space.md) }
          if let open = fact.open {
            Button(action: open) { factRow(fact) }.buttonStyle(.plain)
          } else {
            factRow(fact)
          }
        }
      }
      .cardSurface()
    }
  }

  /// A fact's row: the name, and its value trailing in the third ink, or beneath where it is wide.
  @ViewBuilder
  private func factRow(_ fact: Fact) -> some View {
    Group {
      if fact.wide {
        VStack(alignment: .leading, spacing: 2) {
          Text(fact.name).role(WSTokens.Role.label).fontWeight(.regular).foregroundStyle(WSTokens.Color.ink1)
          Text(fact.value).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
            .textSelection(.enabled)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      } else {
        HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
          Text(fact.name).role(WSTokens.Role.label).fontWeight(.regular).foregroundStyle(WSTokens.Color.ink1)
          Spacer(minLength: WSTokens.Space.sm)
          Text(fact.value).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
            .multilineTextAlignment(.trailing)
          if fact.open != nil {
            Image(systemName: "chevron.right").imageScale(.small).foregroundStyle(WSTokens.Color.ink3)
          }
        }
      }
    }
    .padding(.horizontal, WSTokens.Space.md)
    .padding(.vertical, WSTokens.Space.sm)
    .frame(minHeight: WSTokens.Space.hit)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }

  /// What an issue holds, as its meta lists its articles (the site's In this issue): each with
  /// who wrote it and the page it starts on. Where the issue's PDF is kept, an article opens the
  /// PDF at its page; an issue read from its pages here lists them only.
  private func issue(_ articles: [WorkDetails.Article], pdf: Bool) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      Text("In this issue").role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        .accessibilityAddTraits(.isHeader)
      VStack(alignment: .leading, spacing: 0) {
        ForEach(Array(articles.enumerated()), id: \.offset) { index, article in
          if index > 0 { Divider().padding(.leading, WSTokens.Space.md) }
          if pdf {
            Button {
              pdfPage = article.page
              if pdfFile != nil { showsPDF = true }
            } label: {
              articleRow(article, opens: true)
            }
            .buttonStyle(.plain)
          } else {
            articleRow(article, opens: false)
          }
        }
      }
      .cardSurface()
    }
  }

  /// An article's row: its title with who wrote it beneath, and the page it starts on.
  private func articleRow(_ article: WorkDetails.Article, opens: Bool) -> some View {
    HStack(spacing: WSTokens.Space.sm) {
      VStack(alignment: .leading, spacing: 2) {
        Text(article.title).role(WSTokens.Role.label).fontWeight(.regular)
          .foregroundStyle(WSTokens.Color.ink1)
          .multilineTextAlignment(.leading)
        if !article.author.isEmpty {
          Text(article.author).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
        }
      }
      Spacer(minLength: WSTokens.Space.sm)
      Text("Page \(article.page)").role(WSTokens.Role.subhead).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
      if opens {
        Image(systemName: "chevron.right").imageScale(.small).foregroundStyle(WSTokens.Color.ink3)
      }
    }
    .padding(.horizontal, WSTokens.Space.md)
    .padding(.vertical, WSTokens.Space.sm)
    .frame(minHeight: WSTokens.Space.hit)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }

  /// Where the reader has got to in the work, for history: the moment of its recording while it is
  /// the one playing, else the page of its PDF in view.
  private var workReach: Reach? {
    if player.current?.work == slug, player.duration > 0 {
      return Reach(progress: player.elapsed / player.duration, reached: "t:\(Int(player.elapsed))")
    }
    if study.value?.pdf != nil { return Reach(progress: nil, reached: "page:\(pdfPage)") }
    return nil
  }

  /// A recording as the app's one player takes it: the work's file, from the moment a citation
  /// names, a video with its YouTube thumbnail as its artwork.
  private func item(_ file: WorkResource, work: Work, video: Bool, poster: URL? = nil) -> Player.Item {
    Player.Item(
      id: "work:\(work.id)", title: work.title, subtitle: work.credit, url: file.fileURL(title: work.title),
      album: work.shelfTitle, artwork: poster, video: video, start: at.map(Double.init), work: work.slug
    )
  }

  /// A video hosted here, as its thumbnail at 16:9 with the play glyph: it plays in the app's one
  /// player, its picture in Now Playing, which opens as it starts, so it plays on with the screen
  /// locked, the app left (in picture in picture) or another page open, and the mini player and
  /// the lock screen drive it. While it is the one playing, the glyph opens the player again.
  private func video(_ file: WorkResource, work: Work, poster: URL?) -> some View {
    let live = player.current?.id == "work:\(work.id)"
    // The whole picture does what its button does, as a video's poster does; the button stays the
    // one VoiceOver reaches.
    let act: () -> Void = {
      // A citation's moment is gone to on the first tap even where the video already plays,
      // as a recording's card does; after that the player opens where it is.
      if live, let at, !reachedMoment {
        reachedMoment = true
        player.seek(to: Double(at))
        if !player.isPlaying { player.toggle() }
      } else if !live {
        reachedMoment = true
        player.play([item(file, work: work, video: true, poster: poster)])
      }
      player.showsNowPlaying = true
    }
    return ZStack {
      if let poster {
        // The thumbnail's 4:3 frame filled to 16:9 leaves its letterbox bars outside, and the
        // scrim under the glyph only over a picture.
        WSTokens.Color.card
        RemoteImage(url: poster, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
          if let image = phase.image { image.resizable().scaledToFill().transition(.opacity) }
        }
        WSTokens.Color.scrim
      } else {
        // No poster: the card the site's video stands on, never a grey fill under a scrim.
        Color.clear.cardSurface()
      }
      Button {
        act()
      } label: {
        Image(systemName: live ? "arrow.up.left.and.arrow.down.right" : "play.fill")
          .frame(width: WSTokens.Space.hitSm, height: WSTokens.Space.hitSm)
      }
      .primaryAction(size: .regular)
      .buttonBorderShape(.circle)
      .accessibilityLabel(live ? "Open the player" : "Play")
    }
    .aspectRatio(WSTokens.Aspect.video, contentMode: .fit)
    .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .contentShape(Rectangle())
    .onTapGesture(perform: act)
  }

  /// An audio recording hosted here, as a card that plays in the app's one player: the play glyph
  /// on the accent at the size of the actions beneath, as the mini player draws its own.
  private func recording(_ file: WorkResource, work: Work) -> some View {
    let id = "work:\(work.id)"
    let live = player.current?.id == id
    return HStack(spacing: WSTokens.Space.md) {
      Button {
        if live, let at, !reachedMoment {
          reachedMoment = true
          player.seek(to: Double(at))
          if !player.isPlaying { player.toggle() }
        } else if live {
          player.toggle()
        } else {
          reachedMoment = true
          player.play([item(file, work: work, video: false)])
        }
      } label: {
        Group {
          if live, player.loading {
            ProgressView().tint(WSTokens.Color.accentInk)
          } else {
            Image(systemName: live && player.isPlaying ? "pause.fill" : "play.fill")
              .contentTransition(.symbolEffect(.replace))
          }
        }
        .frame(width: WSTokens.Space.hitSm, height: WSTokens.Space.hitSm)
      }
      .primaryAction(size: .regular)
      .buttonBorderShape(.circle)
      .accessibilityLabel(live && player.isPlaying ? "Pause" : "Play")
      VStack(alignment: .leading, spacing: 2) {
        Text("Recording").role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        Text(live ? (player.loading ? "Loading" : player.isPlaying ? "Playing" : "Paused") : work.credit)
          .role(WSTokens.Role.subhead).foregroundStyle(live ? WSTokens.Color.accent : WSTokens.Color.ink3)
      }
      Spacer(minLength: 0)
    }
    .padding(WSTokens.Space.md)
    .cardSurface()
  }

  /// The next run of the text, after the last part held; the last run is a short one.
  private func loadMore() async {
    guard !textDone, !fetching, let work = study.value?.work, let last = parts.last else { return }
    fetching = true
    defer { fetching = false }
    guard let next = try? await LibraryAPI.text(work: work.id, after: last.position, limit: Self.run) else { return }
    parts += next
    if next.count < Self.run { textDone = true }
  }

  /// The part a citation names (`part`), as the site opens it: for a work read by its contents,
  /// the page holding it; else the text read on until it holds the part, then scrolled to it.
  private func cite() async {
    guard let part, let study = study.value, !study.prose.isEmpty else { return }
    if !outline.isEmpty {
      reading = outline.last { $0.position <= part } ?? outline.first
      return
    }
    while !textDone, (parts.last?.position ?? Int.max) < part {
      let held = parts.count
      if fetching {
        try? await Task.sleep(for: .milliseconds(100))
      } else {
        await loadMore()
      }
      // A run that could not be read ends the wait.
      if !fetching, parts.count == held, !textDone { break }
    }
    cited = parts.first { $0.position >= part }?.position
  }

  /// What Download says when a work keeps more than one file (`libraryDownload`).
  private func download(_ file: WorkResource, among kept: [WorkResource]) -> LocalizedStringKey {
    let twin = kept.contains { $0.id != file.id && $0.kind == file.kind }
    if twin, !file.label.isEmpty { return "Download \(file.label)" }
    switch file.kind {
    case "pdf": return "Download the PDF"
    case "video": return "Download the video"
    case "audio": return "Download the recording"
    case "transcript": return "Download the transcript"
    case "text": return "Download the text"
    default: return "Download"
    }
  }

  private func load() async {
    if study.value == nil { study = .loading }
    do {
      guard let work = try await LibraryAPI.work(slug: slug) else {
        study = .failed(String(localized: "There is no such work."))
        return
      }
      async let resources = LibraryAPI.resources(work: work.id)
      async let topics = LibraryAPI.topics(work: work.id)
      async let reader = LibraryAPI.reader(work: work.id)
      async let text = LibraryAPI.text(work: work.id, limit: Self.run)
      async let contents = LibraryAPI.outline(work: work.id)
      async let extras = work.format == "recording" ? LibraryAPI.extras(works: [work.id]) : WorkExtras()
      async let details = LibraryAPI.details(work: work.id)
      let first = (try? await text) ?? []
      parts = first
      textDone = first.count < Self.run
      outline = (try? await contents) ?? []
      study = .loaded(Study(
        work: work, resources: try await resources, topics: (try? await topics) ?? [],
        reader: try? await reader, text: first,
        poster: (try? await extras)?.covers[work.id],
        details: try? await details
      ))
      await cite()
    } catch {
      if study.value == nil { study = .failed(error.loadMessage) }
    }
  }
}

extension URL: @retroactive Identifiable {
  public var id: String { absoluteString }
}
