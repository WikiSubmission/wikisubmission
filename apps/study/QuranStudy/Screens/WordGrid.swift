import StudyKit
import SwiftUI
import WSTokens

/// A verse's words, read right to left as the Arabic runs: each word's Arabic, its
/// transliteration and its meaning, in the manner of the WikiSubmission app's `WordsRow` but with
/// more room, since here the words are what is studied rather than a verse's aside. A word tapped
/// shows itself larger with its root, and can be starred there.
struct WordGrid: View {
  let words: [StudyWord]
  @Environment(Study.self) private var study
  @State private var glance: StudyWord?
  /// The grid's width, once laid out, which the columns are fitted to.
  @State private var width: CGFloat = 0
  /// The Arabic's size as Dynamic Type scales it, for the room above its letters.
  @ScaledMetric(relativeTo: .title2) private var arabicSize = WSTokens.Role.arabic.size

  /// The narrowest a column may be, and the gap between columns: wide enough that most meanings
  /// stand on one line or two, where four narrow columns broke them over three and four and the
  /// verse read as crowded.
  private static let narrowest = WSTokens.Space.hit * 2
  private static let gap = WSTokens.Space.md

  /// As many columns as fit at the narrowest, three to a phone.
  private var columns: [GridItem] {
    let count = width > 0 ? max(2, Int((width + Self.gap) / (Self.narrowest + Self.gap))) : 3
    return Array(repeating: GridItem(.flexible(), spacing: Self.gap, alignment: .top), count: count)
  }

  var body: some View {
    LazyVGrid(columns: columns, alignment: .trailing, spacing: WSTokens.Space.lg) {
      ForEach(words) { word in
        Button {
          glance = word
        } label: {
          cell(word)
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
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
  }

  /// Each word against its cell's right edge, its transliteration and meaning beneath it on the
  /// same edge, so a row reads from the right.
  private func cell(_ word: StudyWord) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(word.arabic)
        .role(WSTokens.Role.arabic)
        .foregroundStyle(WSTokens.Color.ink1)
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .padding(.top, -arabicSize * WSTokens.quranUnusedAscent)
        .padding(.bottom, WSTokens.Space.xs)
      HStack(spacing: WSTokens.Space.xs / 2) {
        Text(word.transliteration)
          .lineLimit(1)
          .minimumScaleFactor(0.8)
        if study.isStarred(word.key) {
          Image(systemName: "star.fill").imageScale(.small).accessibilityLabel("Starred")
        }
      }
      .role(WSTokens.Role.caption)
      .foregroundStyle(WSTokens.Color.ink3)
      Text(word.gloss)
        .role(WSTokens.Role.subhead)
        .foregroundStyle(WSTokens.Color.ink1)
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
    }
    .frame(maxWidth: .infinity, alignment: .topLeading)
    // The word glanced at stands on the wash.
    .background {
      if glance == word {
        RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous)
          .fill(WSTokens.Color.accentWash)
          .padding(-WSTokens.Space.xs / 2)
      }
    }
    .contentShape(Rectangle())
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
