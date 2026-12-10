import SwiftUI
import WSTokens

/// One row of cards that scrolls sideways, as the site's `Shelf`, freely, as the suras' posters
/// do: a swipe stops where it stops, no card catching it. On a phone held upright a card takes
/// most of the width and the next one shows at the edge, so the row reads as one to swipe; on a
/// phone on its side or an iPad (`screenWidth`) two stand side by side. Its cards take
/// `shelfItem()`.
/// `even` stands every card at the tallest one's height, for a short row of cards whose words
/// run to different lengths (each card fills it with `maxHeight: .infinity`), and for a row whose
/// height what follows it stands on: a lazy row knows only the cards it has drawn, so in a list
/// that lays it out again it can come out shorter than its cards and let what is under it ride up
/// over them. A row is otherwise drawn lazily, as it comes into view.
/// `paged` settles each swipe with an item's leading edge on the margin, as Apple Music's columns
/// of songs do: for rows in columns (`RowShelf`), where a column stopped partway read as a list
/// out of line.
struct Shelf<Content: View>: View {
  /// The items' kind, which sets the gap between them; each item takes the same in `shelfItem`.
  var size: ShelfSize = .cards
  var even = false
  var paged = false
  @ViewBuilder var content: Content
  @Environment(\.pageMargin) private var margin

  var body: some View {
    settled(
      ScrollView(.horizontal) {
        Group {
          if even {
            HStack(alignment: .top, spacing: size.spacing) { content }
              .fixedSize(horizontal: false, vertical: true)
              .scrollTargetLayout(isEnabled: paged)
          } else {
            LazyHStack(alignment: .top, spacing: size.spacing) { content }
              .scrollTargetLayout(isEnabled: paged)
          }
        }
      }
      .contentMargins(.horizontal, margin, for: .scrollContent)
      .scrollIndicators(.hidden)
      .scrollClipDisabled()
    )
  }

  /// The row paged by its items where `paged` asks, and free otherwise.
  @ViewBuilder
  private func settled<Row: View>(_ row: Row) -> some View {
    if paged {
      row.scrollTargetBehavior(.viewAligned)
    } else {
      row
    }
  }
}

/// How many of a shelf's items a width holds, as the site's shelves size them.
enum ShelfSize {
  /// Wide cards: nearly the phone's width with the next one's edge showing, two to a phone on its
  /// side or an iPad (`shelf-xl`).
  case cards
  /// Tiles: one and two thirds to a phone, so a tile reads at a glance and the next invites the
  /// swipe; three to a phone on its side, four to an iPad (`shelf-lg`).
  case tiles
  /// Posters: a little over two to a phone, four on its side, five to an iPad, as a row of Apple
  /// TV's titles stands, the next one's edge inviting the swipe.
  case covers

  /// The gap between items: a card's padding between cards, a closer one between tiles, which
  /// read as one run.
  var spacing: CGFloat {
    switch self {
    case .cards: WSTokens.Space.md
    case .tiles, .covers: WSTokens.Space.sm
    }
  }

  func share(_ width: ScreenWidth) -> CGFloat {
    switch (self, width) {
    case (.cards, .narrow): 1.12
    case (.cards, _): 2
    case (.tiles, .narrow): 1.65
    case (.tiles, .medium): 3
    case (.tiles, .wide): 4
    case (.covers, .narrow): 2.15
    case (.covers, .medium): 4
    case (.covers, .wide): 5
    }
  }
}

extension View {
  /// An item's width in a `Shelf`, a share of the row by its size.
  func shelfItem(_ size: ShelfSize = .cards) -> some View { modifier(ShelfItem(size: size)) }
}

private struct ShelfItem: ViewModifier {
  let size: ShelfSize
  @Environment(\.screenWidth) private var width

  func body(content: Content) -> some View {
    content.containerRelativeFrame(.horizontal) { length, _ in
      let share = size.share(width)
      return (length - size.spacing * (share.rounded(.up) - 1)) / share
    }
  }
}

/// A label with its icon after the words, as an onward link reads ("Browse all" and its arrow).
struct TrailingIcon: LabelStyle {
  func makeBody(configuration: Configuration) -> some View {
    HStack(spacing: WSTokens.Space.xs) {
      configuration.title
      configuration.icon
    }
  }
}
