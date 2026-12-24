import SwiftUI
import UIKit
import WSTokens

extension CoverThumb {
  /// A sura's painting at a row's size.
  init(chapter: Int, size: CGFloat = WSTokens.Space.hit, number: Int? = nil) {
    self.init(visual: "sura-\(chapter)", tone: ChapterTile.tone(chapter), size: size, number: number)
  }

  /// The introduction's or an appendix's, on appendix 4's waves in a tone by its number until it
  /// is made (the introduction plum), as the site draws them (`DOCUMENT_TILE`).
  init(document: BookDocument, size: CGFloat = WSTokens.Space.hit, aspect: CGFloat = 1, number: Int? = nil) {
    self.init(
      visual: document.key,
      tone: document.appendixNumber.map(ChapterTile.tone) ?? WSTokens.Color.tilePlum,
      pattern: .waves, flip: false, size: size, aspect: aspect, number: number
    )
  }
}

/// Every sura as a row on the book's shelf (`BookShelfRow`), four to a column and the columns
/// scrolling sideways in order (1 to 4, then 5 to 8), as the site's shelf sets them. The posters
/// stand at the head of a sura's own page.
struct ChapterGrid: View {
  let chapters: [Chapter]
  @Environment(Router.self) private var router

  var body: some View {
    RowShelf(items: chapters, rows: 4, size: .tiles) { chapter in
      Button { router.show(.sura(chapter.chapterNumber)) } label: {
        BookShelfRow(title: chapter.title, meta: chapter.titleTransliterated) {
          CoverThumb(chapter: chapter.chapterNumber, number: chapter.chapterNumber)
        }
      }
      .buttonStyle(.plain)
      .shelfRowHover()
      .contextMenu { SuraMenu(chapter: chapter) }
    }
  }
}

/// The introduction and the appendices as wide, quiet cards in two rows, read down each column in
/// turn, the introduction over appendix 1, then 2 over 3, as the suras' columns read: each a card
/// of its words beside a small painting (`DocumentCard`), as the site's `DocumentShelf` sets them.
struct DocumentCards: View {
  let documents: [BookDocument]
  @Environment(Router.self) private var router

  var body: some View {
    RowShelf(items: documents, rows: 2, size: .cards, cards: true) { document in
      Button { router.show(document.route) } label: {
        DocumentCard(document: document)
      }
      .cardLink()
    }
  }
}

/// One document's card, on the card's glass: a small upright thumb of its painting with its number
/// on it, as a sura's row carries its own (`CoverThumb`), then its title in `label`, whole on two
/// lines at most, and its opening words in the third ink, two lines at most, quieter than the
/// title, so a reader sees what it argues before opening it. Every card keeps the room of two
/// lines of each, so a row's cards stand at one height whatever each says.
struct DocumentCard: View {
  let document: BookDocument

  var body: some View {
    HStack(alignment: .top, spacing: WSTokens.Space.sm) {
      CoverThumb(
        document: document, size: WSTokens.Space.hitLg, aspect: WSTokens.Aspect.cover,
        number: document.appendixNumber
      )
      ZStack(alignment: .topLeading) {
        // The tallest a card's words stand, kept beneath them, so every card is one height.
        VStack(spacing: WSTokens.Space.xs) {
          Text(verbatim: " ").role(WSTokens.Role.label).lineLimit(2, reservesSpace: true)
          Text(verbatim: " ").role(WSTokens.Role.subhead).lineLimit(2, reservesSpace: true)
        }
        .hidden()
        VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
          Text(document.title)
            .role(WSTokens.Role.label)
            .foregroundStyle(WSTokens.Color.ink1)
            .lineLimit(2)
            .multilineTextAlignment(.leading)
          if let preview = document.preview, !preview.isEmpty {
            Text(preview)
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink3)
              .lineLimit(2)
              .multilineTextAlignment(.leading)
          }
        }
      }
      .frame(maxWidth: .infinity, alignment: .topLeading)
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .topLeading)
    .cardSurface()
    .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
  }
}

/// A row on the book's shelves, as the site's `Row` with `artworkNumber`: the painting first, its
/// number on it, then the title in `label`, whole, and what is under it in `subhead`. One element
/// for VoiceOver, the number said from the painting's figure.
struct BookShelfRow<Thumb: View>: View {
  let title: String
  let meta: String?
  @ViewBuilder let thumb: Thumb

