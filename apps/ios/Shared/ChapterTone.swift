// Compiled into the app and the widgets (`project.yml`): a sura's tone, the one place both read it.
import SwiftUI
import WSTokens

/// A sura's tone, from this order by the sura's place, so Sura 3 is the same color everywhere: on
/// its tile (`ChapterTile`), under a poster until its painting loads, and behind the Verse of the
/// day widget where no painting has been made.
enum ChapterTone {
  static let tones: [Color] = [
    WSTokens.Color.tileTeal, WSTokens.Color.tileRose, WSTokens.Color.tileIndigo,
    WSTokens.Color.tileAmber, WSTokens.Color.tileSage, WSTokens.Color.tilePlum,
  ]

  static func tone(_ number: Int) -> Color { tones[(max(1, number) - 1) % tones.count] }
}
