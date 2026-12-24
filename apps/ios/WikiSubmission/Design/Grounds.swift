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

extension View {
  /// One of a page's sections, as the site sets them (`Section`, `page` or `band`): the page's own
  /// tone, or the band's (`panel-surface`), flat and edge to edge, so sections taken in turn
  /// alternate and the page reads as a run of rooms rather than one long list.
  func pageSection(band: Bool, drawing: BackdropDrawing? = nil) -> some View {
    padding(.vertical, WSTokens.Space.lg)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(alignment: .top) {
        if let drawing {
          GeometryReader { proxy in
            let town = drawing == .town
            let compact = town || drawing == .shelves
            let height = compact ? WSTokens.Figure.section : WSTokens.Figure.hero
            let width = town ? min(proxy.size.width * 0.75, WSTokens.Figure.hero * 1.2) : proxy.size.width
            Backdrop(drawing: drawing)
              .frame(width: width, height: min(proxy.size.height, height))
              .mask {
                if town {
                  EllipticalGradient(colors: [.black, .clear], startRadiusFraction: 0.09)
                } else {
                  Color.black
                }
              }
              .scaleEffect(drawing == .shelves ? 1.10 : 1)
              .opacity(town ? 0.56 : 0.72)
              .frame(maxWidth: .infinity, alignment: .trailing)
          }
        }
      }
      .background(band ? WSTokens.Color.band : Color.clear)
  }

  /// A page's head, its title and the line beneath it (`Lede`), in the reading column: the page's
  /// own ground at its top, part of the way to the band at its foot, as the site's page header
  /// (`.page-head`), so its end is seen with no line; `drawing` stands behind it, fading into the page.
  func pageHead(drawing: BackdropDrawing? = nil) -> some View {
    pageMargins()
      .padding(.vertical, WSTokens.Space.md)
      .frame(maxWidth: WSTokens.Screen.reading, alignment: .leading)
      .frame(maxWidth: .infinity)
      .background(alignment: .top) {
        if let drawing {
          Backdrop(drawing: drawing)
            .frame(height: WSTokens.Figure.section)
            .scaleEffect(1.10)
            .opacity(0.72)
            .frame(maxWidth: .infinity, alignment: .trailing)
        }
      }
      .background {
        LinearGradient(
          colors: [WSTokens.Color.band.opacity(0), WSTokens.Color.band.opacity(0.6)],
          startPoint: .top, endPoint: .bottom
        )
      }
  }
}
