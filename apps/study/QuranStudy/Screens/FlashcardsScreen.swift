import StudyKit
import SwiftUI
import WSTokens

/// The passage's words still to learn as a stack of leaves: the card in hand turns over on a tap
/// to show its meaning, then is thrown toward the trailing edge if the person knew it and toward
/// the leading edge if not, by a pull or by the buttons at the foot. The cards go a round at a
/// time, with what the round came to between.
struct FlashcardsScreen: View {
  @Environment(Study.self) private var study
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var run = Run([])
  @State private var dealt: Dealt?
  /// Whether the card in hand shows its meaning.
  @State private var shown = false
  /// The last answer, which says which way the card gone by was thrown.
  @State private var thrown = Mark.known
  /// Whether the run rests on a round just closed.
  @State private var resting = false

  /// The stack's moves: the deck's own spring, settling without a bounce that would read as play.
  private var motion: Animation? {
    reduceMotion ? nil : .spring(duration: WSTokens.Motion.page, bounce: 0.12)
  }

  var body: some View {
    Group {
      // Nothing stands until the first deck is dealt, so no empty state shows for a moment.
      if dealt == nil {
        Color.clear
      } else if run.current != nil, !resting {
        VStack(spacing: WSTokens.Space.md) {
          DrillTrack(run: run, round: run.round(at: run.place))
          FlashcardStack(run: run, shown: shown, thrown: thrown, motion: motion, turn: { shown.toggle() }, answer: answer)
          foot
        }
        .drillColumn()
      } else {
        DrillRest(run: run, proceed: { withAnimation(motion) { resting = false } }, restart: deal)
      }
    }
    .drillChrome(word: resting ? nil : run.current?.key, restart: deal)
    .haptic(.selection, trigger: run.place)
    // Dealt when the screen first stands and whenever what it was dealt from changes, not each
    // time its tab comes back.
    .onChange(of: study.dealt, initial: true) { _, from in
      if dealt != from { deal() }
    }
  }

  /// One action before the meaning is shown and two after, on one line and one height, so the
  /// stack above never moves.
  private var foot: some View {
    HStack(spacing: WSTokens.Space.sm) {
      if shown {
        Button {
          answer(.missed)
        } label: {
          Label("Missed", systemImage: "xmark").frame(maxWidth: .infinity)
        }
        .ruledAction()
        Button {
          answer(.known)
        } label: {
          Label("Knew it", systemImage: "checkmark").frame(maxWidth: .infinity)
        }
        .inkAction()
      } else {
        Button {
          shown = true
        } label: {
          Text("Show meaning").frame(maxWidth: .infinity)
        }
        .inkAction()
      }
    }
  }

  private func deal() {
    dealt = study.dealt
    run = study.deal(.flashcards)
    shown = false
    resting = false
  }

  private func answer(_ mark: Mark) {
    withAnimation(motion) {
      thrown = mark
      if let word = run.answer(mark) { study.mark(word, mark, in: .flashcards) }
      shown = false
      resting = run.closedRound != nil
    }
  }
}

/// The cards from the one gone by to the last showing behind, drawn last first so each stands
/// over those after it.
private struct FlashcardStack: View {
  let run: Run
  let shown: Bool
  let thrown: Mark
  let motion: Animation?
  let turn: () -> Void
  let answer: (Mark) -> Void
  @State private var drag: CGFloat = 0

  /// How far each card behind stands below the one before it.
  private static let peek = WSTokens.Space.md
  /// How many cards show behind the one in hand.
  private static let behind = 2
  /// A pull past this share of the card's width answers when let go.
  private static let fling: CGFloat = 0.28
  /// Points of pull to a degree of lean.
  private static let tilt: CGFloat = 24

