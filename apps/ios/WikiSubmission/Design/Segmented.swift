import SwiftUI
import WSTokens

/// One of a set of views, chosen in place, as the site's `Segmented` draws it: one capsule track on
/// the floating glass, a hairline pair in from its edge, each choice its name in the small label's
/// size, the chosen one on the card's solid surface in the first ink, the rest in the second; the
/// chosen surface slides to a new choice. For a view switched in place (Physical or Online, a
/// topic's parts, a shelf's series), never an action: a row of things to do stays chips.
struct Segmented<ID: Hashable>: View {
  let choices: [RowChoice<ID>]
  let chosen: ID
  /// Each choice its glyph alone, its name for VoiceOver, as the site's picks a grid or a list.
  var glyphs = false
  /// The site's `size="large"`: 44 tall with wider segments, for a page's own choice between
  /// views. 32 tall otherwise. Glyphs keep the closer padding at either height, so a pair of
  /// them in a bar leaves the title its place in the middle.
  var large = false
  let choose: (ID) -> Void
  @Namespace private var surface

  var body: some View {
    HStack(spacing: 0) {
      ForEach(choices) { choice in
        let selected = choice.id == chosen
        Button {
          guard !selected else { return }
          withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { choose(choice.id) }
        } label: {
          HStack(spacing: WSTokens.Space.xs) {
            if let glyph = choice.systemImage {
              Image(systemName: glyph).imageScale(glyphs ? (large ? .large : .medium) : .small)
                .accessibilityLabel(choice.title)
                .accessibilityHidden(!glyphs)
            }
            if !glyphs { Text(choice.title) }
            // The count apart from the name by its ink alone, a step quieter, so the two read
            // as a name and its number.
            if let count = choice.count {
              Text(count, format: .number).monospacedDigit()
                .foregroundStyle(selected ? WSTokens.Color.ink2 : WSTokens.Color.ink3)
            }
          }
          .role(WSTokens.Role.labelSm)
          .foregroundStyle(selected ? WSTokens.Color.ink1 : WSTokens.Color.ink2)
          .lineLimit(1)
          .fixedSize()
          .padding(.horizontal, large && !glyphs ? WSTokens.Space.controlX : WSTokens.Space.controlXSm)
          .frame(maxHeight: .infinity)
          .background {
            if selected {
              Capsule()
                .fill(WSTokens.Color.card)
                .overlay(Capsule().strokeBorder(WSTokens.Color.hairline1, lineWidth: WSTokens.hairline))
                .matchedGeometryEffect(id: "chosen", in: surface)
            }
          }
          .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        // Named for a scrolling row to bring the chosen one into view (`RowChips`).
        .id(choice.id)
        .accessibilityAddTraits(selected ? [.isSelected] : [])
      }
    }
    .padding(WSTokens.hairline * 2)
    .frame(height: large ? WSTokens.Space.hit : WSTokens.Space.hitSm)
    .glassSurface(radius: WSTokens.Radius.pill)
    .sensoryFeedback(.selection, trigger: chosen)
  }
}
