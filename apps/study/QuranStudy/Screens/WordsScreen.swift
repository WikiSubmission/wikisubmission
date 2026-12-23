import StudyKit
import SwiftUI
import WSTokens

/// The passage's words, verse by verse: each verse a card, its number over its words.
struct WordsScreen: View {
  @Environment(Study.self) private var study
  @State private var verses: [VerseWords] = []

  private struct VerseWords: Identifiable {
    let verse: Int
    let words: [StudyWord]
    var id: Int { verse }
  }

  var body: some View {
    ScrollView {
      LazyVStack(spacing: WSTokens.Space.sm) {
        ForEach(verses) { verse in
          VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
            Text(verse.verse, format: .number)
              .role(WSTokens.Role.caption)
              .foregroundStyle(WSTokens.Color.ink3)
              .monospacedDigit()
              .accessibilityLabel("Verse \(verse.verse)")
            WordGrid(words: verse.words)
          }
          .padding(WSTokens.Space.md)
          .frame(maxWidth: .infinity, alignment: .leading)
          .glassSurface()
        }
      }
      .frame(maxWidth: WSTokens.Screen.reading)
      .frame(maxWidth: .infinity)
      .pageGutter()
      .padding(.vertical, WSTokens.Space.md)
    }
    // A new passage is read from its first verse.
    .id(study.passage)
    .pageBackground()
    .studyBar()
    .onChange(of: study.reading, initial: true) { group() }
  }

  /// The words by verse, grouped once for each read rather than each time the screen is drawn.
  private func group() {
    verses = Dictionary(grouping: study.words, by: \.key.verse)
      .map { VerseWords(verse: $0.key, words: $0.value.sorted { $0.key < $1.key }) }
      .sorted { $0.verse < $1.verse }
  }
}
