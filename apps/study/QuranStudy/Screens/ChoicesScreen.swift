import StudyKit
import SwiftUI
import WSTokens

/// The passage's words still to learn, a question at a time: the word on a framed leaf, and its
/// meaning to pick among others drawn from the passage, each a ruled row. The right choice takes
/// an ink line and a check, a wrong pick the rubric's wash and a cross; a right answer moves on
/// by itself, a wrong one waits for Next so the right one can be read, and once picked the leaf
/// carries the way to the word's sheet. The questions go a round at a time, with what the round
/// came to between.
struct ChoicesScreen: View {
  @Environment(Study.self) private var study
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var run = Run([])
  @State private var dealt: Dealt?
  @State private var pool = Quiz.Pool([StudyWord]())
  @State private var question: Question?
  /// The choice picked, until the question gives way to the next.
  @State private var picked: Int?
  /// Counts the questions asked, so a move made after a pause moves on only the question it was for.
  @State private var asked = 0
  /// Whether the run rests on a round just closed.
  @State private var resting = false

  /// How long a right answer stands before the next question.
  private static let dwell = 0.7

  /// A leaf's own margin, clear of the gilt rule inside its edge.
  private static let margin = WSTokens.Space.md + WSTokens.Space.xs

  private var motion: Animation? {
    reduceMotion ? nil : WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)
  }

  var body: some View {
    Group {
      // Nothing stands until the first deck is dealt, so no empty state shows for a moment.
      if dealt == nil {
        Color.clear
      } else if let question, !run.isDone, !resting {
        VStack(spacing: WSTokens.Space.md) {
          DrillTrack(run: run, round: run.round(at: run.place))
          card(question)
          choices(question)
        }
        .drillColumn()
      } else {
        DrillRest(run: run, proceed: { withAnimation(motion) { resting = false } }, restart: deal)
      }
    }
    .drillChrome(word: resting ? nil : run.current?.key, restart: deal)
    .onChange(of: study.dealt, initial: true) { _, from in
      if dealt != from { deal() }
    }
  }

  /// The word asked about, large on its leaf, where it stands in one corner and, once an answer
  /// is given, the way to its sheet in the other.
  private func card(_ question: Question) -> some View {
    WordFace(word: question.word)
      .padding(WSTokens.Space.lg)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .overlay(alignment: .topLeading) {
        Address(question.word.key.verseRef.description)
          .padding(Self.margin)
          .accessibilityLabel("Verse \(question.word.key.verseRef.description)")
      }
      .overlay(alignment: .topTrailing) {
        if picked != nil {
          AboutWord(word: question.word)
            .padding(WSTokens.Space.sm)
            .transition(.opacity)
        }
      }
      .animation(motion, value: picked != nil)
      .leaf(framed: true)
      .id(question.id)
      .transition(.opacity)
  }

  /// The choices, then the way on after a wrong pick, which keeps its room throughout so nothing
  /// moves.
  private func choices(_ question: Question) -> some View {
    let wrong = picked.map { !question.isRight($0) } ?? false
    return VStack(spacing: WSTokens.Space.xs) {
      ForEach(question.choices.indices, id: \.self) { index in
        choice(index, in: question)
      }
      Button {
        next(question)
      } label: {
        Text("Next").frame(maxWidth: .infinity)
      }
      .inkAction()
      .padding(.top, WSTokens.Space.sm)
      .opacity(wrong ? 1 : 0)
      .disabled(!wrong)
      .accessibilityHidden(!wrong)
    }
    .animation(motion, value: picked)
  }

  private enum Verdict { case open, right, wrong, other }

  private func verdict(_ index: Int, in question: Question) -> Verdict {
    guard let picked else { return .open }
    if question.isRight(index) { return .right }
    return picked == index ? .wrong : .other
  }

  /// A choice as a ruled row: a leaf with a rule round it while the question is open, then an
  /// ink line and a check where it is the right one, the rubric's wash and a cross where it was
  /// picked wrongly, the rest stepping back.
  private func choice(_ index: Int, in question: Question) -> some View {
    let verdict = verdict(index, in: question)
    return Button {
      pick(index, in: question)
    } label: {
      HStack(spacing: WSTokens.Space.sm) {
        Text(question.choices[index])
          .role(Script.label)
          .foregroundStyle(Tint.ink1)
          .multilineTextAlignment(.leading)
          .lineLimit(2)
          .minimumScaleFactor(0.8)
        Spacer(minLength: WSTokens.Space.sm)
        switch verdict {
        case .right:
          Image(systemName: "checkmark")
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(Tint.ink1)
            .accessibilityLabel("Right")
        case .wrong:
          Image(systemName: "xmark")
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(Tint.rubric)
            .accessibilityLabel("Wrong")
        case .open, .other:
          EmptyView()
        }
      }
      .padding(.horizontal, WSTokens.Space.md)
      .frame(maxWidth: .infinity, minHeight: WSTokens.Space.hitLg, alignment: .leading)
      .background(verdict == .wrong ? Tint.rubricWash : .clear, in: leafShape)
      .background(Tint.leaf, in: leafShape)
      .overlay {
        leafShape.strokeBorder(
          verdict == .right ? Tint.ink1 : verdict == .wrong ? Tint.rubric : Tint.rule,
          lineWidth: verdict == .right ? WSTokens.hairline * 2 : WSTokens.hairline)
      }
      .contentShape(leafShape)
    }
    .buttonStyle(.plain)
    .allowsHitTesting(picked == nil)
    .opacity(verdict == .other ? WSTokens.Opacity.disabled : 1)
  }

  private func deal() {
    dealt = study.dealt
    run = study.deal(.choices)
    pool = Quiz.Pool(study.words)
    resting = false
    ask()
  }

  private func ask() {
    asked += 1
    picked = nil
    question = run.current.map { Quiz.question(for: $0, from: pool) }
  }

  /// The first pick is the answer: its mark is kept at once and felt as right or wrong, and a
  /// right one gives way to the next question after a moment.
  private func pick(_ index: Int, in question: Question) {
    guard picked == nil else { return }
    let right = question.isRight(index)
    picked = index
    study.mark(question.word.key, right ? .known : .missed, in: .choices)
    Haptics.play(right ? .success : .failure)
    guard right else { return }
    let mine = asked
    Task {
      try? await Task.sleep(for: .seconds(Self.dwell))
      if mine == asked { next(question) }
    }
  }

  private func next(_ question: Question) {
    guard let picked else { return }
    withAnimation(motion) {
      run.answer(question.isRight(picked) ? .known : .missed)
      resting = run.closedRound != nil
      ask()
    }
  }
}
