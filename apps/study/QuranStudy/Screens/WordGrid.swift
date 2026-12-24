import StudyKit
import SwiftUI
import WSTokens

/// A verse's words, read right to left as the Arabic runs and flowed as a line of text is: each
/// word as wide as its own Arabic and meaning need, so a line's words fall unevenly, where a grid
/// of equal columns read as a table. The Arabic stands large over its transliteration and its
/// meaning, since here the words are what is studied. A word tapped shows itself with its root,
/// and can be starred there.
struct WordGrid: View {
  let words: [StudyWord]
  @Environment(Study.self) private var study
  @State private var glance: StudyWord?
  /// The Arabic's size as Dynamic Type scales it, for the room above its letters.
  @ScaledMetric(relativeTo: .title2) private var arabicSize = WordGrid.arabicSize

  /// The Arabic half again the reading role's.
  private static let arabicSize = WSTokens.Role.arabic.size * 1.5
  private static var arabic: Font { .custom(WSTokens.quranFace, size: arabicSize, relativeTo: .title2) }
  /// The widest a word may stand, past which its meaning takes a second line: about half a
  /// phone's line, so a long meaning never takes a line to itself.
  private static let widest = WSTokens.Space.hit * 3.5

  var body: some View {
    FlowLayout(spacing: WSTokens.Space.lg, lineSpacing: WSTokens.Space.lg) {
      ForEach(words) { word in
        Button {
          glance = word
        } label: {
          NoWider(than: Self.widest) { cell(word) }
        }
        .buttonStyle(.plain)
        .popover(isPresented: Binding(get: { glance == word }, set: { if !$0 { glance = nil } })) {
          WordGlance(word: word)
            .environment(study)
            .presentationCompactAdaptation(.popover)
        }
      }
    }
    .environment(\.layoutDirection, .rightToLeft)
    .frame(maxWidth: .infinity)
  }

  /// A word against its own right edge, its transliteration and meaning beneath it on the same
  /// edge, so a line reads from the right.
  private func cell(_ word: StudyWord) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(word.arabic)
        .font(Self.arabic)
        .foregroundStyle(WSTokens.Color.ink1)
        .lineLimit(1)
        .fixedSize()
        .padding(.top, -arabicSize * WSTokens.quranUnusedAscent)
        .padding(.bottom, WSTokens.Space.xs)
      HStack(spacing: WSTokens.Space.xs / 2) {
        Text(word.transliteration).lineLimit(1)
        if study.isStarred(word.key) {
          Image(systemName: "star.fill").imageScale(.small).accessibilityLabel("Starred")
        }
      }
      .role(WSTokens.Role.subhead)
      .foregroundStyle(WSTokens.Color.ink3)
      Text(word.gloss)
        .role(WSTokens.Role.label)
        .foregroundStyle(WSTokens.Color.ink1)
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
    }
    // The word glanced at stands on the wash.
    .background {
      if glance == word {
        RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous)
          .fill(WSTokens.Color.accentWash)
          .padding(-WSTokens.Space.xs)
      }
    }
    .contentShape(Rectangle())
  }
}

/// A view at its own width up to a limit, and at the limit, as tall as it then needs, past it:
/// a frame's `maxWidth` would report the width but not the height the wrapped text takes.
private struct NoWider: Layout {
  let limit: CGFloat

  init(than limit: CGFloat) { self.limit = limit }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    guard let view = subviews.first else { return .zero }
    let width = min(limit, proposal.width ?? limit)
    let ideal = view.sizeThatFits(.unspecified)
    return ideal.width <= width ? ideal : view.sizeThatFits(ProposedViewSize(width: width, height: nil))
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
  }
}

/// A word on a tap: itself larger, its transliteration, its meaning and its root, and the star.
private struct WordGlance: View {
  let word: StudyWord
  @Environment(Study.self) private var study

  var body: some View {
    let starred = study.isStarred(word.key)
    VStack(spacing: WSTokens.Space.xs) {
      Text(word.arabic)
        .role(WSTokens.Role.arabic)
        .foregroundStyle(WSTokens.Color.ink1)
      if !word.transliteration.isEmpty {
        Text(word.transliteration).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
      }
      Text(word.gloss)
        .role(WSTokens.Role.label)
        .foregroundStyle(WSTokens.Color.ink1)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
      if let root = word.root, !root.isEmpty {
        Text("Root \(root)").role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink2)
      }
      Button(starred ? "Starred" : "Star", systemImage: starred ? "star.fill" : "star") {
        study.toggleStar(word.key)
      }
      .glassAction(size: .small)
      .padding(.top, WSTokens.Space.xs)
    }
    .padding(WSTokens.Space.md)
    .environment(\.layoutDirection, .leftToRight)
  }
}
