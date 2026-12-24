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
