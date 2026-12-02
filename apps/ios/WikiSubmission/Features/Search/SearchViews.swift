import SwiftUI
import WSTokens

// The pieces of the Search room: what the field offers, the status line, a result of each
// kind, the overview, and the ways on when nothing is found.

/// A section's title in the list, in the label role as the app heads its sections, with the
/// count after it in the third ink where the set has one.
struct SectionTitle: View {
  let text: String
  var count: Int?

  var body: some View {
    HStack(spacing: WSTokens.Space.xs) {
      Text(text).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
      if let count { Text("\(count)").role(WSTokens.Role.label).monospacedDigit().foregroundStyle(WSTokens.Color.ink3) }
    }
    .textCase(nil)
    .accessibilityAddTraits(.isHeader)
  }
}

/// A titled run of rows. On a phone the title is the section's header, pinned under the filters,
/// where the scroll's soft edge holds it over the rows that pass under. On a Mac that edge is left
/// off (`appSearchEdges`), so a pinned title would stand over the cards with nothing behind it:
/// there it is the run's first row, which scrolls away with the rest.
struct TitledSection<Title: View, Rows: View>: View {
  private let title: Title
  private let rows: Rows
  @Environment(\.pageMargin) private var margin

  init(@ViewBuilder title: () -> Title, @ViewBuilder rows: () -> Rows) {
    self.title = title()
    self.rows = rows()
  }

  var body: some View {
    if AppSearch.usesInlineField {
      Section {
        title
          .frame(maxWidth: .infinity, alignment: .leading)
          .listRowInsets(EdgeInsets(top: WSTokens.Space.sm, leading: margin, bottom: WSTokens.Space.xs, trailing: margin))
          .listRowBackground(WSTokens.Color.page)
          .listRowSeparator(.hidden)
        rows
      }
    } else {
      Section { rows } header: { title }
    }
  }
}

/// What the field offers, a row: its glyph, what it is, and where.
struct SuggestionRow: View {
  let suggestion: Suggestion
  /// Where a search runs, as the row says it: "Everything", "In Archives".
  var scopeLabel: String = ""
  /// How long ago, at the row's trailing end, for a search kept in history.
  var when: String?
  let action: () -> Void
  private let catalog = Catalog.shared

