import StudyKit
import SwiftUI
import WSTokens

/// What a deck was dealt from. A drill deals again when this changes: another passage, a newer
/// copy of the words, or another way of dealing.
struct Dealt: Equatable {
  var reading: Int
  var deck: Deck.Options
}

extension Study {
  var dealt: Dealt { Dealt(reading: reading, deck: deck) }

  /// The passage's words as a run for a drill, dealt as the options say: the words not yet
  /// known there, unless the known are asked for too, so a drill opened again picks up after
  /// what was learned.
  func deal(_ drill: Drill) -> Run {
    Run(Deck.cards(from: words, in: passage, options: deck, starred: progress.starred, known: progress.known(in: drill)))
  }

  /// Whether the passage has a card to deal at all, known or not, which tells a deck with
  /// nothing left to learn from one with nothing in it.
  var hasCards: Bool {
    var every = deck
    every.knownToo = true
    return !Deck.cards(from: words, in: passage, options: every, starred: progress.starred).isEmpty
  }
}

extension Drill {
  var name: LocalizedStringKey {
    switch self {
    case .flashcards: "Flashcards"
    case .choices: "Choices"
    }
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
    Toggle("Known words too", systemImage: "checkmark.circle", isOn: $study.deck.knownToo)
    Divider()
    Button("Start over", systemImage: "arrow.counterclockwise", action: restart)
  }
}

extension View {
  /// A drill's column: the width a card reads at, centered, inside the page's margin.
  func drillColumn() -> some View {
    frame(maxWidth: WSTokens.Screen.sheet)
      .frame(maxWidth: .infinity)
      .pageMargins()
      .padding(.top, WSTokens.Space.sm)
      .padding(.bottom, WSTokens.Space.md)
  }

  /// What both drills stand in: the paper, the study bar with the deck's options behind its
  /// menu, a star for the word in hand, and the screen to themselves, the tabs out of the way
  /// until the drill is left.
  func drillChrome(word: WordKey?, restart: @escaping () -> Void) -> some View {
    paperGround()
      .studyBar { DeckOptions(restart: restart) }
      .toolbar {
        if let word {
          ToolbarItem(placement: .topBarTrailing) { StarButton(word: word) }
        }
      }
      .toolbar(.hidden, for: .tabBar)
  }
}

/// Where a round stands, a stroke a card, as a tally is kept in a margin: a card answered right
/// is a stroke of ink, one missed a stroke of the rubric, the one in hand is gilt, and those
/// to come are the rule.
struct DrillTrack: View {
  let run: Run
  let round: Range<Int>
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    HStack(spacing: WSTokens.Space.xs / 2) {
      ForEach(Array(round), id: \.self) { place in
        Rectangle()
          .fill(color(place))
          .frame(height: WSTokens.hairline * 3)
      }
    }
    .animation(reduceMotion ? nil : .spring(duration: WSTokens.Motion.page, bounce: 0.12), value: run.place)
    .accessibilityElement()
    .accessibilityLabel(Text("Word \(min(run.place - round.lowerBound + 1, round.count)) of \(round.count)"))
  }

  private func color(_ place: Int) -> Color {
    guard place < run.answers.count else {
      return place == run.place ? Tint.gilt : Tint.rule
    }
    switch run.answers[place] {
    case .known: return Tint.ink1
    case .missed: return Tint.rubric
    }
  }
}

/// A drill between its cards. With nothing to deal it says why, and where every word is known
/// it offers them again. After a round it says what the round came to on a framed leaf (the
/// round's number, how many of its words were known, and its tally), lists the words missed,
/// each raising its sheet, and holds the way on at the foot, where a list of any length leaves
/// it: the next round, or the start once the run is through.
struct DrillRest: View {
  @Environment(Study.self) private var study
  let run: Run
  /// On to the next round.
  let proceed: () -> Void
  let restart: () -> Void

  var body: some View {
    if run.isEmpty {
      empty
    } else if let round = run.closedRound {
      summary(round)
    }
  }

