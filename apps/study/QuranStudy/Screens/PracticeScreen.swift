import StudyKit
import SwiftUI
import WSTokens

/// Practice, opened out of the reader, on the ground the drills stand on: a card a drill, which
/// opens it, each with the words last answered right as a figure, a meter filled green as far
/// as those and red as far as the words last answered wrong, then the words missed and the roots
/// a known word belongs to; and under them the verses of the sura that are practiced, which
/// open on two wheels.
struct PracticeScreen: View {
  @Environment(Study.self) private var study

  var body: some View {
    ScrollView {
      VStack(spacing: WSTokens.Space.sm) {
        ForEach(Drill.allCases, id: \.self) { drill in
          card(drill)
        }
        verses
      }
      .drillColumn()
    }
    .drillGround()
    .studyBar()
  }

  private func card(_ drill: Drill) -> some View {
    let words = study.progress.score(drill, over: study.words)
    let roots = study.progress.rootScore(drill, among: study.words)
    return Button {
      study.path.append(drill == .flashcards ? .flashcards : .choices)
    } label: {
      VStack(alignment: .leading, spacing: WSTokens.Space.md) {
        ChevronTitle(drill == .flashcards ? String(localized: "Flashcards") : String(localized: "Choices"), forward: true)
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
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
      .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .combine)
  }

  /// The verses practiced, as a row that says them and opens the wheels that set them.
  private var verses: some View {
    Button {
      study.ranging = true
    } label: {
      HStack(spacing: WSTokens.Space.sm) {
        Text("Verses").role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        Spacer(minLength: WSTokens.Space.sm)
        Text(study.isWholeSura ? String(localized: "All") : String(localized: "\(study.passage.verses.lowerBound) to \(study.passage.verses.upperBound)"))
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
          .monospacedDigit()
        Image(systemName: "chevron.forward")
          .font(.footnote.weight(.semibold))
          .foregroundStyle(WSTokens.Color.ink3)
          .accessibilityHidden(true)
      }
      .padding(WSTokens.Space.md)
      .frame(maxWidth: .infinity)
      .glassSurface()
      .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .combine)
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
