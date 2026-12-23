import SwiftUI
import WSTokens

/// Every empty list and every value not given yet, the site's `EmptyState`: a card's solid
/// surface (glass on iOS 26), a quiet sentence centered in the second ink, and beneath it, where there is one,
/// the action that fills it, always the small glass button (`glassAction(size: .small)`): an empty
/// state invites, it never leads with the accent. Never inside a card of its own. `compact` is the
/// note within a row, as Apple sets one: the info glyph in the accent leading on the first line, the sentence
/// beside it read from the start, a short inset, a control's corners; for what a detail lacks (a place
/// given only as its area), not for an empty list.
struct EmptyState<Action: View>: View {
  let text: Text
  var compact = false
  @ViewBuilder var action: Action

  init(_ text: LocalizedStringKey, compact: Bool = false, @ViewBuilder action: () -> Action = { EmptyView() }) {
    self.text = Text(text)
    self.compact = compact
    self.action = action()
  }

  /// One whose sentence carries a link, as a mail address to write to.
  init(attributed text: AttributedString, compact: Bool = false, @ViewBuilder action: () -> Action = { EmptyView() }) {
    self.text = Text(text)
    self.compact = compact
    self.action = action()
  }

  var body: some View {
    if compact {
      HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
        Image(systemName: "info.circle")
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink2)
          .accessibilityHidden(true)
        text
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink2)
          .linkInk()
          .fixedSize(horizontal: false, vertical: true)
        action
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(WSTokens.Space.sm)
      .glassSurface(radius: WSTokens.Radius.control)
    } else {
      VStack(spacing: WSTokens.Space.sm) {
        text
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink2)
          .multilineTextAlignment(.center)
          .linkInk()
        action
      }
      .frame(maxWidth: .infinity)
      .padding(.horizontal, WSTokens.Space.md)
      .padding(.vertical, WSTokens.Space.lg)
      // A solid surface, never the translucent fill, which read as a ghost over a backdrop.
      .glassSurface()
    }
  }
}

extension View {
  /// A link in prose (a verse in a footnote, an address in a notice) in the accent, the one way
  /// text takes it: the app's tint is the first ink, so a link left to it read as the words
  /// around it.
  func linkInk() -> some View { tint(WSTokens.Color.accent) }
}
