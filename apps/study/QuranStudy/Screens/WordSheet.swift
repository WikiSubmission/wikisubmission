import StudyKit
import SwiftUI
import WSTokens

/// A word in a sheet that stands at half the screen and opens to the whole of it: the word
/// large over how it is said and what it means, with its star in the bar; then its root and the
/// verse it stands in, which opens in the reader; then, drawn up, every word of the Quran from
/// the same root, each opening its verse.
struct WordSheet: View {
  let word: StudyWord
  @Environment(Study.self) private var study
  @Environment(\.dismiss) private var dismiss
  /// The root's words and the word's verse, nil until they are read.
  @State private var family: [StudyWord]?
  @State private var verse: StudyVerse?

  /// How many of a root's words are listed: a common root has thousands, and the count says so.
  private static let listed = 200

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          VStack(spacing: WSTokens.Space.sm) {
            WordFace(word: word)
            Text(word.gloss)
              .role(WSTokens.Role.title)
              .foregroundStyle(WSTokens.Color.ink1)
              .multilineTextAlignment(.center)
              .fixedSize(horizontal: false, vertical: true)
          }
          .frame(maxWidth: .infinity)
          .padding(.top, WSTokens.Space.sm)
          about
          related
        }
        .pageGutter()
        .padding(.bottom, WSTokens.Space.lg)
      }
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) {
          Button("Close", systemImage: "xmark") { dismiss() }
        }
        ToolbarItem(placement: .topBarTrailing) { StarButton(word: word.key) }
      }
    }
    .presentationDetents([.medium, .large])
    .task(id: word.key) {
      verse = await study.verse(at: word.key.verseRef)
      family = await study.family(of: word)
    }
  }

  /// The word's root and its verse, a card of two rows.
  private var about: some View {
    VStack(spacing: 0) {
      if let root = word.root, !root.trimmingCharacters(in: .whitespaces).isEmpty {
        HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
          Text("Root").role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          Spacer(minLength: WSTokens.Space.sm)
          Text(root).role(WSTokens.Role.arabic).foregroundStyle(WSTokens.Color.ink1)
            .environment(\.layoutDirection, .rightToLeft)
        }
        .padding(WSTokens.Space.md)
        .accessibilityElement(children: .combine)
        Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline).padding(.leading, WSTokens.Space.md)
      }
      Button {
        go(to: word.key.verseRef)
      } label: {
        VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
          ChevronTitle(String(localized: "Verse \(word.key.verseRef.description)"), forward: true)
            .role(WSTokens.Role.label)
            .foregroundStyle(WSTokens.Color.ink1)
            .monospacedDigit()
          if let verse {
            Text(verse.plainEnglish)
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink2)
              .multilineTextAlignment(.leading)
              .lineLimit(4)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(WSTokens.Space.md)
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
    }
    // Solid, as the list under it is, so the sheet's two cards are one surface.
    .solidSurface()
  }

  /// Every word from the same root, under how many there are.
  @ViewBuilder private var related: some View {
    if let family, family.count > 1 {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        CountedHeading(title: "From this root", count: family.count)
        WordRows(words: Array(family.prefix(Self.listed)), place: { $0.key.verseRef.description }, marked: word.key) {
          go(to: $0.key.verseRef)
        }
        if family.count > Self.listed {
          Text("The first \(Self.listed) are listed.")
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink3)
        }
      }
    }
  }

  private func go(to verse: VerseRef) {
    Task { await study.open(verse) }
  }
}
