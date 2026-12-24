import StudyKit
import SwiftUI
import WSTokens

/// A word as a row: where it stands at the leading edge, its meaning over how it is said, and
/// its Arabic at the trailing edge.
struct WordRow: View {
  let word: StudyWord
  /// Where the word stands, as the list it is in says it: a verse's number under a sura's
  /// heading, the whole address, or how often it comes.
  let place: String
  /// The Arabic's size as Dynamic Type scales it, for the room above its letters.
  @ScaledMetric(relativeTo: .title2) private var arabicSize = WSTokens.Role.arabic.size

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
      Text(place)
        .role(Script.small, weight: .semibold)
        .foregroundStyle(Tint.rubric)
        .monospacedDigit()
        .frame(minWidth: WSTokens.Space.xl, alignment: .leading)
      VStack(alignment: .leading, spacing: 2) {
        Text(word.gloss).role(Script.label).foregroundStyle(Tint.ink1)
          .multilineTextAlignment(.leading)
        if !word.transliteration.isEmpty {
          Text(word.transliteration).role(Script.said).foregroundStyle(Tint.ink3)
        }
      }
      Spacer(minLength: WSTokens.Space.sm)
      Text(word.arabic)
        .role(WSTokens.Role.arabic)
        .foregroundStyle(Tint.ink1)
        .lineLimit(1)
        // The face's unused room over its line, which stood every row a third taller.
        .padding(.top, -arabicSize * WSTokens.quranUnusedAscent)
    }
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }
}

/// Words as a ledger: one row each (`WordRow`) on the page itself, a rule over the first and
/// under every one. A row tapped is handed back; the one `marked` stands on the rubric's wash.
struct WordRows: View {
  let words: [StudyWord]
  /// Where a word stands, as the list it is in says it.
  let place: (StudyWord) -> String
  var marked: WordKey?
  let open: (StudyWord) -> Void

  var body: some View {
    LazyVStack(spacing: 0) {
      Rule()
      ForEach(words) { word in
        Button {
          open(word)
        } label: {
          WordRow(word: word, place: place(word))
            .padding(.vertical, WSTokens.Space.sm)
            .background(word.key == marked ? Tint.rubricWash : .clear)
        }
        .buttonStyle(.plain)
        Rule()
      }
    }
  }
}

/// A word as a leaf, where words are kept as a collection (the starred words): where it stands
/// in the rubric, then the word in the Quran's face over how it is said and what it means.
struct WordTile: View {
  let word: StudyWord
  /// The Arabic's size as Dynamic Type scales it, for the room above its letters.
  @ScaledMetric(relativeTo: .title2) private var arabicSize = WordTile.arabicSize

  private static let arabicSize = WSTokens.Role.arabic.size * 1.75

  var body: some View {
    VStack(spacing: WSTokens.Space.xs) {
      Address(word.key.verseRef.description)
        .frame(maxWidth: .infinity, alignment: .leading)
      Text(word.arabic)
        .font(.custom(WSTokens.quranFace, size: Self.arabicSize, relativeTo: .title2))
        .foregroundStyle(Tint.ink1)
        .lineLimit(1)
        .minimumScaleFactor(0.5)
        .padding(.top, -arabicSize * WSTokens.quranUnusedAscent)
      if !word.transliteration.isEmpty {
        Text(word.transliteration)
          .role(Script.said)
          .foregroundStyle(Tint.ink3)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
      }
      Text(word.gloss)
        .role(Script.label)
        .foregroundStyle(Tint.ink1)
        .multilineTextAlignment(.center)
        .lineLimit(2, reservesSpace: true)
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity)
    .leaf()
    .contentShape(leafShape)
    .accessibilityElement(children: .combine)
  }
}
