import StudyKit
import SwiftUI
import WSTokens

/// Shown once, on the first launch of the rebuilt app, over the drawing the WikiSubmission app's
/// own onboarding opens on: that WikiSubmission now runs Quran Study, what is in it, and what of
/// the person's came with them from the version before. Continue goes through the door into the
/// app.
struct Welcome: View {
  @Environment(Study.self) private var study
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var appeared = false
  /// Set by Continue: the words fade while the drawing goes through its door.
  @State private var leaving = false
  @State private var route: OnboardingBackdrop.Route = .resting(.entrance)

  private struct Row: Identifiable {
    let symbol: String
    let title: String
    let detail: String
    var id: String { title }
  }

  /// What is in the app, then what came with the person: their marks, where the old app left
  /// any, and what they hold of the app's products.
  private var rows: [Row] {
    var rows = [
      Row(
        symbol: "book", title: String(localized: "Word by word"),
        detail: String(localized: "Every verse with its words, their meanings and their roots.")),
      Row(
        symbol: "rectangle.on.rectangle", title: String(localized: "Two drills"),
        detail: String(localized: "Flashcards and choices over any sura or passage.")),
    ]
    if study.cameFromEarlier, !study.progress.isEmpty {
      rows.append(Row(symbol: "star", title: String(localized: "Your study"), detail: marks))
    }
    switch study.support {
    case .none:
      break
    case .subscribed:
      rows.append(Row(symbol: "checkmark.seal", title: String(localized: "Your subscription"), detail: String(localized: "Carried over.")))
    case .lifetime:
      rows.append(Row(symbol: "checkmark.seal", title: String(localized: "Your purchase"), detail: String(localized: "Carried over.")))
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

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        Text("A new Quran Study")
          .role(WSTokens.Role.display)
          .foregroundStyle(WSTokens.Color.ink1)
          .accessibilityAddTraits(.isHeader)
          .entering(appeared, after: 0.4)
        Text("WikiSubmission now runs the app and has rebuilt it.")
          .role(WSTokens.Role.lead)
          .foregroundStyle(WSTokens.Color.ink2)
          .entering(appeared, after: 0.6)
      }
      .padding(.top, WSTokens.Space.xl)
      .padding(.bottom, WSTokens.Space.lg)

      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
            HStack(alignment: .top, spacing: WSTokens.Space.md) {
              // The symbol bare, in the accent, as a What's New feature's is.
              Image(systemName: row.symbol)
                .role(WSTokens.Role.heading)
                .foregroundStyle(WSTokens.Color.accent)
                .frame(width: WSTokens.Space.hitSm)
                .accessibilityHidden(true)
              VStack(alignment: .leading, spacing: 2) {
                Text(row.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
                Text(row.detail).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
                  .fixedSize(horizontal: false, vertical: true)
              }
            }
            .accessibilityElement(children: .combine)
            .entering(appeared, after: 0.9 + Double(index) * 0.22)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, WSTokens.Space.sm)
      }
      .scrollIndicators(.hidden)
      .scrollBounceBehavior(.basedOnSize)

      Button(action: go) {
        Text("Continue").frame(maxWidth: .infinity)
      }
      .primaryAction(feel: .success)
      .padding(.vertical, WSTokens.Space.md)
      .entering(appeared, after: 0.9 + Double(rows.count) * 0.22)
    }
    .pageGutter(WSTokens.Space.xl)
    .frame(maxWidth: WSTokens.Screen.sheet, maxHeight: .infinity, alignment: .topLeading)
    .frame(maxWidth: .infinity)
    .opacity(leaving ? 0 : 1)
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.form), value: leaving)
    // The marks are read a moment after the welcome stands, so their row comes in where it goes.
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: rows.count)
    .background(alignment: .top) {
      GeometryReader { proxy in
        OnboardingBackdrop(route: route, crossing: leaving)
          .frame(height: proxy.size.height * 0.6)
      }
      .ignoresSafeArea()
    }
    .onAppear { appeared = true }
  }

  /// The words fade and the drawing goes through its door, then the app stands. Under Reduce
  /// Motion the app stands at once.
  private func go() {
    guard !leaving else { return }
    guard !reduceMotion else {
      study.finishWelcome()
      return
    }
    leaving = true
    route = route.advancing(to: .passage, at: .now)
    Task {
      try? await Task.sleep(for: .seconds(WSTokens.Motion.form + 0.24))
      study.finishWelcome()
    }
  }
}
