import StudyKit
import SwiftUI
import WSTokens

/// The passage's words a question at a time: the word on its card, and its meaning to pick among
/// others drawn from the passage. The right choice takes the green wash and a wrong pick the red;
/// a right answer moves on by itself, a wrong one waits for Next so the right one can be read.
struct ChoicesScreen: View {
  @Environment(Study.self) private var study
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var run = Run([])
  @State private var dealt: Hand?
  @State private var pool = Quiz.Pool([StudyWord]())
  @State private var question: Question?
  /// The choice picked, until the question gives way to the next.
  @State private var picked: Int?
  /// Counts the questions asked, so a move made after a pause moves on only the question it was for.
  @State private var asked = 0

  /// How long a right answer stands before the next question.
  private static let dwell = 0.7

  private var motion: Animation? {
    reduceMotion ? nil : WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)
  }

  var body: some View {
    Group {
      // Nothing stands until the first deck is dealt, so no empty state shows for a moment.
      if dealt == nil {
        Color.clear
      } else if let question, !run.isDone {
        VStack(spacing: WSTokens.Space.md) {
          DrillProgress(run: run)
          WordFace(word: question.word)
            .padding(WSTokens.Space.lg)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .glassSurface()
            .id(question.id)
            .transition(.opacity)
          choices(question)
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
    .onChange(of: study.hand, initial: true) { _, hand in
      if dealt != hand { deal() }
    }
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
      .primaryAction()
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

  /// A choice as a capsule of glass: plain while the question is open, then washed green where it
  /// is the right one and red where it was picked wrongly, the rest stepping back.
  private func choice(_ index: Int, in question: Question) -> some View {
    let verdict = verdict(index, in: question)
    let wash: Color? =
      switch verdict {
      case .right: WSTokens.Color.successWash
      case .wrong: WSTokens.Color.dangerWash
      case .open, .other: nil
      }
    return Button {
      pick(index, in: question)
    } label: {
      HStack(spacing: WSTokens.Space.sm) {
        Text(question.choices[index])
          .role(WSTokens.Role.label)
          .foregroundStyle(WSTokens.Color.ink1)
          .multilineTextAlignment(.leading)
          .lineLimit(2)
          .minimumScaleFactor(0.8)
        Spacer(minLength: WSTokens.Space.sm)
        switch verdict {
        case .right:
          Image(systemName: "checkmark.circle.fill")
            .foregroundStyle(WSTokens.Color.success)
            .accessibilityLabel("Right")
        case .wrong:
          Image(systemName: "xmark.circle.fill")
            .foregroundStyle(WSTokens.Color.danger)
            .accessibilityLabel("Wrong")
        case .open, .other:
          EmptyView()
        }
      }
      .padding(.horizontal, WSTokens.Space.controlX)
      .frame(maxWidth: .infinity, minHeight: WSTokens.Space.hitLg, alignment: .leading)
      .glassSurface(radius: WSTokens.Radius.pill, tint: wash)
      .contentShape(Capsule())
    }
    .buttonStyle(PressableStyle())
    .allowsHitTesting(picked == nil)
    .opacity(verdict == .other ? WSTokens.Opacity.disabled : 1)
  }

  private func deal() {
    dealt = study.hand
    run = study.deal()
    pool = Quiz.Pool(study.words)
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
      ask()
    }
  }
}
