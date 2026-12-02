import Supabase
import SwiftUI
import WSTokens

/// The introduction or an appendix (`quran_documents`), as the Library keeps its texts.
struct BookDocument: Decodable, Identifiable, Hashable {
  let key: String
  let appendixNumber: Int?
  let title: String
  let preview: String?
  var id: String { key }

  /// "Appendix 19" or "Introduction".
  var name: String { appendixNumber.map { "Appendix \($0)" } ?? "Introduction" }

  /// Where it opens.
  var route: Route { appendixNumber.map { .appendix($0) } ?? .introduction() }

  enum CodingKeys: String, CodingKey {
    case key, title, preview
    case appendixNumber = "appendix_number"
  }
}

/// A stretch of a document's text as stored (`packages/quran/src/documents.ts`, `Run`): words
/// with their emphasis, Arabic in its own face, a raised figure; a break; or the tab that sets
/// what follows to the trailing side.
struct DocRun {
  var text = ""
  var bold = false, italic = false, underline = false, sup = false, arabic = false
  var br = false
  var tab = false

  init(_ json: AnyJSON) {
    guard case .object(let o) = json else { return }
    text = o["t"]?.stringValue ?? ""
    bold = o["b"]?.boolValue ?? false
    italic = o["i"]?.boolValue ?? false
    underline = o["u"]?.boolValue ?? false
    sup = o["sup"]?.boolValue ?? false
    arabic = o["ar"]?.boolValue ?? false
    br = o["br"]?.boolValue ?? false
    tab = o["tab"]?.boolValue ?? false
  }

  static func runs(_ json: AnyJSON?) -> [DocRun] {
    guard case .array(let items) = json else { return [] }
    return items.map(DocRun.init)
  }

  /// The runs set as one string, in the role given, the Arabic in the Quran face.
  static func attributed(_ runs: [DocRun], role: WSTokens.TextRole = WSTokens.Role.reading) -> AttributedString {
    var result = AttributedString()
    for run in runs {
      if run.br {
        result += AttributedString("\n")
        continue
      }
      if run.tab { continue }
      var piece = AttributedString(run.text)
      var intents: InlinePresentationIntent = []
      if run.bold { intents.insert(.stronglyEmphasized) }
      if run.italic { intents.insert(.emphasized) }
      if !intents.isEmpty { piece.inlinePresentationIntent = intents }
      if run.underline { piece.underlineStyle = .single }
      if run.arabic { piece.font = Font.custom(WSTokens.quranFace, size: role.size) }
      if run.sup {
        piece.baselineOffset = role.size * 0.35
        piece.font = Font.system(size: WSTokens.Role.caption.size, design: role.design)
      }
      result += piece
    }
    return result
  }

  /// The run as a table's cell or caption takes it, as the site's `plainCell`: its words and its
  /// Arabic, no emphasis, so a caption printed in italics reads as the site's.
  var plain: DocRun {
    var run = self
    run.bold = false
    run.italic = false
    run.underline = false
    return run
  }

  /// A word space, between an item's text and a value that runs on after it.
  static var space: DocRun {
    var run = DocRun(.null)
    run.text = " "
    return run
  }

  /// The main text and what the tab sets aside.
  static func split(_ runs: [DocRun]) -> (main: [DocRun], aside: [DocRun]) {
    guard let at = runs.firstIndex(where: \.tab) else { return (runs, []) }
    return (Array(runs[..<at]), Array(runs[(at + 1)...]))
  }
}

/// One block of a document (`Block` in `documents.ts`), read from `quran_document_blocks`.
struct DocBlock: Identifiable {
  let position: Int
  let kind: String
  let content: [String: AnyJSON]
  var id: Int { position }

  var runs: [DocRun] { DocRun.runs(content["runs"]) }
  var level: Int { content["level"]?.intValue ?? 1 }
  /// How it sits in the flow, as the site's `shapeOf` names it, for the room above it.
  var shape: String {
    switch kind {
    case "paragraph":
      content["caption"]?.boolValue == true ? "caption" : content["signature"]?.boolValue == true ? "signature" : "paragraph"
    case "heading": level == 1 ? "heading" : "subheading"
    default: kind
    }
  }
  var children: [DocBlock] {
    guard case .array(let items) = content["blocks"] else { return [] }
    return items.enumerated().compactMap { i, item in
      guard case .object(let o) = item, let kind = o["kind"]?.stringValue else { return nil }
      return DocBlock(position: position * 1000 + i, kind: kind, content: o)
    }
  }
}

