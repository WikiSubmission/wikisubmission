import StudyKit
import SwiftUI
import WSTokens

/// A word as a row: where it stands at the leading edge, its meaning over how it is said, and
/// its Arabic at the trailing edge. The starred words and a root's words are both set in it.
struct WordRow: View {
  let word: StudyWord
  /// Where the word stands, as the list it is in says it: a verse's number under a sura's
  /// heading, or the whole address.
  let place: String

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
      Text(place)
        .role(WSTokens.Role.subhead)
        .foregroundStyle(WSTokens.Color.ink3)
        .monospacedDigit()
        .frame(minWidth: WSTokens.Space.xl, alignment: .leading)
      VStack(alignment: .leading, spacing: 2) {
        Text(word.gloss).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          .multilineTextAlignment(.leading)
        if !word.transliteration.isEmpty {
          Text(word.transliteration).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
        }
      }
      Spacer(minLength: WSTokens.Space.sm)
      Text(word.arabic)
        .role(WSTokens.Role.arabic)
        .foregroundStyle(WSTokens.Color.ink1)
        .lineLimit(1)
    }
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }
}
