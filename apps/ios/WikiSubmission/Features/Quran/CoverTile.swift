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

/// A sura as a poster (`Poster`): its name and transliteration, and its number, on a card a
/// little shorter than a cover (`Aspect.chapter`, 4:5), as the site's are.
struct CoverTile: View {
  let chapter: Chapter

  var body: some View {
    Poster(
      visual: "sura-\(chapter.chapterNumber)", tone: ChapterTile.tone(chapter.chapterNumber),
      title: chapter.title, subtitle: chapter.titleTransliterated, figure: "\(chapter.chapterNumber)",
      label: Text("Sura \(chapter.chapterNumber), \(chapter.title), \(chapter.titleTransliterated)"),
      aspect: WSTokens.Aspect.chapter
    )
  }
}

/// Every sura in three rows of thirty-eight (1 to 38, 39 to 76, 77 to 114), as the site sets
/// them, where one row of 114 ran on and on. In the app the three move as one, a single shelf
/// three posters deep, so a column reads down and the rows never fall out of step; the site lets
/// each row scroll on its own.
struct ChapterGrid: View {
  let chapters: [Chapter]
  @Environment(Router.self) private var router
  static let perRow = 38

  var body: some View {
    PosterRows(items: chapters, rows: chapters.count / Self.perRow) { chapter in
      Button { router.show(.sura(chapter.chapterNumber)) } label: { CoverTile(chapter: chapter) }
        .cardLink()
    }
  }
}

/// The introduction and the appendices in two rows, as the suras stand in three: filled a row at
/// a time, scrolling freely as one.
struct DocumentRows: View {
  let documents: [BookDocument]
  @Environment(Router.self) private var router

  var body: some View {
    PosterRows(items: documents, rows: 2) { document in
      Button { router.show(document.route) } label: { DocumentTile(document: document) }
        .cardLink()
    }
  }
}

/// How far a poster darkens at the trailing edge of its rows, in light.
private let posterShade = 0.4

/// Posters in a few rows that scroll sideways as one, filled a row at a time in the order given
/// (the first row the first share, the next the next), so a column reads down and the rows never
/// fall out of step. A swipe stops where it stops; no card catches it.
struct PosterRows<Item: Identifiable, Tile: View>: View {
  let items: [Item]
  let rows: Int
  @ViewBuilder let tile: (Item) -> Tile
  @Environment(\.pageMargin) private var margin
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    // Read here rather than in the transition, which runs apart from the view.
    let dim = scheme == .dark ? 0 : posterShade
    let perRow = max(1, Int((Double(items.count) / Double(max(1, rows))).rounded(.up)))
    let lines = stride(from: 0, to: items.count, by: perRow).map {
      Array(items[$0..<min($0 + perRow, items.count)])
    }
    ScrollView(.horizontal) {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        ForEach(lines.indices, id: \.self) { r in
          LazyHStack(alignment: .top, spacing: ShelfSize.covers.spacing) {
            ForEach(lines[r]) { item in
              tile(item)
                // In light a poster darkens as it comes in at the trailing edge, clear once wholly
                // in view; one leaving at the leading edge is left as it is.
                .scrollTransition(.interactive, axis: .horizontal) { content, phase in
                  content.brightness(-dim * max(0, phase.value))
                }
                .shelfItem(.covers)
            }
          }
        }
      }
    }
    .contentMargins(.horizontal, margin, for: .scrollContent)
    .scrollIndicators(.hidden)
    .scrollClipDisabled()
    // The rows shade at the trailing edge, where more stand off the screen. In dark the rows fade
    // into the dark page; in light each poster darkens as it comes in there, so the shadow falls on
    // the posters alone, where a fade into the white page washed them out and a band over the edge
    // greyed the page between them.
    .mask {
      HStack(spacing: 0) {
        Color.black
        LinearGradient(colors: [.black, scheme == .dark ? .clear : .black], startPoint: .leading, endPoint: .trailing)
          .frame(width: WSTokens.Space.xl)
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
/// (`ChoiceList`), those read lately first where there are any, and one picked takes this one's
/// place.
struct Chooser<Label: View>: View {
  let choices: [Choice]
  var recent: [Choice] = []
  let current: String
  let choose: (String) -> Void
  @ViewBuilder var label: Label
  @State private var open = false

  var body: some View {
    Button { open = true } label: { label.contentShape(Rectangle()) }
      .buttonStyle(.plain)
      .popover(isPresented: $open) {
        ChoiceList(choices: choices, recent: recent, current: current) { id in
          open = false
          if id != current { choose(id) }
        }
      }
  }
}

/// Every choice as a menu of chapters lists them, in a short scrolling list over the page, opened
/// at the one open with those around it: the number in the third ink, the name, and a check on the
/// one open. Where some were read lately (`RecentReads`), they stand first under Recent, the
/// whole book under Every sura beneath them.
struct ChoiceList: View {
  let choices: [Choice]
  var recent: [Choice] = []
  let current: String
  let choose: (String) -> Void

  var body: some View {
    ScrollViewReader { proxy in
      List {
        if !recent.isEmpty {
          Section("Recent") { ForEach(recent) { row($0, id: "recent-\($0.id)") } }
          Section("Every sura") { ForEach(choices) { row($0, id: $0.id) } }
        } else {
          ForEach(choices) { row($0, id: $0.id) }
        }
      }
      .listStyle(.plain)
      .scrollContentBackground(.hidden)
      .onAppear { proxy.scrollTo(current, anchor: .center) }
    }
    .frame(width: 300, height: 420) // tokens-allow: a menu's width and some ten rows, as the system's own
    .presentationCompactAdaptation(.popover)
  }

  /// One choice's row. The recent rows carry ids of their own, so the scroll to the one open
  /// lands in the whole book, where its neighbors are.
  private func row(_ choice: Choice, id: String) -> some View {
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
    .id(id)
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
  /// Those read lately, first in the list the name opens.
  var recent: [Choice] = []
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
        Chooser(choices: choices, recent: recent, current: current, choose: choose) { title }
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

  /// The suras read lately, the latest first, to head that list (`RecentReads`).
  @MainActor static var recentChoices: [Choice] {
    RecentReads.all.compactMap { place in
      Catalog.shared.chapter(place.chapter).map { Choice(id: "\($0.chapterNumber)", number: "\($0.chapterNumber)", name: $0.title) }
    }
  }
}