/// The documents' reads, as the site's `getDocument` makes them, a thousand blocks a page: from
/// the phone's copy of the `quran` pack where it is held, else the network.
enum DocumentAPI {
  static func documents() async throws -> [BookDocument] {
    if let held = await ContentDatabase.local("quran", {
      try await $0.decode(BookDocument.self, table: "quran_documents",
        "select key, appendix_number, title, preview from quran_documents order by position")
    }) { return held }
    return try await Backend.client.from("quran_documents")
      .select("key, appendix_number, title, preview")
      .order("position")
      .execute().value
  }

  static func blocks(_ key: String) async throws -> [DocBlock] {
    if let held = await ContentDatabase.local("quran", {
      try await $0.decode([String: AnyJSON].self, table: "quran_document_blocks",
        "select position, kind, content from quran_document_blocks where document = ? order by position", [.text(key)])
    }), !held.isEmpty {
      return held.compactMap(block)
    }
    var result: [DocBlock] = []
    var from = 0
    while true {
      let rows: [[String: AnyJSON]] = try await Backend.client.from("quran_document_blocks")
        .select("position, kind, content")
        .eq("document", value: key)
        .order("position")
        .range(from: from, to: from + 999)
        .execute().value
      result += rows.compactMap(block)
      if rows.count < 1000 { break }
      from += 1000
    }
    return result
  }

  /// The printed original's PDF (`source_pdf`), which Open the PDF hands to the system, as the
  /// site's menu opens it in a tab of its own.
  static func pdf(_ key: String) async throws -> URL? {
    let rows: [PDFRow]
    if let held = await ContentDatabase.local("quran", {
      try await $0.decode(PDFRow.self, table: "quran_documents", "select source_pdf from quran_documents where key = ?", [.text(key)])
    }), !held.isEmpty {
      rows = held
    } else {
      rows = try await Backend.client.from("quran_documents")
        .select("source_pdf")
        .eq("key", value: key)
        .limit(1)
        .execute().value
    }
    return rows.first.flatMap { URL(string: $0.sourcePdf) }
  }

  private struct PDFRow: Decodable, Sendable {
    let sourcePdf: String
    enum CodingKeys: String, CodingKey { case sourcePdf = "source_pdf" }
  }

  private static func block(_ row: [String: AnyJSON]) -> DocBlock? {
    guard let position = row["position"]?.intValue, let kind = row["kind"]?.stringValue,
      case .object(let content) = row["content"] ?? .null else { return nil }
    return DocBlock(position: position, kind: kind, content: content)
  }
}

/// The introduction and every appendix as rows: its number, its title, and the first words.
struct AppendicesView: View {
  @Environment(Router.self) private var router
  private let catalog = Catalog.shared

  var body: some View {
    LoadState(state: catalog.documents, retry: catalog.loadDocuments) { documents in
      List(documents) { document in
        Button {
          router.show(document.route)
        } label: {
          HStack(spacing: WSTokens.Space.md) {
            Text(document.appendixNumber.map(String.init) ?? "")
              .role(WSTokens.Role.subhead).monospacedDigit()
              .foregroundStyle(WSTokens.Color.ink3)
              .frame(minWidth: WSTokens.Space.lg, alignment: .leading)
            VStack(alignment: .leading, spacing: 2) {
              Text(document.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
              if let preview = document.preview, !preview.isEmpty {
                Text(preview).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3).lineLimit(4)
              }
            }
          }
        }
      }
      .listStyle(.plain)
    }
    .pageBackground()
    .navigationTitle("Appendices")
    .navigationBarTitleDisplayMode(.inline)
    .task { await catalog.loadDocuments() }
  }
}

/// What follows a document, at its foot, as a sura's does (`SuraSteps`): a row to the document
/// before and the one after, in the book's order, the introduction leading into Appendix 1. Two
/// capsules of one width and one height, "Previous" or "Next" small above the document's name
/// ("Appendix 28"), with the chevron on the side it leads. The title is left to the accessibility
/// label, since appendix titles run long and a button's words are never cut.
private struct DocumentSteps: View {
  let key: String
  let documents: [BookDocument]
  let open: (String) -> Void

  var body: some View {
    if let index = documents.firstIndex(where: { $0.key == key }) {
      let previous = index > 0 ? documents[index - 1] : nil
      let next = index + 1 < documents.count ? documents[index + 1] : nil
      if previous != nil || next != nil {
        HStack(spacing: WSTokens.Space.sm) {
          if let previous { step(previous, back: true) } else { Spacer(minLength: 0).frame(maxWidth: .infinity) }
          if let next { step(next, back: false) } else { Spacer(minLength: 0).frame(maxWidth: .infinity) }
        }
        .padding(.top, WSTokens.Space.xl)
      }
    }
  }

