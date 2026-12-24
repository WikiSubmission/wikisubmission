import StudyKit
import SwiftUI
import WSTokens

/// The app's root: the welcome on a first launch, then the study screens once a copy of the
/// Quran is on the phone.
struct RootView: View {
  @Environment(Study.self) private var study
  @Environment(\.scenePhase) private var scenePhase

  var body: some View {
    ZStack {
      if !study.welcomed {
        Welcome().transition(.opacity)
      } else {
        switch study.stage {
        case .waiting:
          ThinkingStar(size: .large, label: "Getting the Quran", messages: [String(localized: "Getting the Quran")], quiet: 1)
            .transition(.opacity)
        case .failed:
          EmptyState("The Quran could not be loaded.") {
            Button("Try again") { Task { await study.retry() } }
              .glassAction(size: .small)
          }
          .frame(maxWidth: WSTokens.Screen.status)
          .pageGutter()
          .transition(.opacity)
        case .ready:
          StudyTabs().transition(.opacity)
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(WSTokens.Color.page.ignoresSafeArea())
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: study.welcomed)
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: study.stage)
    // The Quran is fetched behind the welcome, so it is often there once the welcome is read.
    .task { await study.start() }
    .onChange(of: scenePhase) { _, phase in
      if phase != .active { study.flush() }
    }
  }
}

/// The app's three tabs: the home, which the reader opens out of, the passage practiced, with
/// its two drills opening inside it, and what the person saved. Over them stand the sheets of suras, of the verses
/// practiced and of a word, each raised from any tab.
private struct StudyTabs: View {
  @Environment(Study.self) private var study

  var body: some View {
    @Bindable var study = study
    TabView(selection: $study.tab) {
      NavigationStack {
        HomeScreen()
          .navigationDestination(isPresented: $study.showsReader) { ReadScreen() }
      }
      .tabItem { Label("Home", systemImage: "house") }
      .tag(Study.Tab.home)
      NavigationStack(path: $study.drill) {
        PracticeScreen()
          .navigationDestination(for: Drill.self) { drill in
            switch drill {
            case .flashcards: FlashcardsScreen()
            case .choices: ChoicesScreen()
            }
          }
      }
      .tabItem { Label("Practice", systemImage: "rectangle.on.rectangle") }
      .tag(Study.Tab.practice)
      NavigationStack { SavedScreen() }
        .tabItem { Label("Saved", systemImage: "bookmark") }
        .tag(Study.Tab.saved)
    }
    .haptic(.selection, trigger: study.tab)
    .sheet(isPresented: $study.choosing) {
      PassageSheet().environment(study)
    }
    .sheet(isPresented: $study.ranging) {
      VersesSheet().environment(study)
    }
    // One sheet for whichever word is asked for, kept up while the word changes: raised by the
    // word itself, it would drop and rise again each time a word on it is tapped.
    .sheet(isPresented: Binding(get: { study.word != nil }, set: { if !$0 { study.word = nil } })) {
      WordSheet(asked: study.word).environment(study)
    }
  }
}
