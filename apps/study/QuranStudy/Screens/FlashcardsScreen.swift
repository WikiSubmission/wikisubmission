import StudyKit
import SwiftUI
import WSTokens

/// The passage's words a card at a time: the word, then its meaning on a tap, then whether the
/// person knew it.
struct FlashcardsScreen: View {
  @Environment(Study.self) private var study
  @State private var run = Run([])
  @State private var dealt: Hand?
  @State private var shown = false

  var body: some View {
    Group {
      // Nothing stands until the first deck is dealt, so no empty state shows for a moment.
      if dealt == nil {
        Color.clear
      } else if let word = run.current {
        DrillColumn(run: run) {
          WordCard(word: word, meaning: shown)
            .contentShape(Rectangle())
            .onTapGesture { shown = true }
            .accessibilityAddTraits(.isButton)
        } foot: {
          foot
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
    // Dealt when the screen first stands and whenever what it was dealt from changes, not each
    // time its tab comes back.
    .onChange(of: study.hand, initial: true) { _, hand in
      if dealt != hand { deal() }
    }
  }

  /// One action before the meaning is shown and two after, on one line and one height, so the
  /// card above never moves.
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
    if let word = run.answer(mark) { study.mark(word, mark, in: .flashcards) }
    shown = false
  }
}
