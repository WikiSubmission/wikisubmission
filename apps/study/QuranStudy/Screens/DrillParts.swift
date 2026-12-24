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

  /// The drill's own ground, one of the WikiSubmission app's tile tones under its geometry:
  /// its tile on Practice stands on it, and its cards where the sura has no painting.
  var backdrop: TileBackdrop {
    switch self {
    case .flashcards: TileBackdrop(tone: WSTokens.Color.tileIndigo, pattern: .rays, flip: true)
    case .choices: TileBackdrop(tone: WSTokens.Color.tilePlum, pattern: .rings)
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

  /// What both drills stand in: their ground, the study bar with the deck's options behind its
  /// menu, a star for the word in hand, and the screen to themselves, the tabs out of the way
  /// until the drill is left, as a deck takes the whole screen in the WikiSubmission app.
  func drillChrome(word: WordKey?, restart: @escaping () -> Void) -> some View {
    drillGround()
      .studyBar { DeckOptions(restart: restart) }
      .toolbar {
        if let word {
          ToolbarItem(placement: .topBarTrailing) { StarButton(word: word) }
        }
      }
      .toolbar(.hidden, for: .tabBar)
  }
}

extension Study {
  /// The painting of the sura practiced, for a drill's cards; nil where the sura has none.
  func painting() async -> UIImage? {
    await Covers.image("sura-\(passage.chapter)", pixels: 1200)
  }
}

/// A drill card's ground: the painting of the sura practiced, cropped about its middle and
/// darkened evenly, so a word in white reads anywhere on it, as the WikiSubmission app's deck
/// sets a question on the day's painting. Until it is read, and where a sura has none, the
/// drill's tone and geometry. The painting is read once by the drill and handed to each card,
/// so a new card never stands a moment without it.
struct CardGround: View {
  let drill: Drill
  let painting: UIImage?

  var body: some View {
    ZStack {
      drill.backdrop
      if let painting {
        Image(uiImage: painting).resizable().scaledToFill()
        Color.black.opacity(0.5)
      }
    }
    .accessibilityHidden(true)
  }
}

/// Where a round stands, a segment a card, as the WikiSubmission app's deck counts its own:
/// a card answered right takes the green and one missed the red, the one in hand is in the
/// first ink and those to come are the track. On a drill's tone the only ink is its white, so
/// there a right answer is the white whole and a missed one the white held back.
struct DrillTrack: View {
  let run: Run
  let round: Range<Int>
  var onTone = false
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    HStack(spacing: WSTokens.Space.xs / 2) {
      ForEach(Array(round), id: \.self) { place in
        Capsule()
          .fill(color(place))
          .frame(height: WSTokens.Space.xs / 2)
      }
    }
    .animation(reduceMotion ? nil : .spring(duration: WSTokens.Motion.page, bounce: 0.12), value: run.place)
    .accessibilityElement()
    .accessibilityLabel(Text("Word \(min(run.place - round.lowerBound + 1, round.count)) of \(round.count)"))
  }

  private func color(_ place: Int) -> Color {
    let white = WSTokens.Color.accentInk
    guard place < run.answers.count else {
      if onTone { return white.opacity(0.22) }
      return place == run.place ? WSTokens.Color.ink1 : WSTokens.Color.hairline1
    }
    switch run.answers[place] {
    case .known: return onTone ? white : WSTokens.Color.success
    case .missed: return onTone ? white.opacity(0.35) : WSTokens.Color.danger
    }
  }
}

