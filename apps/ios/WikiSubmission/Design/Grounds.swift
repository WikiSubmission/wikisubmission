import SwiftUI
import WSTokens

/// The page: Apple's grouped background in both appearances, the deepest tone, so cards and
/// bands lift from it.
struct PageBackground: ViewModifier {
  func body(content: Content) -> some View {
    content
      .scrollContentBackground(.hidden)
      .background(WSTokens.Color.page.ignoresSafeArea())
  }
}

extension View {
  func pageBackground() -> some View { modifier(PageBackground()) }

  /// A grouped list's ground, as Apple's grouped background is: the band's gray in light, so its
  /// white rows stand off it, and the page's black in dark, where the rows are the band's tone.
  /// The plain page under white rows in light left them with nothing to stand on.
  func groupedBackground() -> some View {
    scrollContentBackground(.hidden)
      .background(
        Color(uiColor: UIColor { traits in
          traits.userInterfaceStyle == .dark ? UIColor(WSTokens.Color.page) : UIColor(WSTokens.Color.band)
        })
        .ignoresSafeArea()
      )
  }

  /// A grouped list set close under what stands over it (a search field, a pinned bar, a short
  /// sheet's title): the grouped style's own inset above its first rows left an empty band
  /// between the two, most plainly over a list of one row.
  func closeUnderBar() -> some View {
    contentMargins(.top, WSTokens.Space.xs, for: .scrollContent)
  }

  /// A grouped list's rows on the panel's tone, the band's in dark (white in light): set on rows,
  /// or round a list's content for all of its rows, so they stand alike at every height of a sheet,
  /// where the system's own rows turned the raised sheet's gray once the sheet was pulled up. A row
  /// with a background of its own (a card, an empty state) keeps it.
  func panelRows() -> some View {
    listRowBackground(WSTokens.Color.panel)
  }

  /// An empty state set as a whole row of a grouped list, on the list's ground, as the site's
  /// `EmptyState` stands in for a list with nothing in it yet.
  func emptyRow() -> some View {
    listRowInsets(EdgeInsets())
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)
  }
}
