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
  static func tone(seed: String) -> Color {
    let hash = seed.unicodeScalars.reduce(UInt32(0)) { $0 &* 31 &+ $1.value }
    return tones[Int(hash % UInt32(tones.count))]
  }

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