  var body: some View {
    Button(action: action) {
      HStack(spacing: WSTokens.Space.md) {
        Image(systemName: symbol).foregroundStyle(WSTokens.Color.ink3).frame(width: WSTokens.Icon.lg)
        VStack(alignment: .leading, spacing: 2) {
          Text(title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          if let meta { Text(meta).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3) }
        }
        Spacer(minLength: 0)
        if let when {
          Text(when).role(WSTokens.Role.subhead).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
        }
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
  }

  private var symbol: String {
    switch suggestion {
    case .verse, .passage: "text.quote"
    case .sura: "book.closed"
    case .appendix, .introduction: "doc.text"
    case .place(let place): place.symbol
    case .artist: "music.mic"
    case .track: "music.note"
    case .search, .searchIn: "magnifyingglass"
    case .word: "quote.opening"
    case .recent: "clock"
    case .ask: "sparkles"
    }
  }

  private var title: String {
    switch suggestion {
    case .word(let q): "\"\(q)\""
    case .searchIn(let q, _): q
    case .verse(let k): "Verse \(k)"
    case .passage(let ref): "Verses \(ref.label)"
    case .sura(let n): catalog.chapter(n)?.title ?? "Sura \(n)"
    case .appendix(let n): catalog.appendices.first { $0.appendixNumber == n }?.title ?? "Appendix \(n)"
    case .introduction: "Introduction"
    case .place(let place): place.title
    case .artist(let slug): Music.shared.artist(slug)?.name ?? slug
    case .track(let id): Music.shared.track(id)?.title ?? ""
    case .search(let q), .recent(let q): q
    case .ask: "Ask SubmissionAI"
    }
  }

  private var meta: String? {
    switch suggestion {
    case .verse(let k): catalog.chapter(k.chapter)?.title
    case .passage(let ref): catalog.chapter(ref.chapter)?.title
    case .sura(let n): "Sura \(n)"
    case .appendix(let n): "Appendix \(n)"
    case .introduction: "The Final Testament"
    case .place: nil
    case .artist: "Artist"
    case .track(let id): Music.shared.track(id).map { "Track, \($0.credit)" }
    case .search: scopeLabel.isEmpty ? nil : scopeLabel
    case .word: String(localized: "The word alone")
    case .searchIn(_, let scope):
      scope == Scope.everything.id ? String(localized: "Everything") : String(localized: "In \(Scopes.shared.scope(scope).label)")
    case .recent: nil
    case .ask(let q): q.isEmpty ? nil : q
    }
  }
}

/// A sura found by its name or number, as a row: number, name, transliterated name, verses.
struct SuraRow: View {
  let chapter: Chapter
  var body: some View {
    HStack(spacing: WSTokens.Space.md) {
      Text("\(chapter.chapterNumber)").role(WSTokens.Role.subhead).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
        .frame(minWidth: WSTokens.Space.lg, alignment: .leading)
      VStack(alignment: .leading, spacing: 2) {
        Text(chapter.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        Text("\(chapter.titleTransliterated), \(chapter.verseCount) verses").role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
      }
      Spacer(minLength: 0)
    }
    .contentShape(Rectangle())
  }
}

/// The words of a query washed in the accent where they appear, as the site's `Highlight`.
func highlighted(_ text: String, words: [String]) -> AttributedString {
  var result = AttributedString(text)
  let folded = SearchQuery.fold(text)
  for word in words where word.count >= 2 {
    var from = folded.startIndex
    while let range = folded.range(of: word, options: .caseInsensitive, range: from..<folded.endIndex) {
      let lower = folded.distance(from: folded.startIndex, to: range.lowerBound)
      let length = folded.distance(from: range.lowerBound, to: range.upperBound)
      let start = result.index(result.startIndex, offsetByCharacters: lower)
      let end = result.index(start, offsetByCharacters: length)
      result[start..<end].backgroundColor = WSTokens.Color.accentHighlight
      from = range.upperBound
    }
  }
  return result
}

/// A place's text with the words the search matched washed in the accent, the marks themselves
/// gone, as the site's `Marked`.
func marked(_ text: String) -> AttributedString {
  var result = AttributedString()
  var run = ""
  var inside = false
  func flush() {
    guard !run.isEmpty else { return }
    var piece = AttributedString(run)
    if inside { piece.backgroundColor = WSTokens.Color.accentHighlight }
    result += piece
    run = ""
  }
  for character in text {
    if character == SearchQuery.markOpen {
      flush()
      inside = true
    } else if character == SearchQuery.markClose {
      flush()
      inside = false
    } else {
      run.append(character)
    }
  }
  flush()
  return result
}

/// A verse, subtitle or footnote the word search found, set as the ranked search sets a verse
/// (`ResultCard`), so a search reads the same with AI on or off: a card with its key (and what it
/// is, when not the verse) and the chevron that says it opens, then the window around the words
/// with them marked. A tap anywhere on the card opens the verse in its sura.
struct HitRow: View {
  let hit: Hit
  let segment: Segment
  let words: [String]
  /// While verses are being chosen, whether this one is: its mark in place of the chevron, and a
  /// tap anywhere on the card chooses it (`toggle`) rather than opening it.
  var chosen: Bool?
  var toggle: () -> Void = {}
  let open: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      HStack(spacing: WSTokens.Space.xs) {
        Text(hit.key.description).role(WSTokens.Role.label).monospacedDigit().foregroundStyle(WSTokens.Color.ink1)
        if segment != .verses {
          Text(segment == .footnotes ? "Footnote" : "Subtitle").role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
        }
        Spacer(minLength: 0)
        if let chosen { SelectionMark(chosen: chosen) } else { OpensChevron() }
      }
      .accessibilityAddTraits(.isHeader)
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        Group {
          if segment == .footnotes {
            Text(footnoteText(hit.key, "") + highlighted(SearchQuery.excerpt(hit.body, words: words), words: words))
              .role(WSTokens.Role.body)
              .italic()
          } else {
            // A verse whole, as the site sets it; only a footnote is cut to its words' window.
            Text(highlighted(hit.body, words: words))
              .role(WSTokens.Role.verse)
          }
        }
        .foregroundStyle(WSTokens.Color.ink1)
        .fixedSize(horizontal: false, vertical: true)
      }
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .fixedSize(horizontal: false, vertical: true)
    .cardSurface()
    .opensOnTap(chosen == nil ? String(localized: "Open in sura: \(hit.key.description)") : hit.key.description, chosen == nil ? open : toggle)
    .accessibilityAddTraits(chosen == true ? .isSelected : [])
  }
}

/// A passage of the introduction or an appendix the word search found, as the ranked search sets
/// one: a card with the document's title and the chevron that says it opens, then the window
/// around the words; a tap anywhere on the card opens the document in the app at its block.
struct DocumentRow: View {
  let hit: DocumentHit
  let words: [String]
  let open: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
        Text(hit.appendixNumber.map { "Appendix \($0), \(hit.title)" } ?? "Introduction")
          .font(Font(Book.small(caps: true)))
          .tracking(WSTokens.Role.subhead.size * 0.06)
          .foregroundStyle(WSTokens.Color.ink1)
          .accessibilityAddTraits(.isHeader)
        Spacer(minLength: 0)
        OpensChevron()
      }
      Text(highlighted(SearchQuery.excerpt(hit.body, words: words, before: 12, length: 44), words: words))
        .role(WSTokens.Role.body).foregroundStyle(WSTokens.Color.ink1)
        .fixedSize(horizontal: false, vertical: true)
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .fixedSize(horizontal: false, vertical: true)
    .cardSurface()
    .opensOnTap(hit.appendixNumber == nil ? String(localized: "Open in Introduction") : String(localized: "Open in Appendix"), open)
  }
}

/// The chevron at the trailing end of a result's head, which says the card opens.
struct OpensChevron: View {
  var body: some View {
    Image(systemName: "chevron.right")
      .font(.footnote.weight(.semibold))
      .foregroundStyle(WSTokens.Color.ink3)
      .accessibilityHidden(true)
  }
}

