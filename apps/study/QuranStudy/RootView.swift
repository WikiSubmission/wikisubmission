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
          StudyRoot().transition(.opacity)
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

/// The app's one screen, the reader, and what opens out of it: Practice with its two drills and
/// Saved on the reader's stack, and over them the sheets of suras, of the verses studied and of
/// a word. There are no tabs: each of these is reached from the reader and gives back to it.
private struct StudyRoot: View {
  @Environment(Study.self) private var study

  var body: some View {
    @Bindable var study = study
    NavigationStack(path: $study.path) {
      ReadScreen()
        .navigationDestination(for: Study.Place.self) { place in
          switch place {
          case .practice: PracticeScreen()
          case .flashcards: FlashcardsScreen()
          case .choices: ChoicesScreen()
          case .saved: SavedScreen()
          }
        }
    }
    .sheet(isPresented: $study.choosing) {
      PassageSheet().environment(study)
    }
    .sheet(isPresented: $study.ranging) {
      VersesSheet().environment(study)
    }
    .sheet(item: $study.word) { word in
      WordSheet(word: word).environment(study)
    }
  }
}
