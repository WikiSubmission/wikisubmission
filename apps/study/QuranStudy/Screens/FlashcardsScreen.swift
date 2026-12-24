import StudyKit
import SwiftUI
import WSTokens

/// The passage's words as a stack of cards, set as the WikiSubmission app's own deck is: the
/// card in hand turns over on a tap to show its meaning, then is thrown toward the trailing edge
/// if the person knew it and toward the leading edge if not, by a pull or by the buttons at the
/// foot.
struct FlashcardsScreen: View {
  @Environment(Study.self) private var study
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var run = Run([])
  @State private var dealt: Hand?
  /// Whether the card in hand shows its meaning.
  @State private var shown = false
  /// The last answer, which says which way the card gone by was thrown.
  @State private var thrown = Mark.known

  /// The stack's moves: the deck's own spring, settling without a bounce that would read as play.
  private var motion: Animation? {
    reduceMotion ? nil : .spring(duration: WSTokens.Motion.page, bounce: 0.12)
  }

  var body: some View {
    Group {
      // Nothing stands until the first deck is dealt, so no empty state shows for a moment.
      if dealt == nil {
        Color.clear
      } else if run.current != nil {
        VStack(spacing: WSTokens.Space.md) {
          DrillProgress(run: run)
          FlashcardStack(run: run, shown: shown, thrown: thrown, motion: motion, turn: { shown.toggle() }, answer: answer)
          foot
        }
        .drillColumn()
      } else {
        DrillRest(run: run, restart: deal)
      }
    }
    .drillGround()
    .studyBar { DeckOptions(restart: deal) }
    .toolbar {
      if let word = run.current {
        ToolbarItem(placement: .topBarTrailing) { StarButton(word: word.key) }
      }
    }
    .haptic(.selection, trigger: run.place)
    // Dealt when the screen first stands and whenever what it was dealt from changes, not each
    // time its tab comes back.
    .onChange(of: study.hand, initial: true) { _, hand in
      if dealt != hand { deal() }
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
          Text("Missed").frame(maxWidth: .infinity)
        }
        .glassAction()
        Button {
          answer(.known)
        } label: {
          Text("Knew it").frame(maxWidth: .infinity)
        }
        .primaryAction()
      } else {
        Button {
          shown = true
        } label: {
          Text("Show meaning").frame(maxWidth: .infinity)
        }
        .primaryAction()
      }
    }
  }

  private func deal() {
    dealt = study.hand
    run = study.deal()
    shown = false
  }

  private func answer(_ mark: Mark) {
    withAnimation(motion) {
      thrown = mark
      if let word = run.answer(mark) { study.mark(word, mark, in: .flashcards) }
      shown = false
    }
  }
}

/// The cards from the one gone by to the last showing behind, drawn last first so each stands
/// over those after it, as the WikiSubmission app's deck stacks its own.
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

/// One card of the stack. Its front is the word large; a tap turns it over on its upright axis to
/// its meaning, a cross fade under Reduce Motion. Both faces are the card's solid surface, since
/// glass turned in perspective draws wrongly (`docs/Rules/ios.md`). Pulled, the back takes the
/// wash of the answer the pull would give.
private struct Flashcard: View {
  let word: StudyWord
  let turned: Bool
  /// Whether this is the card in hand, which alone carries the glyph that says it turns: on a
  /// card behind, the glyph showed at the stack's edge with nothing around it.
  let held: Bool
  /// How far the card is pulled, as a share of its width: toward the trailing edge it is known.
  let pull: CGFloat
  let turn: () -> Void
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

  private var shape: RoundedRectangle {
    RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
  }

  var body: some View {
    ZStack {
      front.modifier(FaceTurn(angle: angle, back: false, shown: !backShown, still: reduceMotion))
      back.modifier(FaceTurn(angle: angle, back: true, shown: backShown, still: reduceMotion))
    }
    .contentShape(shape)
    .onTapGesture(perform: turn)
    .onChange(of: turned) { _, now in flip(to: now) }
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
    .accessibilityHint(turned ? "Shows the word" : "Shows the meaning")
  }

  private var front: some View {
    WordFace(word: word)
      .padding(WSTokens.Space.lg)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      // The glyph that says the card turns, in its corner, as the deck's front carries one.
      .overlay(alignment: .bottomTrailing) {
        if held {
          Image(systemName: "arrow.triangle.2.circlepath")
            .role(WSTokens.Role.subhead)
            .foregroundStyle(WSTokens.Color.ink3)
            .padding(WSTokens.Space.md)
            .accessibilityHidden(true)
        }
      }
      .solidSurface()
  }

  private var back: some View {
    VStack(spacing: WSTokens.Space.sm) {
      Text(word.arabic)
        .role(WSTokens.Role.arabic)
        .foregroundStyle(WSTokens.Color.ink2)
        .lineLimit(1)
        .minimumScaleFactor(0.6)
      // At the card's full width, so a meaning of any length stands centered: left to its own
      // width with a scale factor it was set toward the leading edge.
      Text(word.gloss)
        .role(WSTokens.Role.title)
        .foregroundStyle(WSTokens.Color.ink1)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity)
      if let root = word.root, !root.isEmpty {
        Text("Root \(root)")
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
          .padding(.top, WSTokens.Space.xs)
      }
    }
    .padding(WSTokens.Space.lg)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .solidSurface()
    .overlay {
      shape
        .fill(pull > 0 ? WSTokens.Color.successWash : WSTokens.Color.dangerWash)
        .opacity(min(1, abs(Double(pull)) * 3))
        .allowsHitTesting(false)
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
