import SwiftUI

/// How a screen shows its set, as the site's views offer it: tiles, or rows. Kept on the phone, a
/// key a screen (`Preferences.Key.topicLayout`, `communityLayout`).
enum TileLayout: String, CaseIterable {
  case grid, list

  var title: String { self == .grid ? String(localized: "Grid") : String(localized: "List") }
  var symbol: String { self == .grid ? "square.grid.2x2" : "list.bullet" }
}

/// Tiles or rows, in the bar: the two as glyphs in the site's track (`Segmented`), which is its own
/// glass, so the bar lays none of its own behind it. `label` says to VoiceOver what is shown.
struct TileLayoutItem: ToolbarContent {
  @Binding var layout: TileLayout
  let label: LocalizedStringKey
  /// The track at its larger size (`Segmented`'s `large`).
  var large = false

  var body: some ToolbarContent {
    if #available(iOS 26, *) {
      ToolbarItem(placement: .topBarTrailing) { picker }
        .sharedBackgroundVisibility(.hidden)
    } else {
      ToolbarItem(placement: .topBarTrailing) { picker }
    }
  }

  private var picker: some View {
    Segmented(
      choices: TileLayout.allCases.map { RowChoice(id: $0, title: $0.title, systemImage: $0.symbol) },
      chosen: layout, glyphs: true, large: large
    ) { layout = $0 }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
  }
}