  private func step(_ document: BookDocument, back: Bool) -> some View {
    Button { open(document.key) } label: {
      HStack(spacing: WSTokens.Space.xs) {
        if back { Image(systemName: "chevron.left") }
        VStack(alignment: back ? .leading : .trailing, spacing: 0) {
          Text(back ? "Previous" : "Next")
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink3)
          Text(document.name)
            .lineLimit(1)
        }
        if !back { Image(systemName: "chevron.right") }
      }
      .frame(maxWidth: .infinity, alignment: back ? .leading : .trailing)
      .padding(.vertical, WSTokens.Space.xs / 2)
    }
    .glassAction(size: .regular)
    .frame(maxWidth: .infinity)
    .accessibilityLabel("\(back ? "Previous" : "Next"), \(document.name), \(document.title)")
  }
}

/// A document read as the site sets it (`document-body.tsx`), in the voice: headings centered
/// and in small caps, prose, a display line set apart, lists with their markers, scripture
/// quoted inset, notes boxed on the band, tables ruled in hairlines, figures at their width, a
/// divider. It opens on its cover as a sura does (`CoverHead`), or on its words alone until its
/// painting is made: its title the door to every document, then "Appendix 19 · 12 min read".
/// `block` is where a link lands.
struct DocumentView: View {
  let key: String
  var block: Int?
  @Environment(Session.self) private var session
  @Environment(Router.self) private var router
  /// The screen the cover at the head is drawn against.
  @State private var space = HeroSpace()
  /// Whether the cover's name still stands on the screen, which the bar's title gives way to.
  @State private var heroUp = true
  @State private var blocks: Loadable<[DocBlock]> = .idle
  /// The bookmarks, raised over the page once one is added here.
  @State private var bookmarking = false
  /// How far through the document the reader stands, for the bar a sura's reader has, which
  /// names the section under the finger and jumps to it (`progressBar`).
  @State private var progress = ScrollProgress()
  /// The overview written ahead of it, where there is one, and its printed PDF, for the menu.
  @State private var overview: Overview?
  @State private var pdf: URL?
  @Environment(\.colorScheme) private var scheme
  @Environment(\.openURL) private var openURL
  private let catalog = Catalog.shared

  private var document: BookDocument? { catalog.documents.value?.first { $0.key == key } }

  /// The appendix's number, from the key; nil for the introduction.
  private var appendixNumber: Int? { key.hasPrefix("appendix-") ? Int(key.dropFirst("appendix-".count)) : nil }

  /// The document's page on the site: `quran/appendices/19`, or `quran/introduction`.
  private var sharePath: String {
    key.hasPrefix("appendix-") ? "quran/appendices/\(key.dropFirst("appendix-".count))" : "quran/introduction"
  }

