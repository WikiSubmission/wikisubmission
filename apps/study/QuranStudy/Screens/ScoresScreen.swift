import StudyKit
import SwiftUI
import WSTokens

/// The passage's scores, a card a drill: a track filled green as far as the words last answered
/// right and red as far as those last answered wrong, then the counts, with the roots a known
/// word belongs to.
struct ScoresScreen: View {
  @Environment(Study.self) private var study

  var body: some View {
    ScrollView {
      VStack(spacing: WSTokens.Space.sm) {
        ForEach(Drill.allCases, id: \.self) { drill in
          card(drill)
        }
      }
      .frame(maxWidth: WSTokens.Screen.reading)
      .frame(maxWidth: .infinity)
      .pageGutter()
      .padding(.vertical, WSTokens.Space.md)
    }
    .pageBackground()
    .studyBar()
  }

  private func card(_ drill: Drill) -> some View {
    let words = study.progress.score(drill, over: study.words)
    let roots = study.progress.rootScore(drill, among: study.words)
    return VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      Group {
        switch drill {
        case .flashcards: Text("Flashcards")
        case .choices: Text("Choices")
        }
      }
      .role(WSTokens.Role.heading)
      .foregroundStyle(WSTokens.Color.ink1)
      .accessibilityAddTraits(.isHeader)
      track(words)
      HStack(alignment: .top, spacing: WSTokens.Space.lg) {
        fact("Known", "\(words.known) of \(words.total)")
        fact("Missed", "\(words.missed)")
        fact("Roots", "\(roots.known) of \(roots.total)")
      }
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .glassSurface()
  }

  /// The words known and the words missed as shares of one track.
  private func track(_ score: Score) -> some View {
    let total = CGFloat(max(score.total, 1))
    return Capsule()
      .fill(WSTokens.Color.hairline1)
      .frame(height: WSTokens.hairline * 6)
      .overlay(alignment: .leading) {
        GeometryReader { space in
          HStack(spacing: 0) {
            Rectangle().fill(WSTokens.Color.success).frame(width: space.size.width * CGFloat(score.known) / total)
            Rectangle().fill(WSTokens.Color.danger).frame(width: space.size.width * CGFloat(score.missed) / total)
          }
        }
      }
      .clipShape(Capsule())
      .accessibilityHidden(true)
  }

  /// A count: its number over its name.
  private func fact(_ name: LocalizedStringKey, _ value: LocalizedStringKey) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(value).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1).monospacedDigit()
      Text(name).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
    }
    .accessibilityElement(children: .combine)
  }
}