/// A result card's tap: its first place, unless verses are being chosen, when the card's own
/// overlay takes the tap instead.
private struct OpensFirst: ViewModifier {
  let chosen: Bool?
  let name: String
  let link: ResultLink?
  let open: (ResultLink) -> Void

  func body(content: Content) -> some View {
    if chosen == nil, let link {
      content.opensOnTap(name) { open(link) }
    } else {
      content
    }
  }
}

extension View {
  /// A card that opens with a tap anywhere on it (its long press is the caller's menu, which
  /// copies its words), and that VoiceOver reads as a button doing `name`.
  func opensOnTap(_ name: String, _ open: @escaping () -> Void) -> some View {
    contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
      .onTapGesture(perform: open)
      .accessibilityAddTraits(.isButton)
      .accessibilityAction(named: name, open)
  }
}

/// One source the ranked search found, as one result, a card set as that source is where it
/// lives (the site's `ResultItem`), read top down: what it is after the glyph of its kind (a
/// verse's key, a document's title, a recording's name), who wrote it beneath when that matters,
/// then each place it found: its words, a window around the first match with the words marked,
/// so a source found in several places reads as a list of them. A chevron at the head's trailing
/// end says the card opens: a tap anywhere opens its first place, and a tap on a later place's
/// words opens that place (VoiceOver names each, "Open page 435", "Play at 4:55").
struct ResultCard: View {
  let hit: RankedHit
  /// While verses are being chosen, whether this one is: its mark at the head's trailing end, and
  /// a tap anywhere on the card chooses it (`toggle`) rather than reaching its link or its words.
  var chosen: Bool?
  var toggle: () -> Void = {}
  let open: (ResultLink) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      if let chosen {
        HStack(alignment: .top, spacing: WSTokens.Space.sm) {
          head
          Spacer(minLength: 0)
          SelectionMark(chosen: chosen)
        }
      } else if hit.kind != .footnote {
        HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
          head
          Spacer(minLength: 0)
          if first != nil { OpensChevron() }
        }
      }
      ForEach(Array(hit.places.enumerated()), id: \.element.id) { index, place in
        // A footnote has no head of its own: its chevron stands beside its first words.
        if chosen == nil, hit.kind == .footnote, index == 0, first != nil {
          HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
            excerpt(place, index: index)
            Spacer(minLength: 0)
            OpensChevron()
          }
        } else {
          excerpt(place, index: index)
        }
      }
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .fixedSize(horizontal: false, vertical: true)
    .cardSurface()
    .modifier(OpensFirst(chosen: chosen, name: hit.places.first.map(action) ?? hit.title, link: first, open: open))
    .overlay {
      if chosen != nil {
        Color.clear
          .contentShape(Rectangle())
          .onTapGesture(perform: toggle)
          .accessibilityElement()
          .accessibilityLabel(hit.places.first?.locator ?? hit.title)
          .accessibilityAddTraits(chosen == true ? [.isButton, .isSelected] : .isButton)
      }
    }
  }

  // MARK: The head

  @ViewBuilder private var head: some View {
    switch hit.kind {
    case .verse:
      if let locator = hit.places.first?.locator {
        // The key alone: the card is a verse already, so no glyph says so.
        Text(locator)
          .role(WSTokens.Role.label)
          .monospacedDigit()
          .foregroundStyle(WSTokens.Color.ink1)
          .accessibilityAddTraits(.isHeader)
      }
    case .footnote:
      EmptyView()
    case .document:
      Text(hit.title)
        .font(Font(Book.small(caps: true)))
        .tracking(WSTokens.Role.subhead.size * 0.06)
        .foregroundStyle(WSTokens.Color.ink1)
        .accessibilityAddTraits(.isHeader)
    case .recording:
      headline(hit.title, symbol: "waveform")
    case .issue:
      Text(hit.title.replacingOccurrences(of: ", ", with: " · "))
        .role(WSTokens.Role.caption, weight: .semibold)
        .textCase(.uppercase)
        .foregroundStyle(WSTokens.Color.ink1)
        .accessibilityAddTraits(.isHeader)
    case .book:
      VStack(alignment: .leading, spacing: 2) {
        headline(hit.title, symbol: "book.closed")
        if let credit = hit.credit { Text("By \(credit)").role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3) }
      }
    case .post:
      VStack(alignment: .leading, spacing: 2) {
        Text(hit.title).role(WSTokens.Role.heading).foregroundStyle(WSTokens.Color.ink1).accessibilityAddTraits(.isHeader)
        if let credit = hit.credit { Text(credit).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3) }
      }
    }
  }

  private func headline(_ text: String, symbol: String) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.xs) {
      Image(systemName: symbol).font(.caption).foregroundStyle(WSTokens.Color.ink3)
      Text(text).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
    }
    .accessibilityAddTraits(.isHeader)
  }

  // MARK: Each place

  /// Where a tap on the card goes: its first place.
  private var first: ResultLink? { hit.places.first.flatMap { ResultLink.of($0.at) } }

  /// A place's words. Past the first, a tap on them opens that place rather than the card's
  /// first, as its own link did.
  @ViewBuilder private func excerpt(_ place: RankedPlace, index: Int) -> some View {
    // Its full height, never cut short: selectable text in a list's row was measured at one
    // height and laid out at another, leaving words cut and rows with room to spare.
    let text = words(place).fixedSize(horizontal: false, vertical: true)
    if chosen == nil, index > 0, let link = ResultLink.of(place.at) {
      text
        .contentShape(Rectangle())
        .onTapGesture { open(link) }
        .accessibilityAction(named: "\(action(place)): \(hit.title)") { open(link) }
    } else {
      text
    }
  }

  @ViewBuilder private func words(_ place: RankedPlace) -> some View {
    switch hit.kind {
    case .verse:
      // The whole verse, as the book prints it; the service sends it so.
      Text(marked(SearchQuery.versePreview(place.text).text))
        .role(WSTokens.Role.verse)
        .foregroundStyle(WSTokens.Color.ink1)
    case .footnote:
      // As the book prints a note: small and italic, in the second ink, its verse's key first.
      (Text("*\(place.locator) ") + Text(marked(SearchQuery.window(SearchQuery.droppingKey(SearchQuery.versePreview(place.text).text)))))
        .role(WSTokens.Role.subhead)
        .italic()
        .foregroundStyle(WSTokens.Color.ink2)
    case .document:
      Text(marked(SearchQuery.window(place.text)))
        .font(Font(Book.text()))
        .foregroundStyle(WSTokens.Color.ink1)
    default:
      Text(marked(SearchQuery.window(place.text)))
        .role(WSTokens.Role.body)
        .foregroundStyle(WSTokens.Color.ink1)
    }
  }

  /// What the one link says: the point it opens, where the place names one (a page of a
  /// newsletter or a book, a minute), else where it opens the passage (`RESULT_ACTIONS`). The
  /// introduction and the appendices are read as text in the app, so a page their PDF gave the
  /// passage names nothing there.
  private func action(_ place: RankedPlace) -> String {
    let locator = place.locator.trimmingCharacters(in: .whitespaces)
    let paged = hit.kind == .issue || hit.kind == .book
    if paged, let page = locator.wholeMatch(of: /(?i)page\s+(\S+)/) { return String(localized: "Open page \(String(page.1))") }
    switch hit.kind {
    // A verse's key stands at the card's head already; the link says where it opens.
    case .verse, .footnote: return String(localized: "Open in sura")
    case .document: return place.at.kind == "introduction" ? String(localized: "Open in Introduction") : String(localized: "Open in Appendix")
    case .recording: return locator.isEmpty ? String(localized: "Play recording") : String(localized: "Play at \(locator)")
    case .issue: return String(localized: "Open in newsletter")
    case .book: return String(localized: "Open in book")
    case .post: return String(localized: "Open article")
    }
  }
}

