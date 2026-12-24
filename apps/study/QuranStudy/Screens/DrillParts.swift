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

/// How a deck is dealt, which of the sura's verses it is dealt from, and dealing it again, in a
/// drill's menu.
struct DeckOptions: View {
  @Environment(Study.self) private var study
  let restart: () -> Void

  var body: some View {
    @Bindable var study = study
    Toggle("Shuffle", systemImage: "shuffle", isOn: $study.deck.shuffled)
    Toggle("Starred only", systemImage: "star", isOn: $study.deck.starredOnly)
    Button("Verses", systemImage: "list.number") { study.ranging = true }
    Divider()
    Button("Start over", systemImage: "arrow.counterclockwise", action: restart)
  }
}

extension View {
  /// A drill's ground: the page, opening on the folds of light the WikiSubmission app's chat
  /// opens on (`Backdrop`, the flourish), which settle into the page behind the card.
  func drillGround() -> some View {
    background(alignment: .top) {
      Backdrop(drawing: .flourish)
        .frame(height: WSTokens.Figure.hero)
        .ignoresSafeArea(edges: .top)
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
  }

  /// A drill's column: the width a card reads at, centered, inside the page's margin.
  func drillColumn() -> some View {
    frame(maxWidth: WSTokens.Screen.sheet)
      .frame(maxWidth: .infinity)
      .pageGutter()
      .padding(.top, WSTokens.Space.sm)
      .padding(.bottom, WSTokens.Space.md)
  }
}

/// Where a run stands: a hairline track filled as far as the run has gone, and the count after
/// it.
struct DrillProgress: View {
  let run: Run
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  private var share: CGFloat {
    run.cards.isEmpty ? 0 : CGFloat(run.place) / CGFloat(run.cards.count)
  }

  var body: some View {
    HStack(spacing: WSTokens.Space.sm) {
      Capsule()
        .fill(WSTokens.Color.hairline1)
        .frame(height: WSTokens.hairline * 4)
        .overlay(alignment: .leading) {
          GeometryReader { track in
            Capsule().fill(WSTokens.Color.ink1).frame(width: track.size.width * share)
          }
        }
        .clipShape(Capsule())
      Text("\(min(run.place + 1, run.cards.count)) of \(run.cards.count)")
        .role(WSTokens.Role.caption)
        .foregroundStyle(WSTokens.Color.ink3)
        .monospacedDigit()
    }
    .animation(reduceMotion ? nil : .spring(duration: WSTokens.Motion.page, bounce: 0.12), value: run.place)
    .accessibilityElement()
    .accessibilityLabel(Text("Word \(min(run.place + 1, run.cards.count)) of \(run.cards.count)"))
  }
}

/// A drill with nothing in hand: no words to deal, or a run gone through, with what it came to
/// and the way to go again.
struct DrillRest: View {
  @Environment(Study.self) private var study
  let run: Run
  let restart: () -> Void

  var body: some View {
    Group {
      if run.isEmpty {
        EmptyState(study.deck.starredOnly ? "No starred words in this passage." : "No words in this passage.")
          .frame(maxWidth: WSTokens.Screen.status)
      } else {
        VStack(spacing: WSTokens.Space.xs) {
          Text("\(run.known) of \(run.cards.count)")
            .role(WSTokens.Role.numeral)
            .foregroundStyle(WSTokens.Color.ink1)
            .monospacedDigit()
          Text("known")
            .role(WSTokens.Role.lead)
            .foregroundStyle(WSTokens.Color.ink2)
          Button(action: restart) {
            Label("Start over", systemImage: "arrow.counterclockwise")
          }
          .primaryAction()
          .padding(.top, WSTokens.Space.lg)
        }
        .accessibilityElement(children: .contain)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .pageGutter()
  }
}

/// The word a drill asks about, large: its Arabic and its transliteration.
struct WordFace: View {
  let word: StudyWord

  var body: some View {
    VStack(spacing: WSTokens.Space.sm) {
      Text(word.arabic)
        .font(.custom(WSTokens.quranFace, size: WSTokens.Role.arabic.size * 2.5, relativeTo: .largeTitle))
        .foregroundStyle(WSTokens.Color.ink1)
        .lineLimit(1)
        .minimumScaleFactor(0.4)
      if !word.transliteration.isEmpty {
        Text(word.transliteration)
          .role(WSTokens.Role.lead)
          .foregroundStyle(WSTokens.Color.ink3)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
      }
    }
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
