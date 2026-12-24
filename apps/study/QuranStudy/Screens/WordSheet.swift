import StudyKit
import SwiftUI
import WSTokens

/// A word in a sheet that stands at half the screen and opens to the whole of it: the word
/// large over how it is said and what it means, with its star in the bar; its root as a card
/// that opens the root's page inside the sheet; then, drawn up, the verse it stands in, in
/// English over its words as the reader flows them, the word itself on the wash. Each of those
/// words changes the sheet to itself, so a person walks a verse word by word without leaving
/// it, and the verse's heading opens it in the reader. The sheet stays up while its word
/// changes, since a sheet raised for each word would drop and rise between them.
struct WordSheet: View {
  @Environment(Study.self) private var study
  @Environment(\.dismiss) private var dismiss
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  /// The word shown: the one the sheet was raised for, then each one asked for while it is up.
  /// Kept here so it still stands while the sheet goes down after the word is let go.
  @State private var word: StudyWord?
  /// The word's verse and that verse's words, nil until they are read.
  @State private var verse: StudyVerse?
  @State private var neighbors: [StudyWord]?
  /// The root's page, where it is open over the word.
  @State private var path: [StudyRoot] = []

  init(asked: StudyWord?) {
    _word = State(initialValue: asked)
  }

  var body: some View {
    NavigationStack(path: $path) {
      ZStack {
        if let word {
          ScrollView {
            VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
              head(word)
              if let root = study.root(of: word) { rootCard(root) }
              inVerse(word)
            }
            .pageGutter()
            .padding(.bottom, WSTokens.Space.lg)
          }
          // A new word is a new page: from its top, crossed to and not slid.
          .id(word.key)
          .transition(.opacity)
        }
      }
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) {
          Button("Close", systemImage: "xmark") { dismiss() }
        }
        if let word {
          ToolbarItem(placement: .topBarTrailing) { StarButton(word: word.key) }
        }
      }
      .navigationDestination(for: StudyRoot.self) { RootScreen(root: $0) }
    }
    .presentationDetents([.medium, .large])
    .onChange(of: study.word) { _, asked in
      guard let asked, asked != word else { return }
      // A word picked on the root's page comes back to the word's own.
      path = []
      withAnimation(reduceMotion ? nil : WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { word = asked }
    }
    .task(id: word?.key) {
      guard let word else { return }
      await study.loadRoots()
      let ref = word.key.verseRef
      verse = await study.verse(at: ref)
      neighbors = await study.words(in: ref)
    }
  }

  private func head(_ word: StudyWord) -> some View {
    VStack(spacing: WSTokens.Space.sm) {
      WordFace(word: word)
      Text(word.gloss)
        .role(WSTokens.Role.title)
        .foregroundStyle(WSTokens.Color.ink1)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
    }
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .combine)
  }

  /// The word's root as a card: its letters, the meaning most of its words carry and how many
  /// they are, opening the root's page.
  private func rootCard(_ root: StudyRoot) -> some View {
    Button {
      path = [root]
    } label: {
      HStack(spacing: WSTokens.Space.md) {
        RootLetters(root: root, scale: 1.5)
        VStack(alignment: .leading, spacing: 2) {
          Text(root.gloss.isEmpty ? String(localized: "Root") : root.gloss)
            .role(WSTokens.Role.label)
            .foregroundStyle(WSTokens.Color.ink1)
            .multilineTextAlignment(.leading)
          Text("Root, \(root.uses) words")
            .role(WSTokens.Role.subhead)
            .foregroundStyle(WSTokens.Color.ink3)
            .monospacedDigit()
        }
        Spacer(minLength: WSTokens.Space.sm)
        Image(systemName: "chevron.forward")
          .font(.footnote.weight(.semibold))
          .foregroundStyle(WSTokens.Color.ink3)
          .accessibilityHidden(true)
      }
      .padding(WSTokens.Space.md)
      .frame(maxWidth: .infinity)
      .glassSurface()
      .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .combine)
  }

  /// The verse the word stands in: its sura and address as the heading that opens it in the
  /// reader, its English, then its words, each of which the sheet turns to.
  @ViewBuilder private func inVerse(_ word: StudyWord) -> some View {
    let ref = word.key.verseRef
    // Only once read for this word, so the verse of the word before never stands under it.
    let verse = verse?.ref == ref ? verse : nil
    let neighbors = neighbors?.first?.key.verseRef == ref ? neighbors : nil
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      Button {
        Task { await study.open(ref) }
      } label: {
        ChevronTitle(String(localized: "\(name(ref.chapter)) \(ref.description)"), forward: true)
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
          .monospacedDigit()
          .multilineTextAlignment(.leading)
          .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .accessibilityAddTraits(.isHeader)
      .accessibilityHint("Opens the verse")
      if let verse, !verse.plainEnglish.isEmpty {
        Text(verse.plainEnglish)
          .role(WSTokens.Role.verse)
          .foregroundStyle(WSTokens.Color.ink2)
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
      }
      if let neighbors, neighbors.count > 1 {
        WordGrid(words: neighbors)
          .padding(.top, WSTokens.Space.sm)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func name(_ number: Int) -> String {
    let name = study.chapters.first { $0.number == number }?.english ?? ""
    return name.isEmpty ? String(localized: "Sura \(number)") : name
  }
}
