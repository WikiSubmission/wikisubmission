import StudyKit
import SwiftUI
import WSTokens

/// What a deck was dealt from. A drill deals again when this changes: another passage, a newer
/// copy of the words, or another way of dealing.
struct Hand: Equatable {
  var reading: Int
  var deck: Deck.Options
}

extension Study {
  var hand: Hand { Hand(reading: reading, deck: deck) }

  /// The passage's words as a run, dealt as the options say.
  func deal() -> Run {
    Run(Deck.cards(from: words, in: passage, options: deck, starred: progress.starred))
  }
}

/// How a deck is dealt, and dealing it again, in a drill's menu.
struct DeckOptions: View {
  @Environment(Study.self) private var study
  let restart: () -> Void

  var body: some View {
    @Bindable var study = study
    Toggle("Shuffle", systemImage: "shuffle", isOn: $study.deck.shuffled)
    Toggle("Starred only", systemImage: "star", isOn: $study.deck.starredOnly)
    Divider()
    Button("Start over", systemImage: "arrow.counterclockwise", action: restart)
  }
}

/// A drill's column: where the run stands, the word's card, and what is done with it beneath.
struct DrillColumn<Card: View, Foot: View>: View {
  let run: Run
  @ViewBuilder var card: Card
  @ViewBuilder var foot: Foot

  var body: some View {
    VStack(spacing: WSTokens.Space.md) {
      Text("\(run.place + 1) of \(run.cards.count)")
        .role(WSTokens.Role.caption)
        .foregroundStyle(WSTokens.Color.ink3)
        .monospacedDigit()
      card
      foot
    }
    .frame(maxWidth: WSTokens.Screen.sheet)
    .frame(maxWidth: .infinity)
    .pageGutter()
    .padding(.vertical, WSTokens.Space.md)
  }
}

/// A drill with nothing in hand: no words to deal, or a run gone through, with its count and the
/// way to go again.
struct DrillRest: View {
  @Environment(Study.self) private var study
  let run: Run
  let restart: () -> Void

  var body: some View {
    Group {
      if run.isEmpty {
        EmptyState(study.deck.starredOnly ? "No starred words in this passage." : "No words in this passage.")
      } else {
        EmptyState("\(run.known) of \(run.cards.count) known") {
          Button("Start over", action: restart).glassAction(size: .small)
        }
      }
    }
    .frame(maxWidth: WSTokens.Screen.status)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .pageGutter()
  }
}

/// The word a drill asks about, on a card: its Arabic large, its transliteration, and its
/// meaning and root once they are shown. The meaning keeps its room while hidden, so nothing
/// moves as it appears.
struct WordCard: View {
  let word: StudyWord
  var meaning: Bool

  var body: some View {
    VStack(spacing: WSTokens.Space.sm) {
      Text(word.arabic)
        .font(.custom(WSTokens.quranFace, size: WSTokens.Role.arabic.size * 2, relativeTo: .largeTitle))
        .foregroundStyle(WSTokens.Color.ink1)
        .lineLimit(1)
        .minimumScaleFactor(0.5)
      Text(word.transliteration)
        .role(WSTokens.Role.subhead)
        .foregroundStyle(WSTokens.Color.ink3)
      VStack(spacing: WSTokens.Space.xs) {
        Text(word.gloss)
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
          .multilineTextAlignment(.center)
        if let root = word.root, !root.isEmpty {
          Text("Root \(root)").role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink2)
        }
      }
      .opacity(meaning ? 1 : 0)
      .accessibilityHidden(!meaning)
      .animation(.easeOut(duration: WSTokens.Motion.fast), value: meaning)
    }
    .padding(WSTokens.Space.lg)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .glassSurface()
  }
}

/// The star for the word in hand, in a drill's bar.
struct StarButton: View {
  @Environment(Study.self) private var study
  let word: WordKey

  var body: some View {
    let starred = study.isStarred(word)
    Button(starred ? "Remove star" : "Star", systemImage: starred ? "star.fill" : "star") {
      study.toggleStar(word)
    }
  }
}