  var body: some View {
    GeometryReader { space in
      let width = space.size.width
      let height = space.size.height - Self.peek * CGFloat(Self.behind)
      let first = max(0, run.place - 1)
      let last = min(run.cards.count - 1, run.place + Self.behind + 1)
      ZStack(alignment: .top) {
        if first <= last {
          ForEach(Array((first...last).reversed()), id: \.self) { index in
            let offset = index - run.place
            Flashcard(
              word: run.cards[index],
              // A card gone by keeps the face it left on, so it does not turn as it goes.
              turned: offset < 0 || (offset == 0 && shown),
              held: offset == 0,
              pull: offset == 0 && width > 0 ? drag / width : 0,
              turn: turn
            )
            .frame(width: width, height: max(0, height))
            .scaleEffect(scale(offset), anchor: .bottom)
            .rotationEffect(.degrees(lean(offset)), anchor: .bottom)
            .offset(x: shift(offset, width: width), y: rise(offset))
            .opacity(offset >= 0 && offset <= Self.behind ? 1 : 0)
            .allowsHitTesting(offset == 0)
            .accessibilityHidden(offset != 0)
          }
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .contentShape(Rectangle())
      // A sideways pull takes the card once its meaning shows: toward the trailing edge it was
      // known, toward the leading edge missed.
      .simultaneousGesture(
        DragGesture(minimumDistance: 12)
          .onChanged { value in
            guard shown, abs(value.translation.width) > abs(value.translation.height) else { return }
            drag = value.translation.width
          }
          .onEnded { value in
            guard drag != 0 else { return }
            let pulled = value.translation.width
            let goes = abs(pulled) > width * Self.fling || abs(value.predictedEndTranslation.width) > width * 0.6
            if goes {
              answer(pulled > 0 ? .known : .missed)
              withAnimation(motion) { drag = 0 }
            } else {
              withAnimation(motion) { drag = 0 }
            }
          }
      )
    }
    .accessibilityAction(named: Text("Knew it")) { answer(.known) }
    .accessibilityAction(named: Text("Missed")) { answer(.missed) }
  }

  private func scale(_ offset: Int) -> CGFloat {
    switch offset {
    case ..<1: 1
    case 1: 0.94
    default: 0.88
    }
  }

  private func rise(_ offset: Int) -> CGFloat {
    CGFloat(min(max(offset, 0), Self.behind)) * Self.peek
  }

  /// The card gone by stands thrown past the edge it was answered toward.
  private func shift(_ offset: Int, width: CGFloat) -> CGFloat {
    if offset < 0 { return (thrown == .known ? 1 : -1) * width * 1.15 }
    return offset == 0 ? drag : 0
  }

  private func lean(_ offset: Int) -> Double {
    if offset < 0 { return thrown == .known ? 10 : -10 }
    return offset == 0 ? Double(drag / Self.tilt) : 0
  }
}

/// One card of the stack, a framed leaf on both its faces. Its front is the word large over how
/// it is said, where it stands in the rubric in one corner and the glyph that says it turns in
/// the other; a card behind the one in hand is a bare leaf, so no word shows through as the one
/// in hand turns. A tap turns the card over on its upright axis, a cross fade under Reduce
/// Motion. Its back is the word small over a stroke of the rubric and the meaning large, and
/// under a gilt rule at its foot what places it: its root with how many words grow from it and
/// the verse it stands in. Pulled, the back takes the wash of the answer the pull would give,
/// the rubric for a miss.
private struct Flashcard: View {
  let word: StudyWord
  let turned: Bool
  /// Whether this is the card in hand, which alone carries its words.
  let held: Bool
  /// How far the card is pulled, as a share of its width: toward the trailing edge it is known.
  let pull: CGFloat
  let turn: () -> Void
  @Environment(Study.self) private var study
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var angle: Double
  @State private var backShown: Bool

  init(word: StudyWord, turned: Bool, held: Bool, pull: CGFloat, turn: @escaping () -> Void) {
    self.word = word
    self.turned = turned
    self.held = held
    self.pull = pull
    self.turn = turn
    _angle = State(initialValue: turned ? 180 : 0)
    _backShown = State(initialValue: turned)
  }

  /// A card's own margin, clear of the gilt rule inside its edge.
  private static let margin = WSTokens.Space.md + WSTokens.Space.xs

  var body: some View {
    ZStack {
      front.modifier(FaceTurn(angle: angle, back: false, shown: !backShown, still: reduceMotion))
      back.modifier(FaceTurn(angle: angle, back: true, shown: backShown, still: reduceMotion))
    }
    .contentShape(leafShape)
    .onTapGesture(perform: turn)
    .onChange(of: turned) { _, now in flip(to: now) }
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
    .accessibilityHint(turned ? "Shows the word" : "Shows the meaning")
    .accessibilityAction(named: Text("About this word")) { study.word = word }
  }

  private var front: some View {
    ZStack {
      if held { WordFace(word: word).padding(WSTokens.Space.lg) }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .overlay(alignment: .top) {
      if held {
        corners {
          Image(systemName: "arrow.triangle.2.circlepath")
            .font(.footnote.weight(.semibold))
            .foregroundStyle(Tint.ink3)
            .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
            .accessibilityHidden(true)
        }
        .padding(.horizontal, Self.margin)
        .padding(.top, WSTokens.Space.sm)
      }
    }
    // The words on the card come and go with it, never on a motion of their own: under the
    // stack's spring they would fade in apart from the card that carries them.
    .transaction { $0.animation = nil }
    .leaf(framed: held)
  }

  private var back: some View {
    VStack(spacing: 0) {
      corners { AboutWord(word: word) }
      Spacer(minLength: WSTokens.Space.sm)
      VStack(spacing: WSTokens.Space.sm) {
        Text(word.arabic)
          .role(WSTokens.Role.arabic)
          .foregroundStyle(Tint.ink2)
          .lineLimit(1)
          .minimumScaleFactor(0.6)
        RubricDash()
        // At the card's full width, so a meaning of any length stands centered: left to its own
        // width with a scale factor it was set toward the leading edge.
        Text(word.gloss)
          .role(Script.title)
          .foregroundStyle(Tint.ink1)
          .multilineTextAlignment(.center)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity)
      }
      Spacer(minLength: WSTokens.Space.sm)
      context
    }
    .padding(.horizontal, Self.margin)
    .padding(.top, WSTokens.Space.sm)
    .padding(.bottom, Self.margin)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .leaf(framed: true)
    .overlay {
      leafShape
        .fill(pull > 0 ? Tint.gilt.opacity(0.22) : Tint.rubricWash)
        .opacity(min(1, abs(Double(pull)) * 3))
        .allowsHitTesting(false)
    }
  }

  /// What places the word, under a gilt rule at the card's foot: its root in its letters with
  /// the meaning most of its words carry and how many they are, then its verse in English.
  @ViewBuilder private var context: some View {
    let root = study.root(of: word)
    let verse = study.held(word.key.verseRef)
    if root != nil || verse != nil {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        Rule(gilt: true)
        if let root {
          HStack(spacing: WSTokens.Space.sm) {
            RootLetters(root: root)
            Text(root.gloss)
              .role(Script.label)
              .foregroundStyle(Tint.ink1)
              .lineLimit(1)
            Spacer(minLength: WSTokens.Space.sm)
            Text("\(root.uses) words")
              .role(Script.small)
              .foregroundStyle(Tint.ink3)
              .monospacedDigit()
              .lineLimit(1)
              .layoutPriority(1)
          }
        }
        if let verse {
          Text(verse.plainEnglish)
            .role(Script.note)
            .foregroundStyle(Tint.ink2)
            .multilineTextAlignment(.leading)
            .lineLimit(3)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
    }
  }

  /// A face's two upper corners, the same on both so nothing shifts as the card turns: where
  /// the word stands in the rubric, and a mark at a button's size, its glyph out at the margin.
  private func corners(@ViewBuilder mark: () -> some View) -> some View {
    HStack {
      Address(word.key.verseRef.description)
        .accessibilityLabel("Verse \(word.key.verseRef.description)")
      Spacer(minLength: WSTokens.Space.sm)
      mark().padding(.trailing, -(WSTokens.Space.hit - WSTokens.Icon.md) / 2)
    }
  }

  /// The turn is one rotation and the faces change over at its middle, a state set once on a
  /// delayed step, as the WikiSubmission app's deck turns its cards.
  private func flip(to now: Bool) {
    if reduceMotion {
      withAnimation(.easeOut(duration: WSTokens.Motion.settle)) { backShown = now }
      angle = now ? 180 : 0
    } else {
      withAnimation(WSTokens.Motion.Curve.turn(WSTokens.Motion.turn)) { angle = now ? 180 : 0 }
      // The turn's curve is even, so half its time is the card edge on.
      withAnimation(.linear(duration: 0.001).delay(WSTokens.Motion.turn / 2)) { backShown = now }
    }
  }
}
