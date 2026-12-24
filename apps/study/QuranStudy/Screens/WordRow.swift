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

/// Words as one tall group of rows (`WordRow`) parted by hairlines, on the solid surface a tall
/// group of rows takes everywhere, since glass under one casts a shadow that a scroll view cuts:
/// a root's words on a word's sheet, the words missed on Practice. A row tapped is handed back;
/// the one `marked` stands on the wash.
struct WordRows: View {
  let words: [StudyWord]
  /// Where a word stands, as the list it is in says it.
  let place: (StudyWord) -> String
  var marked: WordKey?
  let open: (StudyWord) -> Void

  var body: some View {
    LazyVStack(spacing: 0) {
      ForEach(words) { word in
        Button {
          open(word)
        } label: {
          WordRow(word: word, place: place(word))
            .padding(.horizontal, WSTokens.Space.md)
            .padding(.vertical, WSTokens.Space.sm)
            .background(word.key == marked ? WSTokens.Color.accentWash : .clear)
        }
        .buttonStyle(.plain)
        if word.id != words.last?.id {
          Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline).padding(.leading, WSTokens.Space.md)
        }
      }
    }
    .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .solidSurface()
  }
}

/// A heading over a group of words with how many there are after it, in the third ink.
struct CountedHeading: View {
  let title: LocalizedStringKey
  let count: Int

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.xs) {
      Text(title).role(WSTokens.Role.heading).foregroundStyle(WSTokens.Color.ink1)
      Text(count, format: .number).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3).monospacedDigit()
    }
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isHeader)
  }
}

/// A word as a tile of glass, where words are kept as a collection (the starred words): where
/// it stands small in the third ink, then the word in the Quran's face over how it is said and
/// what it means, centered as a card of the drills shows it.
struct WordTile: View {
  let word: StudyWord
  /// The Arabic's size as Dynamic Type scales it, for the room above its letters.
  @ScaledMetric(relativeTo: .title2) private var arabicSize = WordTile.arabicSize

  private static let arabicSize = WSTokens.Role.arabic.size * 1.75

  var body: some View {
    VStack(spacing: WSTokens.Space.xs) {
      Text(verbatim: word.key.verseRef.description)
        .role(WSTokens.Role.subhead)
        .foregroundStyle(WSTokens.Color.ink3)
        .monospacedDigit()
        .frame(maxWidth: .infinity, alignment: .leading)
      Text(word.arabic)
        .font(.custom(WSTokens.quranFace, size: Self.arabicSize, relativeTo: .title2))
        .foregroundStyle(WSTokens.Color.ink1)
        .lineLimit(1)
        .minimumScaleFactor(0.5)
        .padding(.top, -arabicSize * WSTokens.quranUnusedAscent)
      if !word.transliteration.isEmpty {
        Text(word.transliteration)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
      }
      Text(word.gloss)
        .role(WSTokens.Role.label)
        .foregroundStyle(WSTokens.Color.ink1)
        .multilineTextAlignment(.center)
        .lineLimit(2, reservesSpace: true)
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity)
    .glassSurface()
    .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .accessibilityElement(children: .combine)
  }
}
