import SwiftUI
import WSTokens

/// One row of cards that scrolls sideways, as the site's `Shelf`, freely, as the suras' posters
/// do: a swipe stops where it stops, no card catching it. On a phone a card takes most of the
/// width and the next one shows at the edge, so the row reads as one to swipe; on a wider screen
/// two stand side by side. Its cards take `shelfItem()`.
/// `even` stands every card at the tallest one's height, for a short row of cards whose words
/// run to different lengths (each card fills it with `maxHeight: .infinity`), and for a row whose
/// height what follows it stands on: a lazy row knows only the cards it has drawn, so in a list
/// that lays it out again it can come out shorter than its cards and let what is under it ride up
/// over them. A row is otherwise drawn lazily, as it comes into view.
struct Shelf<Content: View>: View {
  /// The items' kind, which sets the gap between them; each item takes the same in `shelfItem`.
  var size: ShelfSize = .cards
  var even = false
  @ViewBuilder var content: Content
  @Environment(\.pageMargin) private var margin

  var body: some View {
    ScrollView(.horizontal) {
      Group {
        if even {
          HStack(alignment: .top, spacing: size.spacing) { content }
            .fixedSize(horizontal: false, vertical: true)
        } else {
          LazyHStack(alignment: .top, spacing: size.spacing) { content }
        }
      }
    }
    .contentMargins(.horizontal, margin, for: .scrollContent)
    .scrollIndicators(.hidden)
    .scrollClipDisabled()
  }
}

/// How many of a shelf's items a width holds, as the site's shelves size them.
enum ShelfSize {
  /// Wide cards: nearly the phone's width with the next one's edge showing, two to a wider screen
  /// (`shelf-xl`).
  case cards
  /// Tiles: one and two thirds to a phone, so a tile reads at a glance and the next invites the
  /// swipe; four to a wider screen.
  case tiles
  /// Posters: a little over two to a phone, five to a wider screen, as a row of Apple TV's titles
  /// stands, the next one's edge inviting the swipe.
  case covers

  /// The gap between items: a card's padding between cards, a closer one between tiles, which
  /// read as one run.
  var spacing: CGFloat {
    switch self {
    case .cards: WSTokens.Space.md
    case .tiles, .covers: WSTokens.Space.sm
    }
  }

  func share(compact: Bool) -> CGFloat {
    switch self {
    case .cards: compact ? 1.12 : 2
    case .tiles: compact ? 1.65 : 4
    case .covers: compact ? 2.15 : 5
    }
  }
}

extension View {
  /// An item's width in a `Shelf`, a share of the row by its size.
  func shelfItem(_ size: ShelfSize = .cards) -> some View { modifier(ShelfItem(size: size)) }
}

private struct ShelfItem: ViewModifier {
  let size: ShelfSize
  @Environment(\.horizontalSizeClass) private var sizeClass

  func body(content: Content) -> some View {
    content.containerRelativeFrame(.horizontal) { length, _ in
      let share = size.share(compact: sizeClass == .compact)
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
