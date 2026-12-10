import SwiftUI
import WSTokens

/// A sura's tile wherever one appears, as the site draws it (`chapter-tile.tsx`): the rays, mirrored
/// as the site's seed for its suras places them, a tone from this order by the sura's place so
/// Sura 3 is the same color everywhere, its name at the top with its transliteration beneath in
/// the tile's second ink, and its number, or the verse a tile points to, at the foot.
struct ChapterTile: View {
  let chapter: Chapter
  /// What stands at the foot: the sura's number unless a tile names a verse ("18:10").
  var figure: String?

  static let tones = ChapterTone.tones

  static func tone(_ number: Int) -> Color { ChapterTone.tone(number) }

  /// A tone for what has no picture of its own (an artist, a track), read from its id so it is the
  /// same everywhere and on every launch, which Swift's `hashValue` is not.
  ///
  /// The site's pick exactly (`geometryFor` in `geometry-seed.ts`): FNV-1a over the id's UTF-16
  /// units, then the tone from bits 8 and up, in the site's order of tones, so a track, an artist
  /// or a genre is one color on the site and in the app. A sura keeps its own order (`tone(_:)`).
  static func tone(seed: String) -> Color {
    var hash: UInt32 = 2_166_136_261
    for unit in seed.utf16 {
      hash ^= UInt32(unit)
      hash = hash &* 16_777_619
    }
    return seeded[Int((hash >> 8) % UInt32(seeded.count))]
  }

  /// The site's `GEOMETRY_TONES`, in its order, for what a seed colors.
  private static let seeded: [Color] = [
    WSTokens.Color.tileIndigo, WSTokens.Color.tileTeal, WSTokens.Color.tileSage,
    WSTokens.Color.tileAmber, WSTokens.Color.tileRose, WSTokens.Color.tilePlum,
  ]

  var body: some View {
    // The name at the top, two lines at most, and the figure in the bottom trailing corner over
    // the same box, so a long name never pushes the figure out of the tile.
    GeometryTile(tone: Self.tone(chapter.chapterNumber), flip: true) {
      ZStack(alignment: .bottomTrailing) {
        VStack(alignment: .leading, spacing: 2) {
          Text(chapter.title)
            .role(WSTokens.Role.heading)
            .lineLimit(2)
          // The tile's white is its only ink, so its second is the white held back.
          Text(chapter.titleTransliterated)
            .role(WSTokens.Role.subhead)
            .opacity(0.78)
            .lineLimit(1)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        Text(figure ?? "\(chapter.chapterNumber)")
          .role(WSTokens.Role.title)
          .monospacedDigit()
          .lineLimit(1)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text("Sura \(chapter.chapterNumber), \(chapter.title), \(chapter.titleTransliterated)"))
    .accessibilityAddTraits(.isButton)
  }
}
