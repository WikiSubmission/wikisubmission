import ImageIO
import SwiftUI
import UIKit
import WSTokens

/// The painted covers (docs/Design/COVERS.md), the web's own files in `packages/ui/assets/covers`,
/// bundled as the app's `covers` folder. Each is decoded downsampled to the size it is shown at,
/// away from the main thread, and kept, so a grid of 114 stays light.
@MainActor
enum Covers {
  private static let kept = NSCache<NSString, UIImage>()

  /// The bundled file for a visual, such as `sura-2`, `appendix-19` or `introduction`; nil where
  /// none has been made.
  static func url(_ visual: String) -> URL? {
    Bundle.main.url(forResource: "cover-\(visual)-1200x1600", withExtension: "webp", subdirectory: "covers")
  }

  static func has(_ visual: String) -> Bool { url(visual) != nil }
  static func has(_ family: String, _ id: Int) -> Bool { has("\(family)-\(id)") }

  /// The cover at `pixels` on its long side, decoded once and kept.
  static func image(_ family: String, _ id: Int, pixels: Int) async -> UIImage? {
    await image("\(family)-\(id)", pixels: pixels)
  }

  static func image(_ visual: String, pixels: Int) async -> UIImage? {
    let key = "\(visual)-\(pixels)" as NSString
    if let hit = kept.object(forKey: key) { return hit }
    guard let url = url(visual) else { return nil }
    let image = await Task.detached(priority: .userInitiated) { () -> UIImage? in
      guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
      let options: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceThumbnailMaxPixelSize: pixels,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceShouldCacheImmediately: true,
      ]
      guard let thumbnail = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
      return UIImage(cgImage: thumbnail)
    }.value
    if let image { kept.setObject(image, forKey: key) }
    return image
  }
}

/// A poster, as the site draws one (`CoverLink`) and a row of Apple TV's titles stands: the
/// visual's cover filling a portrait card at the card radius, darkened at its head and foot; its
/// title at the top leading corner, up to four lines, with a line beneath, and
/// its figure large at the bottom trailing corner. Until its cover loads, its tone; where none has
/// been made, its tile's tone and geometry (`TileBackdrop`), so a cover added later changes
/// nothing else.
struct Poster: View {
  /// The cover's visual: `sura-2`, `appendix-19`, `introduction`.
  let visual: String
  let tone: Color
  let title: String
  var subtitle: String?
  var figure: String?
  /// A line at the foot in place of a figure, as the site's `foot`: why to read it, on the Learn
  /// sheet's Read on row.
  var foot: String?
  let label: Text
  /// The tile's pattern and its corner, until a painting is made: a sura's rays, mirrored.
  var pattern: TilePattern = .rays
  var flip = true
  /// How many lines the title may take: four, or five for the appendices' longer titles.
  var titleLines = 4
  /// The card's proportion: the cover's own, or a sura's a little shorter (`Aspect.chapter`), so a
  /// row of them fits a phone better; the painting keeps its shape and the card crops it.
  var aspect: CGFloat = WSTokens.Aspect.cover
  @State private var image: UIImage?

  /// A painting is on its way: the card is the plain fill, its words coming in with the painting.
  private var waiting: Bool { Covers.has(visual) && image == nil }

