import SwiftUI
import UIKit
import WSTokens

/// The site's geometry (`packages/ui/src/geometry.tsx`): line patterns drawn from nineteen, the
/// number the Quran's structure is built on, laid over a tile in one of its tones. Only the
/// patterns the app uses are drawn here; one more is a case and its lines.
enum TilePattern {
  /// Nineteen rays fanning from a corner, and two arcs about it.
  case rays
  /// Nineteen rings about a corner, each a step wider: the site's Ask row.
  case rings
  /// Ten lines across, each a gentle wave a little out of step with the one above: the
  /// introduction's and the appendices' tiles, as the site draws appendix 4's.
  case waves
  /// No lines: the tone and its sheen alone, where the page's own drawing stands above the
  /// tiles (the Library's sections, under the shelves), as the site's `plain`.
  case plain

  /// The drawing in the site's 100 by 100 frame, its lines as the site's mask strokes them.
  func path() -> Path {
    var path = Path()
    switch self {
    case .rays:
      let corner = CGPoint(x: 100, y: 100)
      for i in 0..<19 {
        let angle = Double.pi + Double(i) * (Double.pi / 2) / 18
        path.move(to: corner)
        path.addLine(to: CGPoint(x: 100 + 150 * cos(angle), y: 100 + 150 * sin(angle)))
      }
      for r in [38.0, 76.0] {
        path.addEllipse(in: CGRect(x: 100 - r, y: 100 - r, width: r * 2, height: r * 2))
      }
    case .rings:
      for i in 0..<19 {
        let r = 7 + Double(i) * 7.6
        path.addEllipse(in: CGRect(x: 100 - r, y: 100 - r, width: r * 2, height: r * 2))
      }
    case .waves:
      for i in 0..<10 {
        let y = 12 + Double(i) * 9.5
        path.addLines((0..<21).map { j in
          CGPoint(x: Double(j) * 5, y: y + 3.2 * sin(Double(j) * 0.62 + Double(i) * 0.7))
        })
      }
    case .plain:
      break
    }
    return path
  }
}

/// A tile as the site fills one (`TileLink` with `intensity="fill"`): its tone, a sheen falling
/// from the top leading corner, the pattern over it in the tile's white at three tenths, and words
/// in white. The pattern covers the tile as the site's mask does, its top kept, mirrored by `flip`.
/// The box is the tile's proportion whatever its words, so a row of tiles stands one height.
/// A `picture` covers the tone and pattern once it loads, darkened at its head and foot so the
/// words read.
struct GeometryTile<Content: View>: View {
  let tone: Color
  var pattern: TilePattern = .rays
  /// Mirrors the drawing across its width, as the site's seed picks the corner it sits in.
  var flip = false
  /// Its proportion: a tile's, or wider where one tile leads a page (the Quran's Continue).
  var aspect: CGFloat = WSTokens.Aspect.tile
  /// A video's thumbnail: a 4:3 frame with the 16:9 picture letterboxed in it, drawn a third
  /// larger so the bars fall outside the tile.
  var picture: URL?
  @ViewBuilder var content: Content

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    Color.clear
      .aspectRatio(aspect, contentMode: .fit)
      .overlay {
        content
          .foregroundStyle(WSTokens.Color.accentInk)
          .padding(WSTokens.Space.md)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      }
      .background {
        ZStack {
          TileBackdrop(tone: tone, pattern: pattern, flip: flip)
          if let picture {
            RemoteImage(url: picture, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
              if let image = phase.image {
                ZStack {
                  image.resizable().scaledToFill().scaleEffect(4.0 / 3.0)
                  // Dark at the head and the foot, where the words stand, and clear between, as
                  // the site's `.geometry-scrim`, so the white words read on any picture.
                  LinearGradient(stops: [
                    .init(color: .black.opacity(0.55), location: 0),
                    .init(color: .clear, location: 0.42),
                    .init(color: .clear, location: 0.58),
                    .init(color: .black.opacity(0.65), location: 1),
                  ], startPoint: .top, endPoint: .bottom)
                }
                .transition(.opacity)
              }
            }
          }
        }
      }
      .clipShape(shape)
      .contentShape(shape)
  }
}

extension View {
  /// A picture at a row's or a tile's size (a sura's painting, a track's artwork, a genre's tile)
  /// clipped to its corners, with a hairline rim inside its edge over the picture, as the site's
  /// `.artwork` and `.artwork-edge` draw it. A dark painting on the dark page and a pale one on the
  /// white page each keep their edge, and a column of them stand apart rather than run together.
  func artworkEdge(radius: CGFloat) -> some View {
    let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
    return clipShape(shape)
      .overlay(shape.strokeBorder(WSTokens.Color.cardEdge, lineWidth: WSTokens.hairline))
  }
}

/// A tile's ground without its words: its tone, the sheen from the top leading corner and the
/// pattern over it, covering whatever it fills. A tile's, or a page's head where its cover has not
/// been made (`CoverHead`).
struct TileBackdrop: View {
  let tone: Color
  var pattern: TilePattern = .rays
  var flip = false

  var body: some View {
    ZStack {
      tone
      LinearGradient(
        colors: [WSTokens.Color.accentInk.opacity(0.18), .clear],
        startPoint: .topLeading, endPoint: UnitPoint(x: 0.6, y: 0.7)
      )
      Canvas { context, size in
        // Covered and kept at the top, as the site's `mask-size: cover` places it.
        let scale = max(size.width, size.height) / 100
        if flip {
          context.translateBy(x: size.width, y: 0)
          context.scaleBy(x: -1, y: 1)
        }
        context.scaleBy(x: scale, y: scale)
        context.stroke(pattern.path(), with: .color(WSTokens.Color.accentInk.opacity(0.3)), lineWidth: 0.45)
      }
    }
  }
}

extension String {
  /// With a soft hyphen at each syllable of the words wider than `width` in `font`, so such a word
  /// breaks there and shows its hyphen, as the site's cover titles do, where `Text` would cut it at
  /// any letter. A word that fits a line is left whole.
  func hyphenated(within width: CGFloat, font: UIFont) -> String {
    let locale = Locale(identifier: "en_US") as CFLocale
    guard width > 0, CFStringIsHyphenationAvailableForLocale(locale) else { return self }
    return split(separator: " ", omittingEmptySubsequences: false).map { word in
      let text = NSMutableString(string: String(word))
      guard text.size(withAttributes: [.font: font]).width > width else { return String(word) }
      let whole = CFRange(location: 0, length: text.length)
      var breaks: [Int] = []
      var before = text.length
      while before > 0 {
        let at = CFStringGetHyphenationLocationBeforeIndex(text, before, whole, 0, locale, nil)
        guard at != kCFNotFound else { break }
        if at < before, at > 0 { breaks.append(at) }
        before = min(at, before - 1)
      }
      // From the last back, so each lands where it was found.
      for at in breaks { text.insert("\u{00AD}", at: at) }
      return text as String
    }.joined(separator: " ")
  }
}