  var body: some View {
    HStack(spacing: WSTokens.Space.sm) {
      thumb
      VStack(alignment: .leading, spacing: 2) {
        Text(title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          .fixedSize(horizontal: false, vertical: true)
        if let meta, !meta.isEmpty {
          Text(meta).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3).lineLimit(1)
        }
      }
      Spacer(minLength: 0)
    }
    .padding(.horizontal, WSTokens.Space.xs)
    .padding(.vertical, WSTokens.Space.xs)
    .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous))
    .accessibilityElement(children: .combine)
  }
}

extension View {
  /// A pointer over a shelf's row (an iPad with a trackpad) lights it, as the site gives a
  /// pointed row a soft fill; touch is unchanged.
  func shelfRowHover() -> some View {
    contentShape(.hoverEffect, RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous))
      .hoverEffect(.highlight)
  }
}

/// Rows in columns that scroll sideways freely, a swipe stopping where it stops, filled a column
/// at a time in the order given, as the site's `Shelf` with `flow="column"`: `rows` to a column,
/// each column a share of the width by `size`.
/// Laid out whole (`even`): its titles wrap, so a lazy row measured only the columns it had drawn
/// and stood the shelf lower than its heading's gap.
struct RowShelf<Item: Identifiable, Row: View>: View {
  let items: [Item]
  var rows = 4
  var size: ShelfSize = .tiles
  /// Cards rather than rows: a column's cards stand a small gap apart, where rows stand flush,
  /// each padded to its own height (`BookShelfRow`, `TrackRow`). The shelf adds no padding of its
  /// own: laid over a row's, it stood the suras twice as far apart as the site's.
  var cards = false
  @ViewBuilder let row: (Item) -> Row

  var body: some View {
    let count = max(1, rows)
    let columns: [[Item]] = stride(from: 0, to: items.count, by: count).map {
      Array(items[$0..<min($0 + count, items.count)])
    }
    Shelf(size: size, even: true) {
      ForEach(columns.indices, id: \.self) { c in
        VStack(alignment: .leading, spacing: cards ? WSTokens.Space.sm : 0) {
          ForEach(columns[c]) { item in row(item) }
        }
        .shelfItem(size)
      }
    }
  }
}

/// The screen a cover at the head of a page is drawn against, read once from the page rather than
/// from its scroll: where the screen's top stands, how far the bars reach down it, and its size.
struct HeroSpace: Equatable {
  var top: CGFloat = 0
  var rise: CGFloat = 0
  var width: CGFloat = 0
  var height: CGFloat = 0
}

extension View {
  /// Reads the screen a cover's head is drawn against into `space`.
  func measuresHeroSpace(_ space: Binding<HeroSpace>) -> some View {
    background {
      Color.clear
        .ignoresSafeArea()
        .onGeometryChange(for: HeroSpace.self) { proxy in
          HeroSpace(top: proxy.frame(in: .global).minY, rise: proxy.safeAreaInsets.top, width: proxy.size.width, height: proxy.size.height)
        } action: { space.wrappedValue = $0 }
    }
  }

  /// The scroll's top edge effect hidden while a cover stands under the bar (iOS 26): it drew a
  /// line across the painting. It returns once the cover has gone, for the text that passes
  /// beneath the bar.
  @ViewBuilder
  func coverEdge(hidden: Bool) -> some View {
    if #available(iOS 26, *) {
      scrollEdgeEffectHidden(hidden, for: .top)
    } else {
      self
    }
  }
}

/// One of a list to choose from where a name stands: a sura, a document.
struct Choice: Identifiable {
  let id: String
  /// Its number in the third ink, or empty (the introduction).
  let number: String
  let name: String
}

/// A name as the door to its siblings: a tap opens them all as a short list where it stands
/// (`ChoiceList`), and one picked takes this one's place.
struct Chooser<Label: View>: View {
  let choices: [Choice]
  let current: String
  let choose: (String) -> Void
  @ViewBuilder var label: Label
  @State private var open = false