  var body: some View {
    // Until a painting has loaded, the plain system fill with no shade and no words, as a poster
    // waits on Apple TV; a tile standing in for a painting not yet made keeps its tone and words.
    (Covers.has(visual) ? WSTokens.Color.fill : tone)
      .aspectRatio(aspect, contentMode: .fit)
      .overlay {
        if let image {
          Image(uiImage: image).resizable().scaledToFill().transition(.opacity)
        } else if !Covers.has(visual) {
          TileBackdrop(tone: tone, pattern: pattern, flip: flip)
        }
      }
      // A painting is darkened at its head and foot so the words read on it, once it has come; the
      // fill waiting for it and a tile's tone need nothing.
      .overlay {
        if image != nil {
          LinearGradient(
            stops: [
              .init(color: .black.opacity(0.7), location: 0),
              .init(color: .clear, location: 0.4),
              .init(color: .clear, location: 0.65),
              .init(color: .black.opacity(0.6), location: 1),
            ],
            startPoint: .top,
            endPoint: .bottom
          )
        }
      }
      .overlay(alignment: .topLeading) {
        VStack(alignment: .leading, spacing: 2) {
          Text(title)
            .role(WSTokens.Role.heading)
            .lineLimit(titleLines)
          // The card's white is its only ink, so its second is the white held back.
          if let subtitle {
            Text(subtitle)
              .role(WSTokens.Role.subhead)
              .opacity(0.78)
              .lineLimit(1)
          }
        }
        .padding(WSTokens.Space.md)
        .opacity(waiting ? 0 : 1)
      }
      .overlay(alignment: .bottomLeading) {
        if let foot {
          Text(foot)
            .role(WSTokens.Role.subhead)
            .lineLimit(3)
            .padding(WSTokens.Space.md)
            .opacity(waiting ? 0 : 1)
        }
      }
      .overlay(alignment: .bottomTrailing) {
        if foot == nil, let figure {
          Text(figure)
            .role(WSTokens.Role.numeral)
            .monospacedDigit()
            .lineLimit(1)
            .padding(WSTokens.Space.md)
            .opacity(waiting ? 0 : 1)
        }
      }
      .foregroundStyle(WSTokens.Color.accentInk)
      .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
      .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
      .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: image != nil)
      // Large enough for the widest a card stands (a phone's rail at three times), no larger.
      .task(id: visual) { image = await Covers.image(visual, pixels: 900) }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(label)
      .accessibilityAddTraits(.isButton)
  }
}

/// A cover at a row's size, as the site's `Row` takes its `artwork`: the painting cropped to its
/// middle in a 44 square at the control radius, inside its rim (`artworkEdge`), so a list keeps
/// the posters' look at a row's height. Until it loads, the plain fill; where none has been made,
/// its tile's tone and pattern. On the book's shelves (`BookShelfRow`) its `number` stands over
/// the lower trailing corner on a shade, as the site's `artworkNumber`.
/// The row names it, so it says nothing to VoiceOver.
struct CoverThumb: View {
  /// The cover's visual: `sura-2`, `appendix-19`, `introduction`.
  let visual: String
  let tone: Color
  var pattern: TilePattern = .rays
  var flip = true
  var size: CGFloat = WSTokens.Space.hit
  var number: Int?
  @State private var image: UIImage?

  var body: some View {
    (Covers.has(visual) ? WSTokens.Color.fill : tone)
      .overlay {
        if let image {
          Image(uiImage: image).resizable().scaledToFill().transition(.opacity)
        } else if !Covers.has(visual) {
          TileBackdrop(tone: tone, pattern: pattern, flip: flip)
        }
      }
      .overlay {
        if let number {
          Text("\(number)")
            .role(WSTokens.Role.label, weight: .bold).monospacedDigit()
            .foregroundStyle(WSTokens.Color.accentInk)
            .padding(.horizontal, WSTokens.Space.xs)
            .padding(.bottom, WSTokens.Space.xs / 2)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
            // The site's `.artwork-number` shade: only the corner the figure stands in, so the
            // painting reads whole and the figure reads on a light one.
            .background(
              GeometryReader { box in
                RadialGradient(
                  stops: [
                    .init(color: .black.opacity(0.78), location: 0),
                    .init(color: .black.opacity(0.45), location: 0.38),
                    .init(color: .clear, location: 0.68),
                  ],
                  center: .bottomTrailing, startRadius: 0,
                  endRadius: hypot(box.size.width, box.size.height)
                )
              }
            )
        }
      }
      .frame(width: size, height: size)
      .artworkEdge(radius: WSTokens.Radius.control)
      .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: image != nil)
      // Three times the square, for the sharpest screen.
      .task(id: visual) { image = await Covers.image(visual, pixels: 160) }
      .accessibilityHidden(true)
  }
}

extension CoverThumb {
  /// A sura's painting at a row's size.
  init(chapter: Int, size: CGFloat = WSTokens.Space.hit, number: Int? = nil) {
    self.init(visual: "sura-\(chapter)", tone: ChapterTile.tone(chapter), size: size, number: number)
  }

