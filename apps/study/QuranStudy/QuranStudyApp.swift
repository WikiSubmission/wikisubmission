import SwiftUI
import WSTokens

/// Quran Study, the word by word study app (`docs/Features/quran-study.md`).
@main
struct QuranStudyApp: App {
  @State private var study = Study(site: AppConfig.siteURL)

  init() { Manuscript.dress() }

  var body: some Scene {
    WindowGroup {
      RootView()
        .environment(study)
        // Ink as the app's tint and the window's, so the system's own controls (a bar's
        // buttons, a menu's checks, a search field's cursor) are drawn in it.
        .tint(Tint.ink1)
        .windowTint(Tint.ink1)
        // Every edge on a page stands at the system's margin, where a bar's large title does.
        .systemPageMargin()
    }
  }
}
