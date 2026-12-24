import StudyKit
import SwiftUI
import WSTokens

/// Shown once, on the first launch of the rebuilt app, as a book's title page: the title over
/// the head's rule, as a tab's page opens, then that WikiSubmission now runs Quran Study, typed
/// in the slanted hand, then a numbered ledger of what is in the app and what of the person's
/// came with them from the version before, and Continue at the page's foot, which fades the
/// page into the app.
struct Welcome: View {
  @Environment(Study.self) private var study
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var appeared = false
  /// Set by Continue: the page fades before the app stands.
  @State private var leaving = false
  /// How much of the lead is typed.
  @State private var typed = 0

  private struct Row: Identifiable {
    let title: String
    let detail: String
    var id: String { title }
  }

  /// What is in the app, then what came with the person: their marks, where the old app left
  /// any, and what they hold of the app's products.
  private var rows: [Row] {
    var rows = [
      Row(title: String(localized: "Word by word"),
        detail: String(localized: "Every verse with its words, their meanings and their roots.")),
      Row(title: String(localized: "Two drills"),
        detail: String(localized: "Flashcards and choices over any sura or passage.")),
    ]
    if study.cameFromEarlier, !study.progress.isEmpty {
      rows.append(Row(title: String(localized: "Your study"), detail: marks))
    }
    switch study.support {
    case .none:
      break
    case .subscribed:
      rows.append(Row(title: String(localized: "Your subscription"), detail: String(localized: "Carried over.")))
    case .lifetime:
      rows.append(Row(title: String(localized: "Your purchase"), detail: String(localized: "Carried over.")))
    }
    return rows
  }

  /// The marks by their counts, leaving out a kind there is none of.
  private var marks: String {
    let progress = study.progress
    let answered = Set(progress.flashcards.keys).union(progress.choices.keys).count
    var parts: [String] = []
    if answered > 0 {
      parts.append(answered == 1 ? String(localized: "1 word answered") : String(localized: "\(answered) words answered"))
    }
    if !progress.starred.isEmpty {
      parts.append(String(localized: "\(progress.starred.count) starred"))
    }
    if !progress.bookmarks.isEmpty {
      let count = progress.bookmarks.count
      parts.append(count == 1 ? String(localized: "1 bookmark") : String(localized: "\(count) bookmarks"))
    }
    return parts.isEmpty ? String(localized: "Carried over.") : parts.formatted(.list(type: .and, width: .narrow))
  }

  private static let title = String(localized: "A new Quran Study")
  private static let lead = String(localized: "WikiSubmission now runs the app and has rebuilt it.")

  /// When each part enters, in seconds after the welcome appears: the title, the lead typed
  /// after it, then the rows.
  private enum Cue {
    static let title = 0.2
    static let lead = title + 0.5
    static let rows = lead + 1.2
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.xl) {
          VStack(alignment: .leading, spacing: WSTokens.Space.md) {
            Text(lettered: Self.title)
              .role(Script.display)
              .foregroundStyle(Tint.ink1)
              .accessibilityLabel(Self.title)
              .accessibilityAddTraits(.isHeader)
            HeadRule()
            TypedText(text: Self.lead, shown: typed)
              .role(Script.lead)
              .foregroundStyle(Tint.ink2)
              .fixedSize(horizontal: false, vertical: true)
          }
          .entering(appeared, after: Cue.title)
          // The ledger stands under the lead, as a page's text follows its title, and the
          // page's foot is left empty over Continue.
          VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
              VStack(alignment: .leading, spacing: 0) {
                Rule()
                HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.md) {
                  Text(index + 1, format: .number)
                    .role(Script.small, weight: .semibold)
                    .foregroundStyle(Tint.rubric)
                    .monospacedDigit()
                    .accessibilityHidden(true)
                  VStack(alignment: .leading, spacing: 2) {
                    Text(row.title).role(Script.label, weight: .semibold).foregroundStyle(Tint.ink1)
                    Text(row.detail).role(Script.note).foregroundStyle(Tint.ink2)
                      .fixedSize(horizontal: false, vertical: true)
                  }
                }
                .padding(.vertical, WSTokens.Space.md)
              }
              .accessibilityElement(children: .combine)
              .entering(appeared, after: Cue.rows + Double(index) * 0.22)
            }
            Rule().entering(appeared, after: Cue.rows + Double(rows.count) * 0.22, rise: false)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, WSTokens.Space.xl)
        .padding(.bottom, WSTokens.Space.sm)
      }
      .scrollIndicators(.hidden)
      .scrollBounceBehavior(.basedOnSize)

      Button(action: go) {
        Text("Continue").frame(maxWidth: .infinity)
      }
      .inkAction(feel: .success)
      .padding(.vertical, WSTokens.Space.md)
      .entering(appeared, after: Cue.rows + Double(rows.count) * 0.22)
    }
    .pageGutter(WSTokens.Space.xl)
    .frame(maxWidth: WSTokens.Screen.sheet, maxHeight: .infinity, alignment: .topLeading)
    .frame(maxWidth: .infinity)
    .opacity(leaving ? 0 : 1)
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: leaving)
    // The marks are read a moment after the welcome stands, so their row comes in where it goes.
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: rows.count)
    .paperGround()
    .onAppear { appeared = true }
    .task {
      if !reduceMotion { try? await Task.sleep(for: .seconds(Cue.lead)) }
      await TypedText.type(Self.lead, into: $typed, instantly: reduceMotion)
    }
  }

  /// The page fades, then the app stands. Under Reduce Motion the app stands at once.
  private func go() {
    guard !leaving else { return }
    guard !reduceMotion else {
      study.finishWelcome()
      return
    }
    leaving = true
    Task {
      try? await Task.sleep(for: .seconds(WSTokens.Motion.settle))
      study.finishWelcome()
    }
  }
}
