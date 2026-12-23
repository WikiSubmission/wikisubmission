import StudyKit
import SwiftUI
import WSTokens

/// Every word a person starred, anywhere in the Quran, by sura: its verse, its meaning and
/// transliteration, its Arabic. A swipe removes the star.
struct StarredScreen: View {
  @Environment(Study.self) private var study
  /// The starred words as last read, nil until the first read comes back.
  @State private var words: [StudyWord]?

  private struct Sura: Identifiable {
    let number: Int
    let words: [StudyWord]
    var id: Int { number }
  }

  private var suras: [Sura] {
    Dictionary(grouping: words ?? [], by: \.key.chapter)
      .map { Sura(number: $0.key, words: $0.value) }
      .sorted { $0.number < $1.number }
  }

  var body: some View {
    List {
      if let words, words.isEmpty {
        EmptyState("No starred words.").emptyRow()
      }
      ForEach(suras) { sura in
        Section {
          ForEach(sura.words) { word in
            row(word)
              .swipeActions {
                Button("Remove", systemImage: "star.slash", role: .destructive) {
                  study.toggleStar(word.key)
                }
              }
          }
        } header: {
          Text("Sura \(sura.number)")
        }
        .panelRows()
      }
    }
    .groupedBackground()
    .navigationTitle("Starred")
    .navigationBarTitleDisplayMode(.inline)
    // Read as the screen comes into view and again whenever a star is set or removed.
    .task(id: study.progress.starred) { words = await study.starredWords() }
  }

  private func row(_ word: StudyWord) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
      Text(word.key.verse, format: .number)
        .role(WSTokens.Role.subhead)
        .foregroundStyle(WSTokens.Color.ink3)
        .monospacedDigit()
        .frame(minWidth: WSTokens.Space.lg, alignment: .leading)
        .accessibilityLabel("Verse \(word.key.verse)")
      VStack(alignment: .leading, spacing: 0) {
        Text(word.gloss).foregroundStyle(WSTokens.Color.ink1)
        if !word.transliteration.isEmpty {
          Text(word.transliteration).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
        }
      }
      Spacer(minLength: WSTokens.Space.sm)
      Text(word.arabic)
        .role(WSTokens.Role.arabic)
        .foregroundStyle(WSTokens.Color.ink1)
        .lineLimit(1)
    }
    .accessibilityElement(children: .combine)
  }
}