  var body: some View {
    LoadState(state: blocks, retry: load) { blocks in
      ScrollViewReader { proxy in
        ScrollView {
          LazyVStack(alignment: .leading, spacing: 0) {
            if let document {
              CoverHead(
                visual: key, tone: appendixNumber.map(ChapterTile.tone) ?? WSTokens.Color.tilePlum, space: space, up: $heroUp,
                name: document.title, facts: facts(document, blocks),
                choices: choices, current: key, choose: open,
                // No backdrop until the document's painting is made: it opens on its words.
                tile: false
              )
              .padding(.bottom, WSTokens.Space.lg + WSTokens.Space.md)
            }
            ForEach(Array(blocks.enumerated()), id: \.element.id) { index, block in
              DocBlockView(block: block, opens: Self.opens(blocks, at: index), first: Self.firstProse(blocks) == index, runsOn: Self.runsOn(blocks, at: index))
                .padding(.top, Self.room(blocks, at: index))
                .id(block.position)
            }
            DocumentSteps(key: key, documents: catalog.documents.value ?? [], open: open)
          }
          .pageMargins()
          .padding(.bottom, WSTokens.Space.xl)
          .frame(maxWidth: WSTokens.Screen.reading)
          .frame(maxWidth: .infinity)
        }
        .tracksProgress(progress)
        .countsReading()
        // As in a sura: only once the cover's name has gone under the bar.
        .progressBar(progress, name: "Place in the document", hidden: heroUp) { fraction in
          Self.section(at: fraction, in: blocks)
        } jump: { fraction in
          guard let block = Self.block(at: fraction, in: blocks) else { return }
          var now = Transaction()
          now.disablesAnimations = true
          withTransaction(now) { proxy.scrollTo(block.position, anchor: .top) }
        }
        .onAppear {
          if let block { proxy.scrollTo(block, anchor: .top) }
        }
      }
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
    .measuresHeroSpace($space)
    .coverEdge(hidden: heroUp)
    // Read as history counts reading, how far by the scroll.
    .readingVisit(
      appendixNumber == nil ? .introduction : .appendix, appendixNumber.map(String.init) ?? "introduction",
      reach: { Reach(progress: progress.fraction, reached: nil) }
    )
    // The bar names the document once its cover's name has gone under it.
    .navigationTitle(heroUp ? "" : document?.name ?? "")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItemGroup(placement: .topBarTrailing) {
        if let number = appendixNumber {
          let kept = Bookmarks.has(.appendix, "\(number)")
          Button(kept ? "Remove bookmark" : "Bookmark", systemImage: kept ? "bookmark.fill" : "bookmark") {
            bookmarking = Bookmarks.toggle(.appendix, "\(number)", signedIn: session.user != nil)
          }
        }
        // The address comes from the key, so it is right before the catalog has loaded.
        ShareLink(item: AppConfig.siteURL.appending(path: sharePath), subject: Text(document.map { "\($0.name), \($0.title)" } ?? ""))
        // What the site's document menu holds beside them: Overview, which raises the chat on the
        // question it answers with the overview as the answer, and the printed original.
        if overview != nil || pdf != nil {
          Menu {
            if let overview {
              Button("Overview", systemImage: "sparkles") {
                router.show(.chat(scope: "everything", typing: true, opening: overview.opening(question)))
              }
            }
            if let pdf {
              Button("Open the PDF", systemImage: "arrow.up.right.square") { openURL(pdf) }
            }
          } label: {
            Label("More", systemImage: "ellipsis.circle")
          }
        }
      }
    }
    .bookmarksSheet(isPresented: $bookmarking)
    .task {
      await catalog.loadDocuments()
      await load()
    }
    .task(id: key) {
      overview = try? await QuranAPI.overview("document", key)
      pdf = try? await DocumentAPI.pdf(key)
    }
  }

  /// The question the overview answers, as the site asks it.
  private var question: String {
    guard let number = appendixNumber else {
      return "What does Dr. Khalifa's introduction to his translation set out?"
    }
    guard let title = document?.title else { return "What does Appendix \(number) show?" }
    return "What does Appendix \(number), \(title), show?"
  }

  /// "Appendix 19 · 12 min read", or the introduction's time alone, at a reader's pace.
  private func facts(_ document: BookDocument, _ blocks: [DocBlock]) -> String {
    let minutes = max(1, Int((Double(Self.words(blocks)) / 230).rounded()))
    return ([document.appendixNumber.map { "Appendix \($0)" }, "\(minutes) min read"].compactMap { $0 }).joined(separator: " · ")
  }

  private static func words(_ blocks: [DocBlock]) -> Int {
    blocks.reduce(0) { sum, block in
      sum + block.runs.reduce(0) { $0 + $1.text.split(whereSeparator: \.isWhitespace).count } + words(block.children)
    }
  }

  /// The block a fraction of the way down the document, for the progress bar: each weighed by its
  /// words, with a block's own room added, as its height on the page roughly is. 0 the first, 1
  /// the last.
  static func block(at fraction: Double, in blocks: [DocBlock]) -> DocBlock? {
    guard !blocks.isEmpty else { return nil }
    let weights = blocks.map { Double(words([$0])) + Self.blockWeight }
    let target = min(1, max(0, fraction)) * weights.reduce(0, +)
    var reached = 0.0
    for (index, weight) in weights.enumerated() {
      reached += weight
      if reached >= target { return blocks[index] }
    }
    return blocks.last
  }

  /// A block's room apart from its words, in words' worth: its padding and gap.
  private static let blockWeight = 12.0

  /// The heading over the place a fraction of the way down, as the bar names it; nil before the
  /// first heading.
  static func section(at fraction: Double, in blocks: [DocBlock]) -> String? {
    guard let block = block(at: fraction, in: blocks), let index = blocks.firstIndex(where: { $0.id == block.id }) else { return nil }
    guard let heading = blocks[...index].last(where: { $0.kind == "heading" }) else { return nil }
    let name = heading.runs.map(\.text).joined().trimmingCharacters(in: .whitespacesAndNewlines)
    // The capsule stands on one line under the finger, so a long heading is cut short.
    return name.count > Self.labelLength ? String(name.prefix(Self.labelLength)) + "\u{2026}" : name
  }

  private static let labelLength = 36

