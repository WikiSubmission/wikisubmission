import SwiftUI
import WSTokens

/// An answer's text as the site reads it (`ai-markup.ts`): its inline marks, every verse or
/// appendix it cites made a link, so "2:255" or "Appendix 19" opens where it points, a Library
/// work the service linked where a sentence names it (`[Submitters Perspective](/library/work/...)`)
/// opened as the work in the app, and an issue named by its month ("the November 2017 issue") the
/// way to the issue of that date among its sources.
enum AiText {
  /// Where a citation leads, carried in the link's own scheme: `ws://quran/2/255`,
  /// `ws://quran/appendices/19`, `ws://quran/introduction`, `ws://library/work/<slug>`.
  static let scheme = "ws"

  /// Whose bare keys a passage's are (`scriptureOf` in `ai-markup.ts`).
  enum Scripture { case quran, bible }

  /// The books of the Bible and their usual short forms.
  private static let books = "Genesis|Gen|Exodus|Exod|Ex|Leviticus|Lev|Numbers|Num|Deuteronomy|Deut|Joshua|Judges|Ruth|Samuel|Sam|Kings|Chronicles|Chron|Ezra|Nehemiah|Esther|Job|Psalms?|Ps|Proverbs|Prov|Ecclesiastes|Eccl|Song of (?:Songs|Solomon)|Isaiah|Isa|Jeremiah|Jer|Lamentations|Ezekiel|Ezek|Daniel|Dan|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Zech|Malachi|Mal|Matthew|Matt|Mat|Mt|Mark|Mk|Luke|Lk|John|Jn|Acts|Romans|Rom|Corinthians|Cor|Galatians|Gal|Ephesians|Eph|Philippians|Phil|Colossians|Col|Thessalonians|Thess|Timothy|Tim|Titus|Philemon|Hebrews|Heb|James|Jas|Peter|Pet|Jude|Revelations?|Rev"
  private static let reference = #"\d{1,3}(?::\d{1,3})?(?:\s*[-\u{2013}]\s*\d{1,3}(?::\d{1,3})?)?"#
  // Built once and never changed, so shared freely across tasks although `Regex` is not `Sendable`.
  /// What makes a key just after it the Bible's: a book's name ("John 14:16"), a Gospel's before
  /// a parenthesis ("Gospel of John (1:1"), and the references that run on from either. A
  /// prophet's name alone before a parenthesis stays the Quran's ("John (19:7)").
  nonisolated(unsafe) private static let bibleBefore = try! Regex(#"(?:\b(?:\#(books))\.?\s*|\bGospel of (?:Matthew|Mark|Luke|John)\s*\(\s*)(?:\#(reference)\s*(?:[,;]|\band\b)\s*)*$"#)
  /// A key written as the Bible's, and one written as the Quran's, for weighing a passage.
  nonisolated(unsafe) private static let bibleKey = try! Regex(#"\b(?:\#(books))\.?\s+\d{1,3}:\d{1,3}"#)
  nonisolated(unsafe) private static let quranKey = try! Regex(#"\[\d{1,3}:\d{1,3}|\b(?:Quran|Qur'an|Koran|Sura|Surah)\s*\[?\(?\d{1,3}:\d{1,3}"#).ignoresCase()
  /// The Quran named just before a key: "Quran 6:150", "Sura 3:7".
  nonisolated(unsafe) private static let quranBefore = try! Regex(#"\b(?:Quran|Qur'an|Koran|Sura|Surah)\s*[\[(]?$"#).ignoresCase()

  /// The Bible's where a passage writes more of its keys as the Bible's than as the Quran's, as a
  /// study of the Gospels does, so its "(28:1)" is Matthew's; else the Quran's. For a book of the
  /// Library, never an answer, whose bare citations are the Quran's.
  static func scripture(of texts: [String]) -> Scripture {
    let bible = texts.reduce(0) { $0 + $1.matches(of: bibleKey).count }
    let quran = texts.reduce(0) { $0 + $1.matches(of: quranKey).count }
    return bible > quran ? .bible : .quran
  }

  /// Whether the key at `range` in `plain` is the Bible's: after a Bible book or its run of
  /// references, the second half of a range, or, in a Bible passage, any key not in Dr. Khalifa's
  /// brackets nor after the Quran's name.
  private static func isBible(_ plain: String, _ range: Range<String.Index>, in scripture: Scripture) -> Bool {
    let before = plain[..<range.lowerBound]
    if before.last == "\u{2013}" { return true }
    let tail = String(before.suffix(60))
    if tail.firstMatch(of: bibleBefore) != nil { return true }
    guard scripture == .bible else { return false }
    return before.last != "[" && tail.firstMatch(of: quranBefore) == nil
  }

  /// The superscript digits a footnote is written in, zero to nine, as the service writes them.
  private static let superscripts: [Character] = ["\u{2070}", "\u{00B9}", "\u{00B2}", "\u{00B3}", "\u{2074}", "\u{2075}", "\u{2076}", "\u{2077}", "\u{2078}", "\u{2079}"]

  /// Where a footnote's source opens, as the text's own links do: a verse, a document, a work of
  /// the Library in the app, or a page elsewhere.
  static func noteURL(_ source: AssistantClient.Source) -> URL? {
    switch source.kind {
    case "verse":
      guard let chapter = source.chapter, let verse = source.verse else { return nil }
      return URL(string: "\(scheme)://quran/\(chapter)/\(verse)")
    case "appendix":
      return source.number.flatMap { URL(string: "\(scheme)://quran/appendices/\($0)") }
    case "introduction":
      return URL(string: "\(scheme)://quran/introduction")
    default:
      guard let url = source.url else { return nil }
      if url.scheme != nil { return url }
      return URL(string: "\(scheme)://\(ResultLink.pathAndQuery(url).dropFirst())")
    }
  }

  /// `sources` are what the answer drew on: each footnote, the superscript number after a claim,
  /// opens its source (`footnote`), as the site's do.
  static func rendered(_ text: String, scripture: Scripture = .quran, sources: [AssistantClient.Source] = []) -> AttributedString {
    var result = (try? AttributedString(markdown: text, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(text)
    // A Library work the service linked by its path on the site opens as the work in the app.
    let links = result.runs.compactMap { run in run.link.map { (run.range, $0) } }
    for (range, url) in links where url.scheme == nil && url.path().hasPrefix("/library/work/") {
      // Its query too: a recording's moment rides as `?t=`.
      guard let work = URL(string: "\(scheme)://\(ResultLink.pathAndQuery(url).dropFirst())") else { continue }
      result[range].link = work
      result[range].foregroundColor = WSTokens.Color.accent
    }
    // A key stands on its own: not a time ("12:30:05") nor part of a longer figure, nor the Bible's.
    // A colon after it is punctuation unless a figure follows, so "2:51: when we summoned" links.
    let plain = String(result.characters)
    link(&result, pattern: /\b(\d{1,3}):(\d{1,3})(?:-\d{1,3})?(?!\d|:\d)/) { match in
      guard !isBible(plain, match.range, in: scripture) else { return nil }
      guard let chapter = Int(match.1), (1...114).contains(chapter), let verse = Int(match.2) else { return nil }
      return URL(string: "\(scheme)://quran/\(chapter)/\(verse)")
    }
    link(&result, pattern: /(?i)\bAppendix (\d{1,2})\b/) { match in
      guard let number = Int(match.1), (1...38).contains(number) else { return nil }
      return URL(string: "\(scheme)://quran/appendices/\(number)")
    }
    link(&result, pattern: /(?i)\bthe Introduction\b/) { _ in URL(string: "\(scheme)://quran/introduction") }
    // An issue named by its month, "the November 2017 issue": the issue of that date the answer
    // cites, whose name ends in it ("Submitters Perspective, November 2017"), as the site's.
    if !sources.isEmpty {
      link(&result, pattern: /\b((?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})\s+issue\b/) { match in
        let date = match.1.split(whereSeparator: \.isWhitespace).joined(separator: " ").lowercased()
        return sources.first { $0.label.lowercased().hasSuffix(date) }.flatMap(noteURL)
      }
    }
    // A footnote's number at its sentence's size and bold: the superscript digits are small
    // already, and a size down from that went unseen.
    let notes = String(result.characters)
    for match in notes.matches(of: /[\u{2070}\u{00B9}\u{00B2}\u{00B3}\u{2074}-\u{2079}]+/) {
      guard let start = AttributedString.Index(match.range.lowerBound, within: result),
        let end = AttributedString.Index(match.range.upperBound, within: result)
      else { continue }
      result[start..<end].inlinePresentationIntent = .stronglyEmphasized
    }
    if sources.contains(where: { $0.footnote != nil }) {
      link(&result, pattern: /[\u{2070}\u{00B9}\u{00B2}\u{00B3}\u{2074}-\u{2079}]+/) { match in
        let digits = match.output.compactMap { superscripts.firstIndex(of: $0) }.map(String.init).joined()
        guard let number = Int(digits), let source = sources.first(where: { $0.footnote == number }) else { return nil }
        return noteURL(source)
      }
    }
    return result
  }

  /// Marks every match of `pattern` in the text as a link, in the accent, where `url` gives one.
  private static func link<Output>(_ text: inout AttributedString, pattern: Regex<Output>, url: (Regex<Output>.Match) -> URL?) {
    let plain = String(text.characters)
    for match in plain.matches(of: pattern) {
      guard let url = url(match),
        let start = AttributedString.Index(match.range.lowerBound, within: text),
        let end = AttributedString.Index(match.range.upperBound, within: text)
      else { continue }
      text[start..<end].link = url
      text[start..<end].foregroundColor = WSTokens.Color.accent
    }
  }

  /// A block of an answer, as the site reads its lines (`blocksOf` in `ai-markup.ts`).
  enum Block: Hashable {
    case heading(String)
    case paragraph(String)
    case list(ordered: Bool, items: [String])
  }

  /// The blocks of an answer, line by line: a `#` line is a heading; item lines (`-`, `*`, `•`,
  /// `1.`, `1)`) are a list, numbered when their markers are, items a blank line apart still one
  /// list; a blank line or a line of another kind ends a paragraph, whose lines run on as one.
  static func blocks(_ text: String) -> [Block] {
    var blocks: [Block] = []
    var lines: [String] = []
    func close() {
      if !lines.isEmpty { blocks.append(.paragraph(lines.joined(separator: " "))) }
      lines = []
    }
    for raw in text.trimmingCharacters(in: .whitespacesAndNewlines).split(separator: "\n", omittingEmptySubsequences: false) {
      let line = raw.trimmingCharacters(in: .whitespaces)
      if line.isEmpty {
        close()
      } else if let heading = line.wholeMatch(of: /#{1,6}\s+(.*)/) {
        close()
        blocks.append(.heading(String(heading.1)))
      } else if let item = line.wholeMatch(of: /([-*•]|\d+[.)])\s+(.*)/) {
        close()
        let ordered = item.1.first?.isNumber ?? false
        if case .list(let was, var items) = blocks.last, was == ordered {
          items.append(String(item.2))
          blocks[blocks.count - 1] = .list(ordered: ordered, items: items)
        } else {
          blocks.append(.list(ordered: ordered, items: [String(item.2)]))
        }
      } else {
        lines.append(line)
      }
    }
    close()
    return blocks
  }

  /// The most verses one citation shows as cards, `MAX_VERSE_CARDS` in the contract.
  static let maxVerseCards = 5

  /// The verses a paragraph shows as cards, and the words marked on the one that has them.
  struct VerseCards: Hashable {
    let keys: [VerseKey]
    var phrase: String?
  }

  /// The verses a paragraph shows as cards, where it is a citation standing alone, "(20:71)" or
  /// "(20:71-73)", or with the words to mark after it in double quotes, `(20:71) "the words"`, as the site reads one (`verseCards` in `ai-markup.ts`). Nil for any other
  /// paragraph, for a verse that does not exist and for more verses than cards are drawn for, each
  /// of which stays the link it reads as.
  static func verseCards(_ paragraph: String) -> VerseCards? {
    guard let alone = paragraph.trimmingCharacters(in: .whitespaces)
      .wholeMatch(of: /\((\d{1,3}:\d{1,3}(?:-\d{1,3})?(?:\s*[,;]\s*\d{1,3}:\d{1,3}(?:-\d{1,3})?)*)\)\.?(?:\s*["“”„«](.+)["“”»]\.?)?/)
    else { return nil }
    var keys: [VerseKey] = []
    for match in alone.1.matches(of: /(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?/) {
      guard let chapter = Int(match.1), let first = Int(match.2) else { return nil }
      let last = match.3.flatMap { Int($0) } ?? first
      guard first >= 1, last >= first, last - first < maxVerseCards, last <= VerseKey.count(in: chapter) else { return nil }
      for verse in first...last {
        let key = VerseKey(chapter: chapter, verse: verse)
        if !keys.contains(key) { keys.append(key) }
      }
    }
    return keys.count <= maxVerseCards ? VerseCards(keys: keys, phrase: alone.2.map(String.init)) : nil
  }

  /// An answer still being written, without a last line that may be about to show as a card: it
  /// waits until what follows tells, so a card never begins as its key in parentheses.
  static func withoutOpenCard(_ text: String) -> String {
    text.replacing(/(?:^|\n[^\S\n]*\n)\s*\([\d:,;\s\-]*(?:\)\.?\s*(?:["“”„«][^\n]*)?)?\s*$/, with: "")
  }

  /// The route a citation's link names, or nil for any other link.
  static func route(_ url: URL) -> Route? {
    guard url.scheme == scheme, let host = url.host() else { return nil }
    // A work's link carries its page or its moment (`?page=`, `?t=`), as the site's does.
    let path = ([host] + url.pathComponents.filter { $0 != "/" }).joined(separator: "/")
    return Route(path: url.query().map { "\(path)?\($0)" } ?? path)
  }
}

/// Where a source leads: a verse in its sura, a document at the block found, a work of the
/// Library (the service names a library excerpt by its path on the site, `/library/work/<slug>`
/// with its page or minute, which the app opens as the work), or a page elsewhere on the web.
enum ResultLink {
  case route(Route)
  case site(URL)

  static func of(_ at: AssistantClient.Source) -> ResultLink? {
    switch at.kind {
    case "verse":
      guard let chapter = at.chapter, let verse = at.verse else { return nil }
      return .route(.sura(chapter, verse: verse))
    case "appendix":
      guard let number = at.number else { return nil }
      return .route(.appendix(number, block: at.block))
    case "introduction":
      return .route(.introduction(block: at.block))
    default:
      guard let url = at.url else { return nil }
      if url.scheme != nil { return .site(url) }
      // A path on the site: the app's own screen for it, else the site's page.
      // With its query, which carries the moment a recording plays from or a PDF's page.
      if let route = Route(path: pathAndQuery(url)) { return .route(route) }
      return .site(AppConfig.siteURL.appending(path: url.path()).appending(queryItems: URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []))
    }
  }

  /// A path on the site with its query, as `Route(path:)` reads it.
  static func pathAndQuery(_ url: URL) -> String {
    url.query().map { "\(url.path())?\($0)" } ?? url.path()
  }
}

/// An answer set as the site sets it: headings in the heading role, paragraphs a step apart
/// (`md`, with the line's own leading about a blank line, so a long answer never reads cramped), lists with their markers hanging, each run with its marks and links.
struct AiBlocks: View {
  let blocks: [AiBlockText]
  var ink: Color = WSTokens.Color.ink1
  /// Opens the sheet of a verse a chat's answer shows as its card.
  var openVerse: (VerseKey) -> Void = { _ in }
  /// Whether the answer was being written when it was first drawn: each verse it shows is then read
  /// as its key arrives, and what follows a card waits until the card has its words.
  @State private var arriving: Bool
  /// The verses read, or waited on long enough (`cardWait`).
  @State private var ready: Set<VerseKey> = []
  /// The longest an answer waits on one verse's read before its card stands without its words.
  private static let cardWait = Duration.milliseconds(2500)
  /// Every AI text reads alike, a chat's answer as a topic's account, a search's overview and the
  /// Daily study: at the lead's size in the regular weight, since the lead's own medium set a whole
  /// answer too heavy beside the verses under it.
  private static let role = WSTokens.Role.lead
  private static let weight = Font.Weight.regular

  init(blocks: [AiBlockText], ink: Color = WSTokens.Color.ink1, writing: Bool = false, openVerse: @escaping (VerseKey) -> Void = { _ in }) {
    self.blocks = blocks
    self.ink = ink
    self.openVerse = openVerse
    _arriving = State(initialValue: writing)
  }

  /// Reads the verses the answer has come to, each once, letting each card in as its read ends.
  private func readCards(_ keys: [VerseKey]) {
    for key in keys where !ready.contains(key) {
      if StudyVerses.stored(key, compact: true) != nil {
        ready.insert(key)
        continue
      }
      Task {
        _ = await StudyVerses.read(key, compact: true)
        ready.insert(key)
      }
      Task {
        try? await Task.sleep(for: Self.cardWait)
        ready.insert(key)
      }
    }
  }

  var body: some View {
    let shown = arriving ? AiBlockText.upToUnreadCard(blocks, ready: ready) : blocks
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      ForEach(Array(shown.enumerated()), id: \.offset) { _, block in
        switch block {
        case .heading(let text):
          Text(text).role(WSTokens.Role.heading).foregroundStyle(ink)
            // A section's head stands apart from the paragraph before it, closer to its own.
            .padding(.top, WSTokens.Space.md)
            .accessibilityAddTraits(.isHeader)
            .reads(text)
        case .paragraph(let text):
          Text(text).role(Self.role, weight: Self.weight).foregroundStyle(ink)
            .reads(text)
        case .list(let ordered, let items):
          VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
            ForEach(Array(items.enumerated()), id: \.offset) { index, item in
              HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
                // Every marker takes the room of the list's last and widest, so the items of a
                // list that runs past nine start on one line with the first nine.
                Text(ordered ? "\(items.count)." : "•")
                  .role(Self.role, weight: Self.weight)
                  .monospacedDigit()
                  .frame(minWidth: WSTokens.Space.md, alignment: .trailing)
                  .hidden()
                  .overlay(alignment: .trailing) {
                    Text(ordered ? "\(index + 1)." : "•")
                      .role(Self.role, weight: Self.weight)
                      .monospacedDigit()
                      .foregroundStyle(WSTokens.Color.ink3)
                      .fixedSize()
                  }
                Text(item).role(Self.role, weight: Self.weight).foregroundStyle(ink)
                  .multilineTextAlignment(.leading)
                  .frame(maxWidth: .infinity, alignment: .leading)
              }
            }
          }
          // A list keeps one direction, its first item's, so its markers stand on one side.
          .reads(items.first ?? "")
        case .verses(let shown):
          VStack(spacing: WSTokens.Space.sm) {
            ForEach(shown.keys) { key in StudyVerse(key: key, compact: true, phrase: shown.phrase, open: openVerse) }
          }
          .fadesIn(arriving)
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .onChange(of: arriving ? AiBlockText.cards(in: blocks) : [], initial: true) { _, keys in readCards(keys) }
  }
}

/// A block of an answer with its runs already set, so a redraw never parses the text again.
enum AiBlockText: Hashable {
  case heading(AttributedString)
  case paragraph(AttributedString)
  case list(ordered: Bool, items: [AttributedString])
  /// Verses an answer shows whole, each as its compact card.
  case verses(AiText.VerseCards)

  /// How a chat's answer draws the verses it cites on a line of their own: as cards, the last line
  /// waiting while the answer is still written.
  enum Cards { case whole, writing }

  /// The verses the blocks show as cards, in order.
  static func cards(in blocks: [AiBlockText]) -> [VerseKey] {
    blocks.flatMap { block -> [VerseKey] in if case .verses(let shown) = block { shown.keys } else { [] } }
  }

  /// The blocks as far as the first card whose verse is not ready, so a card arrives with its words
  /// in it and nothing after it is pushed down as they fill in.
  static func upToUnreadCard(_ blocks: [AiBlockText], ready: Set<VerseKey>) -> [AiBlockText] {
    Array(blocks.prefix { if case .verses(let shown) = $0 { ready.isSuperset(of: shown.keys) } else { true } })
  }

  /// `sources`, where the answer has them, make its footnotes open what they name. `cards` is given
  /// for a chat's answer alone.
  static func set(_ text: String, sources: [AssistantClient.Source] = [], cards: Cards? = nil) -> [AiBlockText] {
    AiText.blocks(cards == .writing ? AiText.withoutOpenCard(text) : text).map { block in
      if cards != nil, case .paragraph(let t) = block, let shown = AiText.verseCards(t) { return .verses(shown) }
      return switch block {
      case .heading(let t): .heading(AiText.rendered(t, sources: sources))
      case .paragraph(let t): .paragraph(AiText.rendered(t, sources: sources))
      case .list(let ordered, let items): .list(ordered: ordered, items: items.map { AiText.rendered($0, sources: sources) })
      }
    }
  }
}

/// What an answer drew on, as the site sets it (`AiSources`): a group a kind, each under its
/// label. Verses and Documents are rails of the smallest chips that scroll sideways; a verse opens
/// its sheet, a document opens in the app at its block. The Library's excerpts follow one a line,
/// each with its glyph (a recording or a page), its work, and where in it, as the site lists them.
struct AiSourceRows: View {
  let sources: [AssistantClient.Source]
  /// How far the rails reach past the column on either side, to the edge of what holds them (a
  /// card's padding, the page's margin), so a long rail scrolls under that edge and never past it.
  var bleed: CGFloat = 0
  let openVerse: (VerseKey) -> Void
  let openDocument: (Route) -> Void
  @Environment(\.openURL) private var openURL

  private var verses: [AssistantClient.Source] { sources.filter { $0.kind == "verse" && $0.verseKey != nil } }
  private var documents: [AssistantClient.Source] { sources.filter { $0.kind == "introduction" } + sources.filter { $0.kind == "appendix" } }
  private var excerpts: [AssistantClient.Source] { sources.filter { $0.kind == "excerpt" } }

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      groups
    }
  }

  @ViewBuilder private var groups: some View {
    if !verses.isEmpty {
      row("Verses", verses) { source in
        if let key = source.verseKey { openVerse(key) }
      }
    }
    if !documents.isEmpty {
      row("Documents", documents) { source in
        if source.kind == "appendix", let number = source.number {
          openDocument(.appendix(number, block: source.block))
        } else {
          openDocument(.introduction(block: source.block))
        }
      }
    }
    if !excerpts.isEmpty {
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        Text("Library").role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
        ForEach(Array(excerpts.enumerated()), id: \.offset) { _, source in
          excerpt(source)
        }
      }
    }
  }

  /// One excerpt: its glyph, its work, where in it, and an arrow when it leaves the app.
  private func excerpt(_ source: AssistantClient.Source) -> some View {
    let link = ResultLink.of(source)
    return Button {
      switch link {
      case .route(let route): openDocument(route)
      case .site(let url): openURL(url)
      case nil: break
      }
    } label: {
      HStack(spacing: WSTokens.Space.sm) {
        if let footnote = source.footnote {
          Text("\(footnote)").role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3).monospacedDigit()
        }
        Image(systemName: source.from == "recording" ? "waveform" : "doc.text")
          .foregroundStyle(WSTokens.Color.ink3)
          .frame(width: WSTokens.Icon.sm)
        Text(source.label).foregroundStyle(WSTokens.Color.ink1).lineLimit(1)
        if let detail = source.detail {
          Text(detail).foregroundStyle(WSTokens.Color.ink3).monospacedDigit().layoutPriority(1)
        }
        if case .site = link {
          Image(systemName: "arrow.up.right").foregroundStyle(WSTokens.Color.ink3)
        }
      }
      .role(WSTokens.Role.labelSm)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    // An excerpt with nowhere to go is named, not offered.
    .disabled(link.map { _ in false } ?? true)
    .accessibilityLabel(
      ([source.footnote.map { "Source \($0)" }, source.label, source.detail]).compactMap { $0 }.joined(separator: ", ")
    )
  }

  private func row(_ label: LocalizedStringKey, _ items: [AssistantClient.Source], tap: @escaping (AssistantClient.Source) -> Void) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      Text(label).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
      ScrollView(.horizontal) {
        HStack(spacing: WSTokens.Space.xs) {
          ForEach(Array(items.enumerated()), id: \.offset) { _, source in
            let name = source.kind == "verse" && source.note == true ? "Footnote to \(source.label)" : source.label
            // A source a footnote names carries its number, so the number finds it: set apart in
            // the caption and the third ink, as the site sets it (`NoteNumber`), not run into the
            // name as one more word of it.
            Button { tap(source) } label: {
              HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.xs) {
                if let footnote = source.footnote {
                  Text("\(footnote)").role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
                }
                Text(verbatim: name)
              }
            }
              .sourceChip()
              .monospacedDigit()
              .accessibilityLabel(source.footnote.map { "Source \($0): \(name)" } ?? name)
          }
        }
      }
      .contentMargins(.horizontal, bleed, for: .scrollContent)
      .scrollIndicators(.hidden)
      // A chip swells as it is pressed; the row's bounds cut it flat at the top and foot.
      .scrollClipDisabled()
      .padding(.horizontal, -bleed)
    }
  }
}

/// Follows a citation's link in the text to a verse's sheet or a document, and any other link
/// to the system.
struct CitationLinks: ViewModifier {
  let openVerse: (VerseKey) -> Void
  let openDocument: (Route) -> Void

  func body(content: Content) -> some View {
    content.environment(\.openURL, OpenURLAction { url in
      guard let route = AiText.route(url) else { return .systemAction }
      if case .sura(let chapter, let verse, _) = route, let verse {
        openVerse(VerseKey(chapter: chapter, verse: verse))
      } else {
        openDocument(route)
      }
      return .handled
    })
  }
}

extension AiText {
  /// Whether text reads from the right: its first letter of a strong direction is Hebrew,
  /// Arabic (Persian and Urdu among it), Syriac or Thaana. Figures, punctuation and marks say
  /// nothing, so "۱. عدالت" and "(4:58) ..." read as their words do, as the site's `dir="auto"`.
  static func readsRightToLeft(_ text: String) -> Bool {
    for scalar in text.unicodeScalars {
      let v = scalar.value
      if (0x0590...0x08FF).contains(v) || (0xFB1D...0xFDFF).contains(v) || (0xFE70...0xFEFF).contains(v) {
        // Arabic-Indic digits are figures, not letters: they say nothing of the direction.
        if (0x0660...0x0669).contains(v) || (0x06F0...0x06F9).contains(v) { continue }
        if scalar.properties.isAlphabetic { return true }
        continue
      }
      if scalar.properties.isAlphabetic { return false }
    }
    return false
  }
}

/// A block of an answer set in its own direction: one that reads from the right starts at the
/// right edge and runs leftward, its list's markers on that side; any other keeps the screen's.
private struct ReadingDirection: ViewModifier {
  let rightToLeft: Bool
  /// Whether it takes the column's width, as a block of an answer does; a bubble keeps its own.
  let fills: Bool
  @Environment(\.layoutDirection) private var screen

  func body(content: Content) -> some View {
    content
      .multilineTextAlignment(.leading)
      .frame(maxWidth: fills ? .infinity : nil, alignment: .leading)
      .environment(\.layoutDirection, rightToLeft ? .rightToLeft : screen)
  }
}

extension View {
  /// Sets the block in the direction its text reads (`AiText.readsRightToLeft`).
  func reads(_ text: AttributedString) -> some View {
    modifier(ReadingDirection(rightToLeft: AiText.readsRightToLeft(String(text.characters)), fills: true))
  }

  /// Sets words in their own direction at their own width, as a question's bubble holds them.
  func reads(_ text: String, fills: Bool) -> some View {
    modifier(ReadingDirection(rightToLeft: AiText.readsRightToLeft(text), fills: fills))
  }
}