  /// The introduction's or an appendix's, on appendix 4's waves in a tone by its number until it
  /// is made (the introduction plum), as the site draws them (`DOCUMENT_TILE`).
  init(document: BookDocument, size: CGFloat = WSTokens.Space.hit, number: Int? = nil) {
    self.init(
      visual: document.key,
      tone: document.appendixNumber.map(ChapterTile.tone) ?? WSTokens.Color.tilePlum,
      pattern: .waves, flip: false, size: size, number: number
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

/// The introduction and the appendices as wide cards in two rows, read in order along the first
/// row and then the second, so the next number is always beside the last: each its painting with
/// its title and number on it, whole, then its opening words, so a reader sees what it argues
/// before opening it.
struct DocumentCards: View {
  let documents: [BookDocument]
  @Environment(Router.self) private var router

  var body: some View {
    RowShelf(items: documents, rows: 2, size: .cards, cards: true, across: true) { document in
      Button { router.show(document.route) } label: {
        DocumentCard(document: document)
      }
      .buttonStyle(.plain)
    }
  }
}

/// One document's card: its painting at the video aspect, on a shade at its foot the title in
/// `heading` and the number in `title` in the secondary ink, set in the dark appearance whatever
/// the screen's, so they read on the painting; under it the opening words in the third ink, two
/// lines at most, quieter than the title.
struct DocumentCard: View {
  let document: BookDocument
  @State private var image: UIImage?

  private var tone: Color { document.appendixNumber.map(ChapterTile.tone) ?? WSTokens.Color.tilePlum }

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      (Covers.has(document.key) ? WSTokens.Color.fill : tone)
        .overlay {
          if let image {
            Image(uiImage: image).resizable().scaledToFill().transition(.opacity)
          } else if !Covers.has(document.key) {
            TileBackdrop(tone: tone, pattern: .waves, flip: false)
          }
        }
        .overlay(alignment: .bottom) {
          HStack(alignment: .lastTextBaseline, spacing: WSTokens.Space.sm) {
            Text(document.title)
              .role(WSTokens.Role.heading)
              .foregroundStyle(WSTokens.Color.ink1)
              .lineLimit(3)
              .frame(maxWidth: .infinity, alignment: .leading)
            if let number = document.appendixNumber {
              Text("\(number)")
                .role(WSTokens.Role.title).monospacedDigit()
                .foregroundStyle(WSTokens.Color.ink2)
            }
          }
          .padding(.horizontal, WSTokens.Space.md)
          .padding(.bottom, WSTokens.Space.sm)
          .padding(.top, WSTokens.Space.xl)
          // The site's `.artwork-shade`: the painting's foot darkened for the words on it.
          .background(
            LinearGradient(
              stops: [
                .init(color: .black.opacity(0.85), location: 0),
                .init(color: .black.opacity(0.58), location: 0.4),
                .init(color: .clear, location: 1),
              ],
              startPoint: .bottom, endPoint: .top
            )
          )
          .environment(\.colorScheme, .dark)
        }
        .aspectRatio(WSTokens.Aspect.video, contentMode: .fit)
        .artworkEdge(radius: WSTokens.Radius.card)
        .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: image != nil)
        .task(id: document.key) { image = await Covers.image(document.key, pixels: 900) }
      if let preview = document.preview, !preview.isEmpty {
        Text(preview)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
          .lineLimit(2)
          .fixedSize(horizontal: false, vertical: true)
      }
    }
    .frame(maxHeight: .infinity, alignment: .top)
    .contentShape(Rectangle())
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
/// each column a share of the width by `size`. With `across` they fill a row at a time instead,
/// the first row holding the first part of the order and the next row the rest.
/// Laid out whole (`even`): its titles wrap, so a lazy row measured only the columns it had drawn
/// and stood the shelf lower than its heading's gap.
struct RowShelf<Item: Identifiable, Row: View>: View {
  let items: [Item]
  var rows = 4
  var size: ShelfSize = .tiles
  /// Cards rather than rows: a column's cards stand apart, further than a card's words from its
  /// picture, so the words read as their own card's, where rows are padded to a row's height.
  var cards = false
  var across = false
  @ViewBuilder let row: (Item) -> Row

  var body: some View {
    let count = max(1, rows)
    // Across, column c holds the c-th item of each row, so every row reads on in order.
    let per = (items.count + count - 1) / count
    let columns: [[Item]] = across
      ? (0..<per).map { c in stride(from: c, to: items.count, by: per).map { items[$0] } }
      : stride(from: 0, to: items.count, by: count).map { Array(items[$0..<min($0 + count, items.count)]) }
    Shelf(size: size, even: true) {
      ForEach(columns.indices, id: \.self) { c in
        VStack(alignment: .leading, spacing: cards ? WSTokens.Space.md : 0) {
          ForEach(columns[c]) { item in
            row(item).padding(.vertical, cards ? 0 : WSTokens.Space.xs)
          }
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