  var body: some View {
    Button { open = true } label: { label.contentShape(Rectangle()) }
      .buttonStyle(.plain)
      .popover(isPresented: $open) {
        ChoiceList(choices: choices, current: current) { id in
          open = false
          if id != current { choose(id) }
        }
      }
  }
}

/// Every choice as a menu of chapters lists them, in a short scrolling list over the page, opened
/// at the one open with those around it: the number in the third ink, the name, and a check on the
/// one open.
struct ChoiceList: View {
  let choices: [Choice]
  let current: String
  let choose: (String) -> Void

  var body: some View {
    ScrollViewReader { proxy in
      List {
        ForEach(choices) { row($0) }
      }
      .listStyle(.plain)
      .scrollContentBackground(.hidden)
      .onAppear { proxy.scrollTo(current, anchor: .center) }
    }
    .frame(width: 300, height: 420) // tokens-allow: a menu's width and some ten rows, as the system's own
    .presentationCompactAdaptation(.popover)
  }

  /// One choice's row.
  private func row(_ choice: Choice) -> some View {
    Button { choose(choice.id) } label: {
      HStack(spacing: WSTokens.Space.sm) {
        Text(choice.number)
          .role(WSTokens.Role.subhead).monospacedDigit()
          .foregroundStyle(WSTokens.Color.ink3)
          .frame(minWidth: WSTokens.Space.lg, alignment: .leading)
        Text(choice.name).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1).lineLimit(1)
        Spacer(minLength: WSTokens.Space.xs)
        if choice.id == current {
          Image(systemName: "checkmark").font(.body.weight(.semibold)).foregroundStyle(WSTokens.Color.ink1)
        }
      }
      // The whole row answers a tap, its blank middle too, as a menu's row does.
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .listRowBackground(Color.clear)
    .accessibilityAddTraits(choice.id == current ? .isSelected : [])
    .id(choice.id)
  }
}

/// The head of a page that opens on a cover, as Apple TV opens a title: the painting the width of
/// the screen, run up behind the bar whole to the screen's top, faded at its foot into black, and
/// the page named over the last of it: its name, the door to its siblings where there are any;
/// a line beneath in the second ink; then its facts in the third ink. Pulled down, the painting
/// stretches to meet the pull; scrolled, it moves with the page. On a
/// wide screen it keeps to the reading column, its sides whole, rather than stretched past
/// its pixels. Where no painting has been made yet, the visual's tile (its tone and geometry)
/// stands in its place, faded the same way, so a cover added later changes nothing else.
///
/// The head is dark whatever the appearance: the painting fades into black rather than washing
/// out into a white page, the name stands in the dark inks, and the bar above it is dark while it
/// stands under the bar. Below the facts the page takes its own appearance again.
struct CoverHead: View {
  /// The cover's visual: `sura-2`, `appendix-19`, `introduction`.
  let visual: String
  let tone: Color
  let space: HeroSpace
  /// Whether the name still stands on the screen, which the bar's title gives way to.
  @Binding var up: Bool
  let name: String
  var subtitle: String?
  var facts: String = ""
  var choices: [Choice] = []
  var current = ""
  var choose: (String) -> Void = { _ in }
  /// Whether the tile stands in for a painting not yet made. Without (a document), such a page
  /// opens on its words alone until its painting is made.
  var tile = true
  @State private var image: UIImage?
  @Environment(\.colorScheme) private var scheme

  /// Whether a painting, or the tile in its place, stands at the head.
  private var art: Bool { tile || Covers.has(visual) }

