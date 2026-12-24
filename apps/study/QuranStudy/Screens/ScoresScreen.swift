import StudyKit
import SwiftUI
import WSTokens

/// The passage's scores, a card a drill, on the ground the drills stand on: the drill's name,
/// which opens it, the words last answered right as a figure, a meter filled green as far as
/// those and red as far as the words last answered wrong, then the words missed and the roots a
/// known word belongs to.
struct ScoresScreen: View {
  @Environment(Study.self) private var study

  var body: some View {
    ScrollView {
      VStack(spacing: WSTokens.Space.sm) {
        ForEach(Drill.allCases, id: \.self) { drill in
          card(drill)
        }
      }
      .drillColumn()
    }
    .drillGround()
    .studyBar()
  }

  private func card(_ drill: Drill) -> some View {
    let words = study.progress.score(drill, over: study.words)
    let roots = study.progress.rootScore(drill, among: study.words)
    return VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      Button {
        study.tab = drill == .flashcards ? .flashcards : .choices
      } label: {
        ChevronTitle(drill == .flashcards ? String(localized: "Flashcards") : String(localized: "Choices"), forward: true)
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
          .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .accessibilityAddTraits(.isHeader)
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.xs) {
          Text(words.known, format: .number)
            .role(WSTokens.Role.numeral)
            .foregroundStyle(WSTokens.Color.ink1)
            .monospacedDigit()
            .contentTransition(.numericText())
          Text("of \(words.total) known")
            .role(WSTokens.Role.subhead)
            .foregroundStyle(WSTokens.Color.ink2)
            .monospacedDigit()
        }
        .accessibilityElement(children: .combine)
        meter(words)
      }
      HStack(alignment: .top, spacing: WSTokens.Space.lg) {
        fact("Missed", "\(words.missed)")
        fact("Roots", "\(roots.known) of \(roots.total)")
      }
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .glassSurface()
  }

  /// The words known and the words missed as shares of one meter.
  private func meter(_ score: Score) -> some View {
    let total = CGFloat(max(score.total, 1))
    return Capsule()
      .fill(WSTokens.Color.hairline1)
      .frame(height: WSTokens.Space.xs)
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