  /// Every document, to choose one from where this one's name stands.
  private var choices: [Choice] {
    (catalog.documents.value ?? []).map { Choice(id: $0.key, number: $0.appendixNumber.map(String.init) ?? "", name: $0.title) }
  }

  private func open(_ key: String) {
    if key.hasPrefix("appendix-"), let n = Int(key.dropFirst("appendix-".count)) {
      router.replaceTop(with: .appendix(n))
    } else {
      router.replaceTop(with: .introduction())
    }
  }

  /// The site's rules for a paragraph (`document-body.tsx`): the first paragraph of the document
  /// takes the drop initial; the first after a heading opens in small caps; one after another
  /// runs on, indented.
  private static func firstProse(_ blocks: [DocBlock]) -> Int? { blocks.firstIndex { $0.kind == "paragraph" && $0.shape == "paragraph" } }
  /// A section's first paragraph opens on small caps: the document's first, and the first after
  /// a section's head, with only subheads between, as the site opens them (`DocumentBody`).
  private static func opens(_ blocks: [DocBlock], at index: Int) -> Bool {
    guard blocks[index].shape == "paragraph" else { return false }
    if index == firstProse(blocks) { return true }
    var before = index - 1
    while before >= 0, blocks[before].shape == "subheading" { before -= 1 }
    return before >= 0 && blocks[before].shape == "heading"
  }
  private static func runsOn(_ blocks: [DocBlock], at index: Int) -> Bool {
    index > 0 && blocks[index].shape == "paragraph" && blocks[index - 1].shape == "paragraph"
  }

  /// The room above a block, as the site's document rules give it: paragraphs run on with none; a
  /// section's head stands a section's gap above and close to what it heads, a subhead closer
  /// still; a caption sits with the table it names; the rest a step apart.
  private static func room(_ blocks: [DocBlock], at index: Int) -> CGFloat {
    guard index > 0 else { return 0 }
    let (shape, before) = (blocks[index].shape, blocks[index - 1].shape)
    if shape == "paragraph", before == "paragraph" { return 0 }
    if before == "heading" { return WSTokens.Space.sm }
    if before == "subheading" { return WSTokens.Space.xs }
    if before == "caption", shape == "table" { return WSTokens.Space.sm }
    if shape == "heading" { return WSTokens.Space.lg }
    return WSTokens.Space.md
  }

  private func load() async {
    if blocks.value != nil { return }
    blocks = .loading
    do { blocks = .loaded(try await DocumentAPI.blocks(key)) } catch {
      blocks = .failed(String(localized: "The text could not be loaded just now."))
    }
  }
}

