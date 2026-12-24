import SwiftUI
import WSTokens

/// The order the suras stand in, on the Quran tab and in their sheet alike, kept on the phone: the
/// book's, or as they were revealed.
enum SuraOrder: String {
  case standard, revelation
}

/// The suras' order as a menu: the arrows that say it sorts, the book's order or as revealed.
/// Before the list in the Chapters heading (`SectionHeader`) and at the end of Explore's chips as a
/// round glass button (`glass`), and plain in the suras' sheet's bar.
struct SuraOrderMenu: View {
  @Binding var order: SuraOrder
  /// Drawn as the round glass button beside it: a menu takes no button style of its own, so
  /// `glassAction` on the menu left it a bare glyph. Its label is a glass button that takes no
  /// tap, as the address menu on a community's page draws its own.
  var glass = false

  var body: some View {
    Group {
      if glass {
        menu {
          Button {} label: { label }
            .labelStyle(.iconOnly)
            .glassAction(size: .regular)
            .buttonBorderShape(.circle)
            .allowsHitTesting(false)
        }
        .menuStyle(.button)
        .buttonStyle(.plain)
      } else {
        menu { label }
      }
    }
    .accessibilityValue(order == .standard ? "Standard" : "Revelation")
  }

  private var label: some View { Label("Order", systemImage: "arrow.up.arrow.down") }

  private func menu<Face: View>(@ViewBuilder _ face: () -> Face) -> some View {
    Menu {
      Picker("Order", selection: $order) {
        Text("Standard Order").tag(SuraOrder.standard)
        Text("Revelation Order").tag(SuraOrder.revelation)
      }
    } label: {
      face()
    }
  }
}
