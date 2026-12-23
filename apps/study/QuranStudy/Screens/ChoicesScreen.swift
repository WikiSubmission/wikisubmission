import StudyKit
import SwiftUI
import WSTokens

/// The passage's words a question at a time: the word, and its meaning to pick among others
/// drawn from the passage.
struct ChoicesScreen: View {
  @Environment(Study.self) private var study
  @State private var run = Run([])
  @State private var dealt: Hand?
  @State private var pool = Quiz.Pool([StudyWord]())
  @State private var question: Question?
  /// The choice picked, until the person moves on.
  @State private var picked: Int?

  var body: some View {
    Group {
      // Nothing stands until the first deck is dealt, so no empty state shows for a moment.
      if dealt == nil {
        Color.clear
      } else if let question, !run.isDone {
        DrillColumn(run: run) {
          WordCard(word: question.word, meaning: picked != nil)
        } foot: {
          foot(question)
        }
      } else {
        DrillRest(run: run, restart: deal)
      }
    }
    .pageBackground()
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

  /// The choices, then the way on, which keeps its room before an answer so nothing moves.
  private func foot(_ question: Question) -> some View {
    VStack(spacing: WSTokens.Space.xs) {
      ForEach(question.choices.indices, id: \.self) { index in
        Button {
          pick(index, in: question)
        } label: {
          HStack(spacing: WSTokens.Space.sm) {
            Text(question.choices[index]).multilineTextAlignment(.leading)
            Spacer(minLength: WSTokens.Space.sm)
            verdict(index, in: question)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        .glassAction()
      }
      Button {
        next(question)
      } label: {
        Text("Next").frame(maxWidth: .infinity)
      }
      .primaryAction()
      .padding(.top, WSTokens.Space.sm)
      .opacity(picked == nil ? 0 : 1)
      .disabled(picked == nil)
      .accessibilityHidden(picked == nil)
    }
  }

  /// Once a choice is picked: the check on the right one, and the cross on a wrong one picked.
  @ViewBuilder
  private func verdict(_ index: Int, in question: Question) -> some View {
    if let picked {
      if question.isRight(index) {
        Image(systemName: "checkmark.circle.fill")
          .foregroundStyle(WSTokens.Color.success)
          .accessibilityLabel("Right")
      } else if picked == index {
        Image(systemName: "xmark.circle.fill")
          .foregroundStyle(WSTokens.Color.danger)
          .accessibilityLabel("Wrong")
      }
    }
  }

  private func deal() {
    dealt = study.hand
    run = study.deal()
    pool = Quiz.Pool(study.words)
    ask()
  }

  private func ask() {
    picked = nil
    question = run.current.map { Quiz.question(for: $0, from: pool) }
  }

  /// The first pick is the answer, and its mark is kept at once.
  private func pick(_ index: Int, in question: Question) {
    guard picked == nil else { return }
    picked = index
    study.mark(question.word.key, question.isRight(index) ? .known : .missed, in: .choices)
  }

  private func next(_ question: Question) {
    guard let picked else { return }
    run.answer(question.isRight(picked) ? .known : .missed)
    ask()
  }
}