  /// The painting's width: the screen's, edge to edge on an iPad and a Mac as on a phone, so a wide
  /// window never shows the dark ground beside it.
  private var width: CGFloat { space.width }
  /// Its height: whole at its own shape where the screen allows, never past three fifths of it, so
  /// a wide window crops it rather than letting it run down the page.
  private var height: CGFloat {
    guard width > 0 else { return 0 }
    return min(width / WSTokens.Aspect.cover, space.height * 0.62)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      // The painting's room on the page: its height less the bar it runs up behind, less the
      // last of it, which the name stands over; without one, a breath under the bar.
      Color.clear.frame(height: art ? max(0, height - space.rise - WSTokens.Space.xl) : WSTokens.Space.lg)
      if choices.isEmpty {
        title.accessibilityAddTraits(.isHeader)
      } else {
        // The name is still the way to another sura, but bare: the chevron is the bar's, on the
        // small name that stands there once this one has scrolled under it (`SuraTitle`).
        Chooser(choices: choices, current: current, choose: choose) { title }
          .accessibilityLabel("\(name). Choose another")
          .accessibilityAddTraits(.isHeader)
      }
      if let subtitle {
        Text(subtitle)
          .role(WSTokens.Role.lead)
          .foregroundStyle(WSTokens.Color.ink2)
      }
      if !facts.isEmpty {
        Text(facts)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
          .accessibilityLabel(facts.replacingOccurrences(of: " · ", with: ", "))
      }
    }
    .padding(.bottom, art ? WSTokens.Space.lg : 0)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(alignment: .top) { if art { painting } }
    .background { if art { ground } }
    .environment(\.colorScheme, art ? .dark : scheme)
    .toolbarColorScheme(art && up ? .dark : nil, for: .navigationBar)
    // The bar's title waits until the name here has passed under the bar.
    .onGeometryChange(for: Bool.self) { [line = space.top + space.rise] proxy in
      proxy.frame(in: .global).maxY > line
    } action: { up = $0 }
    .onDisappear { up = false }
    .task(id: visual) { image = await Covers.image(visual, pixels: 1600) }
  }

  private var title: some View {
    Text(name)
      .role(WSTokens.Role.title)
      .foregroundStyle(WSTokens.Color.ink1)
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
  }

  /// The dark page under the head, the screen's width, and well past its top, so a pull that
  /// stretches the painting never shows the light page above it.
  private var ground: some View {
    WSTokens.Color.page
      .frame(width: max(space.width, width))
      .padding(.top, -(space.rise + space.height))
      .accessibilityHidden(true)
  }

  private var painting: some View {
    // Cropped a little above its middle where the screen cuts it short (an iPad), as the site's
    // is, so its subject keeps its head: three tenths of what is cut comes off the top.
    let cut = max(0, width / WSTokens.Aspect.cover - height)
    return ZStack {
      if let image {
        Image(uiImage: image).resizable().scaledToFill().offset(y: cut * 0.2).transition(.opacity)
      } else if !Covers.has(visual) {
        TileBackdrop(tone: tone, flip: true)
      }
    }
    .frame(width: width, height: height)
    .clipped()
    // Whole up to the screen's top, behind the bar, and faded at its foot into the dark ground.
    // Its sides stay whole.
    .mask {
      LinearGradient(
        stops: [
          .init(color: .black, location: 0),
          .init(color: .black, location: 0.55),
          .init(color: .black.opacity(0.45), location: 0.8),
          .init(color: .clear, location: 1),
        ],
        startPoint: .top,
        endPoint: .bottom
      )
    }
    // Pulled past its top, the painting grows up to meet the pull rather than leaving a gap. It
    // never moves otherwise: a slower scroll set it below the screen's top at rest.
    .visualEffect { [top = space.top, height = height] content, proxy in
      let pull = proxy.frame(in: .global).minY - top
      return content.scaleEffect(pull > 0 ? 1 + pull / max(height, 1) : 1, anchor: .bottom)
    }
    .padding(.top, -space.rise)
    .animation(.easeOut(duration: WSTokens.Motion.settle), value: image != nil)
    .accessibilityHidden(true)
  }
}

extension Chapter {
  /// "Sura 2 · 286 verses · Revealed 87th", as Apple TV lists a title's facts.
  var facts: String {
    var parts = ["Sura \(chapterNumber)", "\(verseCount) verses"]
    if let order = revelationOrder, let nth = Chapter.ordinal.string(from: order as NSNumber) {
      parts.append("Revealed \(nth)")
    }
    return parts.joined(separator: " · ")
  }

  private static let ordinal: NumberFormatter = {
    let f = NumberFormatter()
    f.locale = Locale(identifier: "en_US")
    f.numberStyle = .ordinal
    return f
  }()

  /// Every sura, to choose one from where a sura's name stands.
  @MainActor static var choices: [Choice] {
    (Catalog.shared.chapters.value ?? []).map { Choice(id: "\($0.chapterNumber)", number: "\($0.chapterNumber)", name: $0.title) }
  }
}
