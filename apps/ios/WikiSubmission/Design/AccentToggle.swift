import SwiftUI
import WSTokens

/// Every switch in the app: the system's own, on in the accent's violet, since a switch's on
/// state is a live one, in `tinted`, the filled controls' violet. Set once at the root, which
/// sheets inherit. It restyles nothing else: a toggle in a menu stays the checked row the menu
/// draws. The label takes the app's tint, the accent, since a menu draws a toggle's glyph and
/// checkmark in the toggle's tint: left in the first ink, a menu's toggles (Reading, Verses,
/// Arabic) stood in white beside its buttons in the accent. A label's words are the first ink
/// either way. The inner toggle is the system's own style, so this one is not applied to itself
/// again. A switch that warns sets `.toggleStyle(.switch)` and its own tint.
struct AccentToggleStyle: ToggleStyle {
  func makeBody(configuration: Configuration) -> some View {
    Toggle(isOn: configuration.$isOn) { configuration.label.tint(WSTokens.Color.accent) }
      .toggleStyle(.automatic)
      .tint(WSTokens.Color.tinted)
  }
}
