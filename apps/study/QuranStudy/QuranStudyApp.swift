import StudyLegacy
import SwiftUI

/// The app's entry. It has no screens yet: the first launch reads what the old app left, off the
/// main thread, and the window holds the app's name until the screens are built.
@main
struct QuranStudyApp: App {
  init() {
    Task.detached(priority: .utility) {
      EarlierStudy.adoptOnce()
    }
  }

  var body: some Scene {
    WindowGroup {
      Text("Quran Study")
    }
  }
}
