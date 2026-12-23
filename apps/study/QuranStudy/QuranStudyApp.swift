import StudyContent
import StudyLegacy
import SwiftUI

/// The app's entry. It has no screens yet: each launch, off the main thread, reads what the old
/// app left where that is still to do, then checks that the phone's copy of the Quran's words is
/// the site's current one. The window holds the app's name until the screens are built.
@main
struct QuranStudyApp: App {
  init() {
    Task.detached(priority: .utility) {
      EarlierStudy.adoptOnce()
      _ = try? await QuranStore(site: AppConfig.siteURL).sync()
    }
  }

  var body: some Scene {
    WindowGroup {
      Text("Quran Study")
    }
  }
}
