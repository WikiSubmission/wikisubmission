import StudyKit
import SwiftUI
import WSTokens

/// Shown once, on the first launch of the rebuilt app: that WikiSubmission now runs Quran Study,
/// and what of the person's came with them from the version before.
struct Welcome: View {
  @Environment(Study.self) private var study
  @State private var appeared = false

  private struct Kept: Identifiable {
    let title: String
    let detail: String
    var id: String { title }
  }

  /// What came with the person: their marks, where the old app left any, and what they hold of
  /// the app's products.
  private var kept: [Kept] {
    var rows: [Kept] = []
    if study.cameFromEarlier, !study.progress.isEmpty {
      rows.append(Kept(title: String(localized: "Your study"), detail: marks))
    }
    switch study.support {
    case .none:
      break
    case .subscribed:
      rows.append(Kept(title: String(localized: "Your subscription"), detail: String(localized: "Carried over")))
    case .lifetime:
      rows.append(Kept(title: String(localized: "Your purchase"), detail: String(localized: "Carried over")))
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
    return parts.isEmpty ? String(localized: "Carried over") : parts.formatted(.list(type: .and, width: .narrow))
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
            Text("A new Quran Study")
              .role(WSTokens.Role.display)
              .foregroundStyle(WSTokens.Color.ink1)
            Text("WikiSubmission now runs the app and has rebuilt it.")
              .role(WSTokens.Role.lead)
              .foregroundStyle(WSTokens.Color.ink2)
          }
          .entering(appeared, after: 0.2)
          if !kept.isEmpty {
            rows.entering(appeared, after: 0.5)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, WSTokens.Space.xl)
        .padding(.bottom, WSTokens.Space.md)
      }
      .scrollIndicators(.hidden)
      // Room either side for the card's edge, so the scroll's bounds at the page's margin never
      // trim it; the content keeps its place.
      .contentMargins(.horizontal, WSTokens.Space.sm, for: .scrollContent)
      .bareScrollEdges()
      .padding(.horizontal, -WSTokens.Space.sm)
      .scrollBounceBehavior(.basedOnSize)

      Button {
        study.finishWelcome()
      } label: {
        Text("Continue").frame(maxWidth: .infinity)
      }
      .primaryAction()
      .padding(.vertical, WSTokens.Space.md)
      .entering(appeared, after: 0.8)
    }
    .pageGutter(WSTokens.Space.xl)
    .frame(maxWidth: WSTokens.Screen.sheet, maxHeight: .infinity, alignment: .topLeading)
    .frame(maxWidth: .infinity)
    // The marks are read a moment after the welcome stands, so their card comes in where it goes.
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: kept.count)
    .onAppear { appeared = true }
  }

  private var rows: some View {
    VStack(spacing: 0) {
      ForEach(Array(kept.enumerated()), id: \.element.id) { index, row in
        if index > 0 {
          Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline)
            .padding(.leading, WSTokens.Space.md)
        }
        VStack(alignment: .leading, spacing: 0) {
          Text(row.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          Text(row.detail).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, WSTokens.Space.md)
        .padding(.vertical, WSTokens.Space.sm)
        .frame(minHeight: WSTokens.Space.hit)
        .accessibilityElement(children: .combine)
      }
    }
    .cardSurface()
  }
}