/// What the search is doing, one line beneath the query (the site's `Status`): how the query
/// was read, the search under way with the star, the overview being written; then how it ended,
/// ticked ("Searched"), or crossed in the danger ink ("Found nothing in the Quran", "Search is
/// unavailable right now"). Each change fades in rather than swapping in place.
struct StatusRow: View {
  enum Stage: Equatable { case reading, searching, slow, writing, done, nothing, failed }
  let stage: Stage
  let words: String

  private var busy: Bool { [.reading, .searching, .slow, .writing].contains(stage) }
  private var crossed: Bool { stage == .nothing || stage == .failed }

  var body: some View {
    // The glyph and the words on one center line, the glyph in a box the star's size so the
    // words never shift as the stage changes.
    HStack(alignment: .center, spacing: WSTokens.Space.xs) {
      Group {
        if busy {
          ThinkingStar(label: "Searching")
        } else if crossed {
          Image(systemName: "xmark").font(.footnote.weight(.semibold)).foregroundStyle(WSTokens.Color.danger)
        } else {
          Image(systemName: "checkmark").font(.footnote.weight(.semibold)).foregroundStyle(WSTokens.Color.ink3)
        }
      }
      .frame(width: WSTokens.Icon.md, height: WSTokens.Icon.md)
      Text(words)
        .role(WSTokens.Role.subhead, weight: crossed ? .semibold : nil)
        .foregroundStyle(crossed ? WSTokens.Color.danger : WSTokens.Color.ink2)
    }
    .id(stage)
    .transition(.opacity.combined(with: .offset(y: WSTokens.Motion.rise)))
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.updatesFrequently)
  }
}

/// A search under way, as the site's `SearchingPlaces` shows it: the row of filters at once, each
/// place being searched a chip pulsing in turn, a wave across the row; once the search is in
/// (`landed`), each settles to what its filter will say (Best matches its count, a body its
/// magnifier), so the row the results bring is the one already standing. Still where motion is
/// reduced. The stages are said to VoiceOver by the status, not by this.
struct SearchingPlaces: View {
  struct Place: Identifiable {
    let id: String
    let label: String
    var count: Int?
    var opens = false
  }

