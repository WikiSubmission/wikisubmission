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

/// The passage read, the two drills over it, what the person saved, and the passage's scores, each
/// its own tab, felt as a selection as the tab changes.
private struct StudyTabs: View {
  @Environment(Study.self) private var study

  var body: some View {
    @Bindable var study = study
    TabView(selection: $study.tab) {
      NavigationStack { ReadScreen() }
        .tabItem { Label("Read", systemImage: "book") }
        .tag(Study.Tab.read)
      NavigationStack { FlashcardsScreen() }
        .tabItem { Label("Flashcards", systemImage: "rectangle.on.rectangle") }
        .tag(Study.Tab.flashcards)
      NavigationStack { ChoicesScreen() }
        .tabItem { Label("Choices", systemImage: "checklist") }
        .tag(Study.Tab.choices)
      NavigationStack { SavedScreen() }
        .tabItem { Label("Saved", systemImage: "bookmark") }
        .tag(Study.Tab.saved)
      NavigationStack { ScoresScreen() }
        .tabItem { Label("Scores", systemImage: "chart.bar") }
        .tag(Study.Tab.scores)
    }
    .haptic(.selection, trigger: study.tab)
    // One sheet of suras over the tabs, raised by any screen's title.
    .sheet(isPresented: $study.choosing) {
      PassageSheet().environment(study)
    }
    .sheet(isPresented: $study.ranging) {
      VersesSheet().environment(study)
    }
  }
}
