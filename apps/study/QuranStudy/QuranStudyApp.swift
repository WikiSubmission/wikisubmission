import SwiftUI
import WSTokens

/// Quran Study, the word by word study app (`docs/Features/quran-study.md`).
@main
struct QuranStudyApp: App {
  @State private var study = Study(site: AppConfig.siteURL)

  var body: some Scene {
    WindowGroup {
      RootView()
        .environment(study)
        // The accent as the app's tint and the window's, and every switch on in it, as the
        // WikiSubmission app sets its own root (`docs/Rules/ios.md`).
        .tint(WSTokens.Color.accent)
        .windowTint(WSTokens.Color.accent)
        .toggleStyle(AccentToggleStyle())
    }
  }
}