  let places: [Place]
  let landed: Bool
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.pageMargin) private var margin

  /// One beat of the pulse, and how far behind its neighbor each chip runs.
  private static let beat = WSTokens.Motion.settle * 4
  private static let lag = WSTokens.Motion.fast

  var body: some View {
    TimelineView(.animation(paused: landed || still)) { time in
      let now = time.date.timeIntervalSinceReferenceDate
      ScrollView(.horizontal) {
        HStack(spacing: WSTokens.Space.xs) {
          ForEach(Array(places.enumerated()), id: \.element.id) { index, place in
            Button {} label: {
              HStack(spacing: WSTokens.Space.xs) {
                Text(place.label)
                if landed, let count = place.count { Text("\(count)").monospacedDigit().opacity(0.7) }
                if place.opens { Image(systemName: "magnifyingglass").imageScale(.small) }
              }
            }
            .chip(selected: false)
            .opacity(landed || still ? 1 : Self.pulse(now, index))
          }
        }
        .padding(.horizontal, margin)
        .padding(.vertical, WSTokens.Space.xs)
      }
      .scrollIndicators(.hidden)
      .bareScrollEdges()
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: places.map(\.id))
  }

  /// A chip's light at `now`: from the disabled tone up to whole and back, each a step behind the
  /// one before it.
  private static func pulse(_ now: Double, _ index: Int) -> Double {
    let phase = (now - Double(index) * lag) / beat * 2 * .pi
    return 0.4 + 0.6 * (0.5 + 0.5 * cos(phase))
  }
}

/// Three results' shapes while a search runs, a light passing over them, which the results take
/// the place of, as the site's search draws them: each a name and two lines of words, each a share
/// shorter than the room. Still where motion is reduced.
struct ResultShapes: View {
  @Environment(\.accessibilityReduceMotion) private var still

  private static let lines: [[CGFloat]] = [[0.5, 1, 0.83], [0.4, 1, 0.75], [0.6, 0.92, 0.66]]
  /// How long the light takes to cross.
  private static let sweep = WSTokens.Motion.settle * 5

  var body: some View {
    TimelineView(.animation(paused: still)) { time in
      let at = still ? 0.5 : time.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: Self.sweep) / Self.sweep
      VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
        ForEach(Self.lines.indices, id: \.self) { row in
          VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
            ForEach(Self.lines[row].indices, id: \.self) { line in
              bar(share: Self.lines[row][line], height: line == 0 ? WSTokens.Icon.md : WSTokens.Icon.sm, at: at)
            }
          }
        }
      }
    }
    .accessibilityHidden(true)
  }

  /// One line, its share of the width, the light at `at` (0 to 1) across it.
  private func bar(share: CGFloat, height: CGFloat, at: Double) -> some View {
    GeometryReader { box in
      RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous)
        .fill(LinearGradient(
          colors: [WSTokens.Color.fill, WSTokens.Color.fill.opacity(0.5), WSTokens.Color.fill],
          startPoint: UnitPoint(x: at * 3 - 2, y: 0.5),
          endPoint: UnitPoint(x: at * 3 - 1, y: 0.5)
        ))
        .frame(width: box.size.width * share)
    }
    .frame(height: height)
  }
}

/// A search that found nothing, as a state rather than a line (the site's `NoMatches`): the
/// glyph, what was searched and where, then the ways on as buttons, the one that leads first:
/// SubmissionAI asked the same words, or, while AI is off, the way to turn it on; the whole Quran,
/// when the search was narrowed to a sura, else everything, when it was narrowed to a section.
/// Beneath, each word on its own, or for one word a search or two the scope is known to answer,
/// as chips under their name. Centered, as every empty state is.
struct WaysOn: View {
  let query: String
  let scope: String
  /// The sura the search was narrowed to, if it was.
  var sura: Int? = nil
  /// Whether SubmissionAI may be asked; else the leading way turns it on.
  let aiAllowed: Bool
  let everything: () -> Void
  /// Leaves the sura for the whole Quran.
  var wholeQuran: () -> Void = {}
  let ask: () -> Void
  let turnOnAI: () -> Void
  let search: (String) -> Void

  /// The query's words, each once, the short ones left out.
  private var words: [String] {
    var words: [String] = []
    for word in typed.split(whereSeparator: \.isWhitespace).map(String.init) where word.count > 1 && !words.contains(word) {
      words.append(word)
    }
    return words
  }

  private var typed: String { query.trimmingCharacters(in: .whitespaces).lowercased() }
  private var narrowed: Bool { scope != Scope.everything.id }

  /// What was searched, and where, when the search was narrowed.
  private var heading: String {
    if let sura { return String(localized: "No matches for \u{201C}\(query)\u{201D} in Sura \(sura)") }
    return narrowed ? String(localized: "No matches for \u{201C}\(query)\u{201D} \(SearchQuery.place(of: scope))") : String(localized: "No matches for \u{201C}\(query)\u{201D}")
  }

