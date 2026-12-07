
import SwiftUI
import WSTokens

extension View {
  /// What the app hands every view, for Xcode's canvas, which renders a view on its own.
  @MainActor
  func previewEnvironment() -> some View {
    environment(Session())
      .environment(Player())
      .environment(Router())
      .tint(WSTokens.Color.accent)
      .toggleStyle(AccentToggleStyle())
  }
}