  private var empty: some View {
    let learned = study.hasCards
    let starred = study.deck.starredOnly
    let text: LocalizedStringKey =
      switch (learned, starred) {
      case (true, true): "Every starred word here is known."
      case (true, false): "Every word here is known."
      case (false, true): "No starred words in this passage."
      case (false, false): "No words in this passage."
      }
    return Note(text) {
      if learned {
        Button("Review") { study.deck.knownToo = true }
          .ruledAction(small: true)
      }
    }
    .frame(maxWidth: WSTokens.Screen.status)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .pageMargins()
  }

  private func summary(_ round: Range<Int>) -> some View {
    let missed = run.missed(in: round)
    return ScrollView {
      VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
        tally(round)
        if !missed.isEmpty {
          VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
            CountedHeading(title: "Missed", count: missed.count)
            WordRows(words: missed, place: { $0.key.verseRef.description }) { study.word = $0 }
          }
        }
      }
      .drillColumn()
    }
    .safeAreaInset(edge: .bottom, spacing: 0) {
      Button(action: run.isDone ? restart : proceed) {
        Text(run.isDone ? "Start over" : "Next round").frame(maxWidth: .infinity)
      }
      .inkAction()
      .drillColumn()
      .background(Tint.paper)
    }
  }

  /// What the round came to.
  private func tally(_ round: Range<Int>) -> some View {
    VStack(spacing: WSTokens.Space.xs) {
      Text("Round \(round.lowerBound / Run.roundSize + 1)")
        .role(Script.small, weight: .semibold)
        .foregroundStyle(Tint.rubric)
      Text(run.known(in: round), format: .number)
        .role(Script.numeral)
        .foregroundStyle(Tint.ink1)
        .monospacedDigit()
      Text("of \(round.count) known")
        .role(Script.said)
        .foregroundStyle(Tint.ink2)
        .monospacedDigit()
      DrillTrack(run: run, round: round)
        .padding(.top, WSTokens.Space.sm)
    }
    .padding(WSTokens.Space.lg)
    .frame(maxWidth: .infinity)
    .leaf(framed: true)
    .accessibilityElement(children: .combine)
  }
}

/// A word large: its Arabic over how it is said, in the slanted hand.
struct WordFace: View {
  let word: StudyWord
  /// The Arabic's size as Dynamic Type scales it, for the room above its letters.
  @ScaledMetric(relativeTo: .largeTitle) private var arabicSize = WordFace.arabicSize

  private static let arabicSize = WSTokens.Role.arabic.size * 2.5

  var body: some View {
    VStack(spacing: WSTokens.Space.xs) {
      Text(word.arabic)
        .font(.custom(WSTokens.quranFace, size: Self.arabicSize, relativeTo: .largeTitle))
        .foregroundStyle(Tint.ink1)
        .lineLimit(1)
        .minimumScaleFactor(0.4)
        // The face keeps room over its line for marks few words carry, which set the word low
        // in whatever centers it.
        .padding(.top, -arabicSize * WSTokens.quranUnusedAscent / 2)
      if !word.transliteration.isEmpty {
        Text(word.transliteration)
          .role(Script.lead)
          .foregroundStyle(Tint.ink2)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
      }
    }
  }
}

/// The way from a card to its word's sheet, where its root, its verse and the star are.
struct AboutWord: View {
  @Environment(Study.self) private var study
  let word: StudyWord

  var body: some View {
    Button("About this word", systemImage: "info.circle") { study.word = word }
      .labelStyle(.iconOnly)
      .role(Script.label)
      .foregroundStyle(Tint.ink2)
      .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
      .contentShape(Rectangle())
      .buttonStyle(.plain)
  }
}

/// The star for the word in hand, in a drill's bar and a word's sheet: the rubric once set.
struct StarButton: View {
  @Environment(Study.self) private var study
  let word: WordKey

  var body: some View {
    let starred = study.isStarred(word)
    Button(starred ? "Remove star" : "Star", systemImage: starred ? "star.fill" : "star") {
      study.toggleStar(word)
    }
    .tint(starred ? Tint.rubric : Tint.ink1)
  }
}