/// A drill between its cards. With nothing to deal it says why, and where every word is known
/// it offers them again. After a round it says what the round came to on the cards' ground (the
/// round's number, how many of its words were known, and its track), lists the words missed,
/// each raising its sheet, and holds the way on at the foot, where a list of any length leaves
/// it: the next round, or the start once the run is through.
struct DrillRest: View {
  @Environment(Study.self) private var study
  let drill: Drill
  let run: Run
  /// The painting the drill's cards stand on, which the round's summary stands on too.
  let painting: UIImage?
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
    return EmptyState(text) {
      if learned {
        Button("Review") { study.deck.knownToo = true }
          .glassAction(size: .small)
      }
    }
    .frame(maxWidth: WSTokens.Screen.status)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .pageGutter()
  }

  private func summary(_ round: Range<Int>) -> some View {
    let missed = run.missed(in: round)
    return ScrollView {
      VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
        tile(round)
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
      .primaryAction()
      .drillColumn()
    }
  }

  /// What the round came to, on the ground its cards stood on.
  private func tile(_ round: Range<Int>) -> some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    return VStack(alignment: .leading, spacing: 2) {
      Text("Round \(round.lowerBound / Run.roundSize + 1)")
        .role(WSTokens.Role.heading)
        .padding(.bottom, WSTokens.Space.xl)
      Text(run.known(in: round), format: .number)
        .role(WSTokens.Role.numeral)
        .monospacedDigit()
      // The tile's white is its only ink, so its second is the white held back.
      Text("of \(round.count) known")
        .role(WSTokens.Role.subhead)
        .monospacedDigit()
        .opacity(0.8)
      DrillTrack(run: run, round: round, onTone: true)
        .padding(.top, WSTokens.Space.sm)
    }
    .foregroundStyle(WSTokens.Color.accentInk)
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background { CardGround(drill: drill, painting: painting) }
    .clipShape(shape)
    .accessibilityElement(children: .combine)
  }
}

/// The word a drill asks about, large: its Arabic and its transliteration. On a drill's tone
/// both are its white.
struct WordFace: View {
  let word: StudyWord
  var onTone = false
  /// The Arabic's size as Dynamic Type scales it, for the room above its letters.
  @ScaledMetric(relativeTo: .largeTitle) private var arabicSize = WordFace.arabicSize

  private static let arabicSize = WSTokens.Role.arabic.size * 2.5

  var body: some View {
    VStack(spacing: WSTokens.Space.sm) {
      Text(word.arabic)
        .font(.custom(WSTokens.quranFace, size: Self.arabicSize, relativeTo: .largeTitle))
        .foregroundStyle(onTone ? WSTokens.Color.accentInk : WSTokens.Color.ink1)
        .lineLimit(1)
        .minimumScaleFactor(0.4)
        // The face keeps room over its line for marks few words carry, which set the word low
        // in whatever centers it.
        .padding(.top, -arabicSize * WSTokens.quranUnusedAscent / 2)
      if !word.transliteration.isEmpty {
        Text(word.transliteration)
          .role(WSTokens.Role.lead)
          .foregroundStyle(onTone ? WSTokens.Color.accentInk.opacity(0.8) : WSTokens.Color.ink3)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
      }
    }
  }
}

/// Where a card's word stands, small in the card's corner.
struct CardAddress: View {
  let word: WordKey
  var onTone = false

  var body: some View {
    Text(verbatim: word.verseRef.description)
      .role(WSTokens.Role.labelSm, weight: .semibold)
      .foregroundStyle(onTone ? WSTokens.Color.accentInk.opacity(0.8) : WSTokens.Color.ink3)
      .monospacedDigit()
      .accessibilityLabel("Verse \(word.verseRef.description)")
  }
}

/// The way from a card to its word's sheet, where its root, its verse and the star are.
struct AboutWord: View {
  @Environment(Study.self) private var study
  let word: StudyWord
  var onTone = false

  var body: some View {
    Button("About this word", systemImage: "info.circle") { study.word = word }
      .labelStyle(.iconOnly)
      .role(WSTokens.Role.lead)
      .foregroundStyle(onTone ? WSTokens.Color.accentInk : WSTokens.Color.ink2)
      .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
      .contentShape(Rectangle())
      .buttonStyle(.plain)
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
