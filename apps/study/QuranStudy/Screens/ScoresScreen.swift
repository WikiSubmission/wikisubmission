import StudyKit
import SwiftUI
import WSTokens

/// The passage's scores, a drill at a time: the words last answered right, those last answered
/// wrong, and the roots a known word belongs to.
struct ScoresScreen: View {
  @Environment(Study.self) private var study

  var body: some View {
    List {
      ForEach(Drill.allCases, id: \.self) { drill in
        let words = study.progress.score(drill, over: study.words)
        let roots = study.progress.rootScore(drill, among: study.words)
        Section {
          count("Known", "\(words.known) of \(words.total)")
          count("Missed", "\(words.missed)")
          count("Roots known", "\(roots.known) of \(roots.total)")
        } header: {
          switch drill {
          case .flashcards: Text("Flashcards")
          case .choices: Text("Choices")
          }
        }
        .panelRows()
      }
    }
    .groupedBackground()
    .studyBar()
  }

  /// A count as a row: its name, and its number in the third ink at the trailing end.
  private func count(_ name: LocalizedStringKey, _ value: LocalizedStringKey) -> some View {
    LabeledContent {
      Text(value).foregroundStyle(WSTokens.Color.ink3).monospacedDigit()
    } label: {
      Text(name).foregroundStyle(WSTokens.Color.ink1)
    }
  }
}