  var body: some View {
    let words = words
    let tries = words.count > 1
      ? Array(words.prefix(3))
      : Array(SearchQuery.examples(for: scope).filter { !$0.contains(where: \.isNumber) && $0.lowercased() != typed }.prefix(2))
    VStack(spacing: WSTokens.Space.lg) {
      VStack(spacing: WSTokens.Space.sm) {
        Image(systemName: "magnifyingglass")
          .font(.title)
          .foregroundStyle(WSTokens.Color.ink3)
          .accessibilityHidden(true)
        Text(heading)
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
          .multilineTextAlignment(.center)
      }
      VStack(spacing: WSTokens.Space.sm) {
        if aiAllowed {
          Button(action: ask) { Label("Ask SubmissionAI", systemImage: "sparkles") }
            .primaryAction(size: .small)
        } else {
          Button(action: turnOnAI) { Label("Enable AI", systemImage: "sparkles") }
            .primaryAction(size: .small)
        }
        if sura != nil {
          Button(action: wholeQuran) { Label("Search the whole Quran", systemImage: "magnifyingglass") }
            .glassAction(size: .small)
        } else if narrowed {
          Button(action: everything) { Label("Search everything", systemImage: "magnifyingglass") }
            .glassAction(size: .small)
        }
      }
      if !tries.isEmpty {
        VStack(spacing: WSTokens.Space.xs) {
          Text(words.count > 1 ? "One word at a time" : "Or try")
            .role(WSTokens.Role.label)
            .foregroundStyle(WSTokens.Color.ink1)
          FlowLayout(spacing: WSTokens.Space.xs, lineSpacing: WSTokens.Space.xs, centered: true) {
            ForEach(tries, id: \.self) { word in
              Button(word) { search(word) }.chip(selected: false)
            }
          }
        }
      }
    }
    .frame(maxWidth: .infinity)
    .padding(.vertical, WSTokens.Space.xl)
  }
}

/// SubmissionAI's overview of the query, on the page over every set as an answer's text stands:
/// "AI overview", the whole of the text, its sources as rails of the smallest chips that reach
/// the screen's edges (a verse's opening its sheet). It settles in, fading and rising, rather
/// than appearing whole.
struct OverviewSection: View {
  @Environment(\.pageMargin) private var margin
  let overview: Overview
  /// Headed "AI overview", as a search's; a topic's account stands under its part's name alone.
  var labeled = true
  let open: (VerseKey) -> Void
  let openDocument: (Route) -> Void
  /// The way on to the chat opened on this overview as its first answer, as the site's Ask a
  /// follow-up; a topic's account, which is not a search, offers none.
  var followUp: (() -> Void)? = nil
  @State private var shown = false

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: WSTokens.Space.md) {
        if labeled {
          HStack(spacing: WSTokens.Space.xs) {
            Image(systemName: "sparkles").font(.caption).foregroundStyle(WSTokens.Color.ink3)
            Text("AI overview").role(WSTokens.Role.labelSm).foregroundStyle(WSTokens.Color.ink2)
          }
          .accessibilityAddTraits(.isHeader)
        }
        // As blocks, so an account's sections stand under their headings as the site's do. A
        // search's overview in the lead's role, as the Daily deck's answers read: the verses' read
        // as large as the verses under it, and an overview is the answer's prose, not scripture. A
        // topic's account is a long read, at the lead's size in the regular weight, as the Daily
        // study reads.
        AiBlocks(
          blocks: AiBlockText.set(overview.text ?? "", sources: overview.sources ?? []),
          role: WSTokens.Role.lead,
          weight: labeled ? nil : .regular
        )
          .textSelection(.enabled)
          .modifier(CitationLinks(openVerse: open, openDocument: openDocument))
        AiSourceRows(sources: overview.sources ?? [], bleed: margin, openVerse: open, openDocument: openDocument)
        if let followUp {
          Button(action: followUp) {
            Label("Ask a follow-up", systemImage: "sparkles")
          }
          .glassAction(size: .small)
        }
      }
      // On the page, as an answer's text stands (docs/Rules/ios.md), not on a card of its own.
      .opacity(shown ? 1 : 0)
      .offset(y: shown ? 0 : WSTokens.Motion.rise * 2)
      .onAppear { withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.turn)) { shown = true } }
      .listRowSeparator(.hidden)
      .listRowBackground(WSTokens.Color.page)
      .listRowInsets(EdgeInsets(top: WSTokens.Space.sm, leading: margin, bottom: WSTokens.Space.sm, trailing: margin))
    }
  }
}

/// What stands before a search, as Apple Music's search tab holds it: what was looked at and
/// searched lately first, as they are what a reader comes back for, a section's room above it;
/// then under an idle field, what the book teaches by subject as one grid under Explore
/// (`ExploreGrid`), the same room above it; then a few to try in
/// the scope, with the way to ask.
struct BeforeSearch: View {
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  @Environment(\.isSearching) private var isSearching
  @Environment(\.dismissSearch) private var dismissSearch
  @Environment(\.pageMargin) private var margin
  @Environment(\.colorScheme) private var scheme
  @Binding var scope: String
  /// A screen to open once Search's field has closed (`leave`).
  @State private var leaving: (() -> Void)?
  /// The account's latest chats, offered under the way to ask; none for a guest.
  @State private var chats: [Conversations.Row] = []
  /// When the chats or history's latest landed after a wait, so they come in rather than appear.
  @State private var arrival: Arrival?
  /// Where a search runs, as the rows say it: "Everything", "In Archives".
  let scopeLabel: String
  /// Runs a search for the words, as a row pressed does.
  let run: (String) -> Void
  let ask: () -> Void
  /// Opens History on everything in it, gathered by day.
  let moreRecents: () -> Void
  private let history = History.shared

  private var everything: Bool { scope == Scope.everything.id }

