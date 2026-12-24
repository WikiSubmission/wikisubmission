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

/// What to go back to, held up on its cover as Apple Books holds up the book being read: the
/// cover (its tile's tone and geometry until it loads, or where it has none) cropped about its
/// middle and darkened at its head and foot; what the card is for small above its title, a line
/// beneath, and at the foot where it stands, with a bar of how far through where that is known.
/// It fills the height of the row it stands in. The button around it names it.
struct ContinueCard: View {
  let caption: String
  let title: String
  var subtitle: String?
  let foot: String
  var progress: Double?
  /// The cover's visual: `sura-2`, `appendix-19`, `introduction`.
  let visual: String
  let tone: Color
  @State private var image: UIImage?

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      Text(caption)
        .role(WSTokens.Role.caption, weight: .semibold)
        .textCase(.uppercase)
        .tracking(WSTokens.Role.caption.size * 0.08)
        .opacity(0.85)
      Text(title)
        .role(WSTokens.Role.title)
        .lineLimit(2)
      if let subtitle {
        Text(subtitle)
          .role(WSTokens.Role.subhead)
          .opacity(0.85)
          .lineLimit(1)
      }
      Spacer(minLength: WSTokens.Space.md)
      HStack(alignment: .firstTextBaseline) {
        Text(foot)
          .role(WSTokens.Role.subhead)
          .monospacedDigit()
        Spacer(minLength: WSTokens.Space.sm)
        Image(systemName: "arrow.right").font(.body.weight(.semibold))
      }
      if let progress {
        ProgressView(value: min(1, max(0, progress)))
          .progressViewStyle(.linear)
          .tint(WSTokens.Color.accentInk)
      }
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .foregroundStyle(WSTokens.Color.accentInk)
    .background { backdrop }
    .clipShape(shape)
    .contentShape(shape)
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: image != nil)
    .task(id: visual) {
      image = nil
      image = await Covers.image(visual, pixels: 1200)
    }
  }

  /// The cover, cropped about its middle, darkened at the head and foot where the words stand;
  /// its tile until it loads, or where it has none.
  private var backdrop: some View {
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

/// A cover at a row's size, as the site's `Thumb`: the painting cropped to its middle in a 44
/// square at the control radius, inside its rim (`artworkEdge`), so a list keeps the posters' look
/// at a row's height; with `aspect`, upright in its own shape at `size` wide, as an appendix's card
/// carries it. Until it loads, the plain fill and nothing on it; where none has been made, its
/// tile's tone and pattern. On the book's shelves (`BookShelfRow`, `DocumentCard`) its `number`
/// stands over the lower trailing corner on a shade, which comes in with the painting, never
/// before it: over the empty fill the shade read as a shadow on the square.
/// The row names it, so it says nothing to VoiceOver.
struct CoverThumb: View {
  /// The cover's visual: `sura-2`, `appendix-19`, `introduction`.
  let visual: String
  let tone: Color
  var pattern: TilePattern = .rays
  var flip = true
  var size: CGFloat = WSTokens.Space.hit
  /// Its width over its height: a square, or the painting's own upright shape.
  var aspect: CGFloat = 1
  var number: Int?
  @State private var image: UIImage?

  /// Three times its long side, for the sharpest screen.
  private var pixels: Int { Int((size / min(aspect, 1) * 3).rounded(.up)) }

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
        if let number, image != nil || !Covers.has(visual) {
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
      .frame(width: size, height: size / aspect)
      .artworkEdge(radius: WSTokens.Radius.control)
      .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: image != nil)
      .task(id: visual) { image = await Covers.image(visual, pixels: pixels) }
      .accessibilityHidden(true)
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