/// One block, by its kind, set as the site's document sets it (`apps/web/app/quran/_document`,
/// the `document-*` rules): the book's print setting, carried to the phone.
private struct DocBlockView: View {
  let block: DocBlock
  /// A section's first paragraph: its first line in small caps.
  var opens = false
  /// The document's first paragraph: its opening letter dropped.
  var first = false
  /// A paragraph after another: indented, run on from it.
  var runsOn = false
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    switch block.kind {
    case "heading":
      if block.level == 1 {
        Text(DocRun.attributed(block.runs, role: WSTokens.Role.heading))
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
          .multilineTextAlignment(.center)
          .frame(maxWidth: .infinity)
          .accessibilityAddTraits(.isHeader)
      } else {
        Text(DocRun.attributed(block.runs, role: WSTokens.Role.subhead))
          .font(Font(Book.small(caps: true)))
          .tracking(WSTokens.Role.subhead.size * 0.08)
          .foregroundStyle(WSTokens.Color.ink2)
          .multilineTextAlignment(.center)
          .frame(maxWidth: .infinity)
          .accessibilityAddTraits(.isHeader)
      }
    case "paragraph":
      switch block.shape {
      case "caption": Self.caption(block.runs)
      case "signature":
        // The lines that close a piece (the author, the place, the date), to the trailing side.
        Text(DocRun.attributed(block.runs, role: WSTokens.Role.label))
          .role(WSTokens.Role.label)
          .foregroundStyle(WSTokens.Color.ink1)
          .multilineTextAlignment(.trailing)
          .frame(maxWidth: .infinity, alignment: .trailing)
          .textSelection(.enabled)
      default: paragraph(block.runs)
      }
    case "display":
      // A short formula in the voice; a long constructed number in lining figures, evenly spaced.
      Text(DocRun.attributed(block.runs))
        .role(WSTokens.Role.reading)
        .monospacedDigit()
        .tracking(block.content["numeric"]?.boolValue == true ? WSTokens.Role.reading.size * 0.04 : 0)
        .foregroundStyle(WSTokens.Color.ink1)
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
        .textSelection(.enabled)
    case "list":
      list
    case "quote":
      // An extract, as the site's `.document-quote`: set in evenly from both sides, never from
      // the leading side alone, which read as an indent.
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        ForEach(block.children) { DocBlockView(block: $0) }
      }
      .padding(.horizontal, WSTokens.Space.md)
    case "note":
      // Boxed matter, as the site's `.document-note`: between two hairline rules on the page.
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        ForEach(block.children) { DocBlockView(block: $0) }
      }
      .padding(.vertical, WSTokens.Space.md)
      .frame(maxWidth: .infinity, alignment: .leading)
      .overlay(alignment: .top) { Self.rule(WSTokens.Color.hairline2) }
      .overlay(alignment: .bottom) { Self.rule(WSTokens.Color.hairline2) }
    case "table":
      table
    case "figure":
      figure
    case "divider":
      Self.rule(WSTokens.Color.hairline2)
        .containerRelativeFrame(.horizontal) { length, _ in length / 4 }
        .frame(maxWidth: .infinity)
        .padding(.vertical, WSTokens.Space.sm)
    default:
      EmptyView()
    }
  }

  private static func rule(_ color: Color) -> some View {
    Rectangle().fill(color).frame(height: WSTokens.hairline)
  }

  /// A table's name above it, a picture's line, or a closing note: centered and small, in the
  /// second ink, as the site's `DocumentCaption`.
  static func caption(_ runs: [DocRun]) -> some View {
    Text(DocRun.attributed(runs.map(\.plain), role: WSTokens.Role.subhead))
      .role(WSTokens.Role.subhead)
      .foregroundStyle(WSTokens.Color.ink2)
      .multilineTextAlignment(.center)
      .frame(maxWidth: .infinity)
      .textSelection(.enabled)
  }

  /// A role's face in small capitals, for the names of a table's columns as print sets them.
  private static func smallCaps(_ role: WSTokens.TextRole) -> Font {
    Font.system(size: role.size, weight: role.weight, design: role.design).smallCaps()
  }

  /// Prose set as the book's (`BookText`): justified and hyphenated, run on after another
  /// paragraph, a section's first line in small caps, the document's opening letter dropped;
  /// what its tab set aside (a citation) at the trailing side beneath it.
  private func paragraph(_ runs: [DocRun]) -> some View {
    let (main, aside) = DocRun.split(runs)
    let initial = first ? main.first { !$0.br && !$0.tab }?.text.first : nil
    let drops = initial?.isLetter == true && Book.wordCount(main) >= 45
    return VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      BookText(text: Book.prose(main, flush: !runsOn, dropping: drops), initial: drops ? initial : nil, opens: opens)
      if !aside.isEmpty {
        Text(DocRun.attributed(aside, role: WSTokens.Role.subhead))
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink2)
          .multilineTextAlignment(.trailing)
          .frame(maxWidth: .infinity, alignment: .trailing)
      }
    }
  }

  /// A value short enough to stand at the end of a leader; a longer one runs on as text.
  private static let leaderValue = 24

  /// Numbered items, the number hanging before each in the second ink. A list most of whose items
  /// carry a value (the book's dot leaders) is a list of entries, in the label, each value at the
  /// end of a dotted leader on its item's last line; prose items, and a value too long for a
  /// leader, run on in the reading measure, as the site's `List`.
  private var list: some View {
    let items: [[String: AnyJSON]] = {
      guard case .array(let a) = block.content["items"] ?? .null else { return [] }
      return a.compactMap { if case .object(let o) = $0 { o } else { nil } }
    }()
    let valued = items.filter { !DocRun.runs($0["value"]).isEmpty }.count * 2 >= items.count
    let role = valued ? WSTokens.Role.label : WSTokens.Role.reading
    return VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      ForEach(Array(items.enumerated()), id: \.offset) { _, item in
        let runs = DocRun.runs(item["runs"])
        let value = DocRun.runs(item["value"])
        let leads = valued && !value.isEmpty
          && value.map(\.text).joined().trimmingCharacters(in: .whitespaces).count <= Self.leaderValue
        HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
          Text(item["marker"]?.stringValue ?? "")
            .role(role).monospacedDigit()
            .foregroundStyle(WSTokens.Color.ink2)
            .frame(minWidth: WSTokens.Space.lg, alignment: .trailing)
          HStack(alignment: .lastTextBaseline, spacing: WSTokens.Space.sm) {
            Text(DocRun.attributed(leads || value.isEmpty ? runs : runs + [DocRun.space] + value, role: role))
              .role(role)
              .foregroundStyle(WSTokens.Color.ink1)
              .layoutPriority(1)
            if leads {
              Leader().frame(minWidth: WSTokens.Space.md)
              Text(DocRun.attributed(value, role: role))
                .role(role).monospacedDigit()
                .foregroundStyle(WSTokens.Color.ink1)
                .fixedSize()
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        .textSelection(.enabled)
      }
    }
  }

  /// A cell of figures: digits, signs and the book's marks, as the site's `FIGURES`.
  private static func isFigure(_ text: String) -> Bool {
    let trimmed = text.trimmingCharacters(in: .whitespaces)
    return !trimmed.isEmpty && trimmed.allSatisfy { $0.isNumber || ".,:;()[]+=x×-/%#*⋮ ".contains($0) }
  }

  /// A note under a table that is a total or a formula, set under the column it sums rather than
  /// as a caption: figures, with fewer than a dozen letters (`isFormula`).
  private static func isFormula(_ runs: [DocRun]) -> Bool {
    let text = runs.map(\.text).joined().trimmingCharacters(in: .whitespaces)
    let letters = text.filter(\.isLetter)
    return isFigure(String(text.filter { !$0.isLetter })) && text.contains(where: \.isNumber) && letters.count < 12
  }

  /// A cell this short or shorter is a figure or a code, which never wraps.
  private static let shortCell = 14
  /// A two-column table of figures at least this long stands in runs (`RUN_FROM`).
  private static let runFrom = 24
  /// How many rows each run holds (`RUN_ROWS`): the order of revelation's 114 pairs make six of 19.
  private static let runRows = 19

  /// A table as print rules one, as the site's `DocumentTable`: its name centered above; a rule
  /// above and below it and a heavier one under the column names (several rows of names read as
  /// one head, with no rule between); hairlines between rows; the names in small caps, the cells
  /// in the label, a column of figures to the trailing side; across the whole measure, and
  /// sideways in a scroll where it is wider. Its notes beneath: a total under the figures, else
  /// a caption. A long two-column table of figures stands in runs.
  private var table: some View {
    let rows: [[[DocRun]]] = {
      guard case .array(let r) = block.content["rows"] ?? .null else { return [] }
      return r.map { row -> [[DocRun]] in
        guard case .array(let cells) = row else { return [] }
        return cells.map { DocRun.runs($0).map(\.plain) }
      }
    }()
    let header = min(block.content["header"]?.intValue ?? 0, rows.count)
    let width = rows.map(\.count).max() ?? 0
    let head = Array(rows.prefix(header))
    let body = Array(rows.dropFirst(header))
    let figures = (0..<width).map { column in
      let cells = body.compactMap { $0[safe: column] }.map { $0.map(\.text).joined() }.filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
      return !cells.isEmpty && Double(cells.filter(Self.isFigure).count) / Double(cells.count) >= 0.7
    }
    let caption = DocRun.runs(block.content["caption"])
    let notes: [[DocRun]] = {
      guard case .array(let n) = block.content["notes"] ?? .null else { return [] }
      return n.map { DocRun.runs($0) }
    }()
    let inRuns = width == 2 && figures.allSatisfy { $0 } && body.count >= Self.runFrom && notes.isEmpty
    let short = rows.allSatisfy { $0.allSatisfy { $0.map(\.text).joined().count <= Self.shortCell } }
    return VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      if !caption.isEmpty { Self.caption(caption) }
      if inRuns {
        // Plain tables side by side, a run of rows each with the column names over it, as the
        // site's `document-runs`, rather than one column a page long.
        let runs = stride(from: 0, to: body.count, by: Self.runRows).map { Array(body[$0..<min(body.count, $0 + Self.runRows)]) }
        LazyVGrid(
          columns: [GridItem(.adaptive(minimum: WSTokens.Space.xl * 3), spacing: WSTokens.Space.lg, alignment: .top)],
          alignment: .leading,
          spacing: WSTokens.Space.md
        ) {
          ForEach(Array(runs.enumerated()), id: \.offset) { _, run in
            grid(head: head, body: run, width: width, figures: figures, fills: true)
          }
        }
      } else {
        if short {
          // Short cells across the whole measure where they fit it, else at their own width,
          // scrolled sideways, as the site's table scrolls.
          ViewThatFits(in: .horizontal) {
            grid(head: head, body: body, width: width, figures: figures, fills: true)
            ScrollView(.horizontal) {
              grid(head: head, body: body, width: width, figures: figures, fills: false)
            }
            .scrollIndicators(.hidden)
          }
        } else {
          // Words wrap within the measure; measured unwrapped, a table of them would always
          // be taken as too wide and scrolled a line a row.
          grid(head: head, body: body, width: width, figures: figures, fills: true)
        }
        ForEach(Array(notes.enumerated()), id: \.offset) { _, note in
          if Self.isFormula(note) {
            Text(DocRun.attributed(note, role: WSTokens.Role.label))
              .role(WSTokens.Role.label).monospacedDigit()
              .foregroundStyle(WSTokens.Color.ink1)
              .frame(maxWidth: .infinity, alignment: .trailing)
              .textSelection(.enabled)
          } else {
            Self.caption(note)
          }
        }
      }
    }
  }

  /// The table's rows: the names in small caps and the second ink, bottom-aligned; the cells in
  /// the label; the rules as print sets them. `fills` spreads the columns across the measure.
  private func grid(head: [[[DocRun]]], body: [[[DocRun]]], width: Int, figures: [Bool], fills: Bool) -> some View {
    Grid(alignment: .leading, horizontalSpacing: 0, verticalSpacing: 0) {
      ForEach(Array(head.enumerated()), id: \.offset) { _, row in
        GridRow(alignment: .bottom) {
          ForEach(0..<width, id: \.self) { column in
            cell(row[safe: column] ?? [], column: column, figures: figures, fills: fills)
              .font(Self.smallCaps(WSTokens.Role.subhead))
              .tracking(WSTokens.Role.subhead.size * 0.06)
              .foregroundStyle(WSTokens.Color.ink2)
          }
        }
      }
      if !head.isEmpty { Self.rule(WSTokens.Color.hairline2).gridCellUnsizedAxes(.horizontal) }
      ForEach(Array(body.enumerated()), id: \.offset) { index, row in
        if index > 0 { Self.rule(WSTokens.Color.hairline1).gridCellUnsizedAxes(.horizontal) }
        GridRow(alignment: .top) {
          ForEach(0..<width, id: \.self) { column in
            cell(row[safe: column] ?? [], column: column, figures: figures, fills: fills)
              .role(WSTokens.Role.label)
              .monospacedDigit()
              .foregroundStyle(WSTokens.Color.ink1)
          }
        }
      }
    }
    .overlay(alignment: .top) { Self.rule(WSTokens.Color.hairline2) }
    .overlay(alignment: .bottom) { Self.rule(WSTokens.Color.hairline2) }
    .textSelection(.enabled)
  }

  private func cell(_ runs: [DocRun], column: Int, figures: [Bool], fills: Bool) -> some View {
    let trailing = figures[safe: column] ?? false
    return Text(DocRun.attributed(runs, role: WSTokens.Role.label))
      .multilineTextAlignment(trailing ? .trailing : .leading)
      .padding(.vertical, WSTokens.Space.xs)
      .padding(.horizontal, WSTokens.Space.sm)
      .frame(maxWidth: fills ? .infinity : nil, alignment: trailing ? .trailing : .leading)
      .gridColumnAlignment(trailing ? .trailing : .leading)
  }

  /// A picture from the book, centered at its own share of the column with the card's corners,
  /// a scan turned light on dark in dark, as the site's `Figure`.
  private var figure: some View {
    let id = block.content["figure"]?.stringValue ?? ""
    let share = min(1, max(0.4, block.content["width"]?.doubleValue ?? 1))
    return RemoteImage(url: AppConfig.siteURL.appending(path: "quran/figures/\(id)")) { phase in
      if let image = phase.image {
        image.resizable().scaledToFit()
      } else {
        Color.clear.aspectRatio(WSTokens.Aspect.gallery, contentMode: .fit)
      }
    }
    .colorInvert(scheme == .dark)
    .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .containerRelativeFrame(.horizontal) { length, _ in length * share }
    .frame(maxWidth: .infinity)
    .padding(.vertical, WSTokens.Space.xs)
    .accessibilityLabel(block.content["alt"]?.stringValue ?? "")
  }
}

/// The dots between an entry and its value, as the site's `.leader`, on the line's baseline.
private struct Leader: View {
  var body: some View {
    Dots()
      .stroke(WSTokens.Color.ink3, style: StrokeStyle(lineWidth: WSTokens.hairline * 3, lineCap: .round, dash: [0, WSTokens.Space.xs]))
      .frame(height: WSTokens.hairline * 3)
  }

  private struct Dots: Shape {
    func path(in rect: CGRect) -> Path {
      Path { p in
        p.move(to: CGPoint(x: rect.minX, y: rect.midY))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
      }
    }
  }
}

private extension View {
  @ViewBuilder
  func colorInvert(_ on: Bool) -> some View {
    if on { colorInvert() } else { self }
  }
}