  /// Opens another screen on Search's stack, closing Search's field first where it is active.
  /// These rows stand under the active field too, and a screen pushed over it left the field
  /// active beneath for as long as the app ran: History, with its own field and its filters pinned
  /// under it, then drew the filters' band empty on every visit from Search until a relaunch.
  private func leave(_ open: @escaping () -> Void) {
    guard isSearching else { return open() }
    leaving = open
    dismissSearch()
  }

  var body: some View {
    Group {
      askCard
      recent
      bookmarks
      communitiesCard
    }
    .arrival(arrival)
    // History read from the account after the tab was drawn: its latest come in.
    .onChange(of: RecentShelf.latest(history).isEmpty) { _, empty in if !empty { arrival = Arrival() } }
    // The screen asked for opens once the field has closed, so it is never pushed over it.
    .onChange(of: isSearching) { _, searching in
      guard !searching, let open = leaving else { return }
      leaving = nil
      open()
    }
    // Whatever the scope, so the subjects stand under every idle field.
    if !isSearching {
      Section {
        ExploreGrid()
          .listRowInsets(EdgeInsets(top: Self.between, leading: 0, bottom: WSTokens.Space.md, trailing: 0))
          .listRowSeparator(.hidden)
          .listRowBackground(WSTokens.Color.page)
      }
    }
    tries
  }

  /// The way to ask rather than search, first in the tab, for someone who came to talk: SubmissionAI
  /// on its backdrop, as the chat opens on it, its sparkle and its name, opening the chat to type.
  private var askCard: some View {
    Section {
      Button { leave(ask) } label: {
        WayCard(symbol: "sparkles", title: String(localized: "Ask SubmissionAI")) {
          Backdrop(prominence: scheme == .light ? 3 : 2.5, fade: false)
        }
      }
      .cardLink()
      .accessibilityLabel("Ask SubmissionAI")
      .listRowInsets(EdgeInsets(top: WSTokens.Space.xs, leading: margin, bottom: WSTokens.Space.xs, trailing: margin))
      .listRowSeparator(.hidden)
      .listRowBackground(Color.clear)
      // Read again each time the tab is shown, so a chat just had leads the row.
      .task(id: session.user?.id) {
        let latest = session.user == nil ? [] : Array(((try? await Conversations.list()) ?? []).prefix(Self.chatsShown))
        // Chats that come after the tab was drawn rise in, their row opening beneath the card as
        // they do rather than in one frame; a list already held is left as it is.
        if chats.isEmpty, !latest.isEmpty { arrival = Arrival() }
        withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { chats = latest }
      }
      if !chats.isEmpty {
        ChatPills(chats: chats)
          .arrives()
          .listRowInsets(EdgeInsets())
          .listRowSeparator(.hidden)
          .listRowBackground(Color.clear)
      }
    }
  }

  /// How many of the latest chats the row offers.
  private static let chatsShown = 8

  /// The newest bookmarks after Recent, set as it is (`BookmarksShelf`), the name the way to every
  /// bookmark. A card's screen opens once Search's field has closed (`leave`).
  @ViewBuilder private var bookmarks: some View {
    if !BookmarksShelf.latest(LocalStore.shared).isEmpty {
      Section {
        BookmarksShelf(open: leave)
          .arrives()
          .listRowInsets(EdgeInsets(top: Self.between, leading: 0, bottom: 0, trailing: 0))
          .listRowSeparator(.hidden)
          .listRowBackground(WSTokens.Color.page)
      }
    }
  }

  /// The way to the communities, after the bookmarks and above Explore, set as the way to ask is
  /// (`WayCard`): its people's glyph and its name on the meridians, the globe the site's
  /// community pages stand on, opening Communities.
  private var communitiesCard: some View {
    Section {
      Button { leave { router.show(.communities) } } label: {
        WayCard(symbol: "person.3", title: String(localized: "Communities")) {
          GlobeBackdrop(prominence: scheme == .light ? 2 : 1.5, formed: true)
        }
      }
      .cardLink()
      .accessibilityLabel("Communities")
      .listRowInsets(EdgeInsets(top: Self.between, leading: margin, bottom: 0, trailing: margin))
      .listRowSeparator(.hidden)
      .listRowBackground(Color.clear)
    }
  }

  /// The room between one of the home's sections and the next, alike for each.
  private static let between = WSTokens.Space.lg

  /// What was looked at and searched lately, as Explore has it (`RecentShelf`): a row of cards
  /// under its name, the name the way to History on All. A card's screen opens once Search's
  /// field has closed (`leave`).
  @ViewBuilder private var recent: some View {
    if !RecentShelf.latest(history).isEmpty {
      Section {
        RecentShelf(open: leave, search: run, more: moreRecents)
          .arrives()
          // The home's room between sections above, as each section after it has.
          .listRowInsets(EdgeInsets(top: Self.between, leading: 0, bottom: 0, trailing: 0))
          .listRowSeparator(.hidden)
          .listRowBackground(WSTokens.Color.page)
      }
    }
  }

  /// A few to try in the scope, then the way to ask.
  @ViewBuilder private var tries: some View {
    TitledSection {
      SectionTitle(text: String(localized: "Try"))
    } rows: {
      ForEach(SearchQuery.examples(for: scope), id: \.self) { example in
        SuggestionRow(suggestion: .search(example), scopeLabel: scopeLabel) { run(example) }
      }
    }
  }
}

