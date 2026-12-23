import SwiftUI
import WSTokens

/// One of a row's choices: what its chip says, its glyph where it has one, and how much it holds
/// where that is told ("Library 96"), the count a step quieter than the name.
struct RowChoice<ID: Hashable>: Identifiable {
  let id: ID
  let title: String
  var systemImage: String?
  var count: Int?
}

/// A row's choices, the app's filter wherever a list or a shelf narrows: one at a time, drawn as the
/// site draws the same choice (`Segmented`), one capsule track with the chosen view on the card's
/// surface, scrolling sideways from the page's margin where it does not fit, the row fading out at
/// its trailing edge as Search's filters do rather than cut there. The chosen one is kept in view.
struct RowChips<ID: Hashable>: View {
  let choices: [RowChoice<ID>]
  let chosen: ID
  let choose: (ID) -> Void
  @Environment(\.pageMargin) private var margin
  /// How far the row fades at its trailing edge, as Search's filters fade.
  private static var fade: CGFloat { WSTokens.Space.lg }

  var body: some View {
    ViewThatFits(in: .horizontal) {
      // Where every chip fits, a plain row from the page's margin, at its own width whatever it
      // is offered: under a bar that first lays it out at no width (History's, under its field),
      // the scroll below stood at none, and its mask hid every chip, an empty band where the
      // filters belong, until the screen happened to be laid out again.
      chips
        .fixedSize(horizontal: true, vertical: false)
        .padding(.horizontal, margin)
        .frame(maxWidth: .infinity, alignment: .leading)
      scrolling
    }
  }

  private var chips: some View {
    Segmented(choices: choices, chosen: chosen, choose: choose)
  }

  /// Where they run past the screen, the row scrolls sideways and fades at its trailing edge.
  private var scrolling: some View {
    ScrollViewReader { row in
      ScrollView(.horizontal) {
        chips
        // Past the fade, so the last chip comes clear of it at the row's end.
        .padding(.trailing, Self.fade)
        // Room for a pressed chip's swell, which the mask would cut; taken back below.
        .padding(.vertical, WSTokens.Space.xs)
      }
      .modifier(PageRail())
      .scrollIndicators(.hidden)
      .scrollClipDisabled()
      // Bare of the edge effect iOS 26 lays on a scroll: a row this short under a bar stood wholly
      // inside it, and its chips drew as nothing (History's five, the one row long enough to
      // scroll on a phone). Search's own filters, which always drew, are bare the same way.
      .bareScrollEdges()
      // The row takes the width it is offered before it masks itself: pinned under a bar that
      // proposed none (History under Search's field), it stood at no width, and the mask then
      // hid every chip that ran past it, an empty band where the filters should be.
      .frame(maxWidth: .infinity, alignment: .leading)
      .mask {
        HStack(spacing: 0) {
          Rectangle()
          LinearGradient(colors: [.black, .clear], startPoint: .leading, endPoint: .trailing)
            .frame(width: Self.fade)
        }
      }
      // The row stands where it stood: the room for the swell is taken back after the mask.
      .padding(.vertical, -WSTokens.Space.xs)
      // A screen may open on a choice past the edge (a series opened by its name).
      .onAppear { row.scrollTo(chosen, anchor: .center) }
      .onChange(of: chosen) { _, next in
        withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { row.scrollTo(next, anchor: .center) }
      }
    }
  }
}

/// A row that scrolls sideways from the page's margin, as a shelf does.
struct PageRail: ViewModifier {
  @Environment(\.pageMargin) private var margin

  func body(content: Content) -> some View {
    content.contentMargins(.horizontal, margin, for: .scrollContent)
  }
}
