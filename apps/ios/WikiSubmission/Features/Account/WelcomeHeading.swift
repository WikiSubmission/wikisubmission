import SwiftUI
import WSTokens

/// The person greeted after a sign-in: their avatar, then "Welcome," and their first name beneath,
/// in the largest role the width takes. The arrival and the steps that ask about them open on it.
struct WelcomeHeading: View {
  let name: String?

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      Avatar()
      Group {
        if let name {
          Text("Welcome,\n\(name)")
        } else {
          Text("Welcome")
        }
      }
      .role(WSTokens.Role.display)
      .foregroundStyle(WSTokens.Color.ink1)
      .lineLimit(3)
      .minimumScaleFactor(0.6)
      .accessibilityAddTraits(.isHeader)
    }
  }
}

/// One choice among several, in a card of rows as Settings lists them: the chosen row carries the
/// check. Used where the onboarding asks.
struct ChoiceRows<Item: Identifiable & Hashable, Label: View>: View {
  let items: [Item]
  @Binding var selection: Item?
  var disabled = false
  @ViewBuilder var label: (Item) -> Label

  var body: some View {
    VStack(spacing: 0) {
      ForEach(Array(items.enumerated()), id: \.element.id) { index, item in
        if index > 0 {
          Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline).padding(.leading, WSTokens.Space.md)
        }
        Button {
          // A second press on the chosen one lets it go, so a choice can be undone.
          selection = selection == item ? nil : item
        } label: {
          HStack {
            label(item)
              .role(WSTokens.Role.label)
              .foregroundStyle(WSTokens.Color.ink1)
            Spacer(minLength: WSTokens.Space.sm)
            if selection == item {
              Image(systemName: "checkmark")
                .font(.body.weight(.semibold))
                .foregroundStyle(WSTokens.Color.accent)
                .accessibilityHidden(true)
            }
          }
          .padding(.horizontal, WSTokens.Space.md)
          .frame(minHeight: WSTokens.Space.hit)
          .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(disabled)
        .accessibilityAddTraits(selection == item ? .isSelected : [])
      }
    }
    .solidSurface()
  }
}