/// The latest chats as small pills, after Chats (the whole list), each picking its chat up where
/// it was left: one row, which scrolls sideways and fades at its trailing edge only where it runs
/// past the screen, as a row of chips does. Under the way to ask, in Search.
struct ChatPills: View {
  let chats: [Conversations.Row]
  @Environment(Router.self) private var router
  @Environment(\.pageMargin) private var margin

  /// How far the row fades at its trailing edge where it runs past the screen.
  private static let fade = WSTokens.Space.lg

  var body: some View {
    ViewThatFits(in: .horizontal) {
      pills.padding(.horizontal, margin).frame(maxWidth: .infinity, alignment: .leading)
      ScrollView(.horizontal) {
        pills
          .padding(.leading, margin)
          // Past the fade, so the last pill comes clear of it at the row's end.
          .padding(.trailing, Self.fade)
      }
      .scrollIndicators(.hidden)
      .bareScrollEdges()
      .mask {
        HStack(spacing: 0) {
          Rectangle()
          LinearGradient(colors: [.black, .clear], startPoint: .leading, endPoint: .trailing)
            .frame(width: Self.fade)
        }
      }
    }
    .padding(.vertical, WSTokens.Space.xs)
    .accessibilityElement(children: .contain)
    .accessibilityLabel("Recent chats")
  }

  /// Each pill at its own width, never cut short: squeezed, the row would always seem to fit, and
  /// the scroll it takes when it runs past the screen would never be chosen.
  private var pills: some View {
    HStack(spacing: WSTokens.Space.xs) {
      // Every chat first, the way to Chats, its chevron saying it opens the whole list.
      Button { router.show(.conversations) } label: {
        HStack(spacing: WSTokens.Space.xs) {
          Image(systemName: "bubble.left")
          Text("Chats")
          Image(systemName: "chevron.right").imageScale(.small)
        }
      }
      .glassAction(size: .small)
      .accessibilityLabel("Chats")
      // Built as Chats is, an icon and words in a row: a Label sets its icon larger and further
      // off, which drew each chat's pill a size up from the one beside it.
      ForEach(chats) { chat in
        Button { router.show(.chat(conversation: chat.id)) } label: {
          // In the second ink, a step quieter than Chats before them, so the way to every chat
          // reads apart from the chats it holds.
          HStack(spacing: WSTokens.Space.xs) {
            Image(systemName: "bubble.left")
            Text(Self.title(chat.title)).lineLimit(1)
          }
          .foregroundStyle(WSTokens.Color.ink2)
        }
        .glassAction(size: .small)
        .accessibilityLabel(Self.title(chat.title))
      }
    }
    .fixedSize(horizontal: true, vertical: false)
  }

  /// A chat's title as its pill says it: a long one cut at a word near 32 characters, so one chat
  /// never fills the row.
  static func title(_ title: String, limit: Int = 32) -> String {
    let words = title.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !words.isEmpty else { return String(localized: "Untitled chat") }
    guard words.count > limit else { return words }
    let cut = words.prefix(limit)
    let atWord = cut.lastIndex(of: " ").map { cut[..<$0] } ?? cut
    return atWord.trimmingCharacters(in: .whitespacesAndNewlines) + "\u{2026}"
  }
}

/// One of Search's ways elsewhere, a card the width of the page (Ask SubmissionAI, Communities): its
/// glyph in the accent and its name in the heading's size over the room's own backdrop, the chevron
/// at the trailing end. In light the card stands on the accent's wash, the backdrop held strong,
/// since a pale backdrop this small read as nothing on white; in dark on the page's own black, so
/// the light glows rather than sitting under a gray film, as the card's fill had left it.
struct WayCard<Ground: View>: View {
  let symbol: String
  let title: String
  @ViewBuilder var ground: Ground
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    HStack(spacing: WSTokens.Space.sm) {
      Image(systemName: symbol).role(WSTokens.Role.heading).foregroundStyle(WSTokens.Color.accent)
      Text(title).role(WSTokens.Role.heading).foregroundStyle(WSTokens.Color.ink1)
      Spacer(minLength: 0)
      Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(WSTokens.Color.ink3)
    }
    .padding(.horizontal, WSTokens.Space.md)
    .frame(maxWidth: .infinity, minHeight: WSTokens.Space.hit * 2, alignment: .leading)
    .background { DrawnGround { ground } }
    .clipShape(shape)
    .overlay(shape.strokeBorder(WSTokens.Color.hairline1, lineWidth: WSTokens.hairline / 2))
    .contentShape(shape)
  }
}

/// The ground of a card a drawing lights (`WayCard`, Explore's foot): the card washed with the
/// accent in light, where the drawing's color reads strong on it, and the page's black in dark,
/// where its glow does; the card's hairline gives it its edge on the dark page.
struct DrawnGround<Drawing: View>: View {
  @ViewBuilder var drawing: Drawing
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    ZStack {
      if scheme == .light {
        WSTokens.Color.card
        WSTokens.Color.accentWash
      } else {
        WSTokens.Color.page
      }
      drawing
    }
  }
}
