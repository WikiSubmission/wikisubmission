import SwiftUI
import WSTokens

/// A line as it is typed: the whole of it laid out from the start, the letters not yet typed
/// clear, so the line breaks where it will end and nothing moves as it is written. VoiceOver reads
/// the whole line.
struct TypedText: View {
  let text: String
  /// How many characters are shown.
  let shown: Int
  /// How many characters lead, in the view's own ink; what follows is set in the second ink, a
  /// statement and its turn. The whole line when nil.
  var lead: Int? = nil

  var body: some View {
    Text(attributed)
      .accessibilityLabel(text)
  }

  private var attributed: AttributedString {
    var whole = AttributedString(text)
    if let lead, lead < text.count {
      let turn = whole.index(whole.startIndex, offsetByCharacters: lead)
      whole[turn..<whole.endIndex].foregroundColor = WSTokens.Color.ink2
    }
    let cut = whole.index(whole.startIndex, offsetByCharacters: min(shown, text.count))
    whole[cut..<whole.endIndex].foregroundColor = .clear
    return whole
  }

  /// Types `text` into `shown`, a letter each `WSTokens.Motion.type`, resting a little longer after
  /// a comma, a full stop or a line's end, as a hand would. Returns at once under Reduce Motion.
  /// `pace` scales every step: below one for a long passage, so it comes as quickly as it reads.
  @MainActor
  static func type(_ text: String, into shown: Binding<Int>, instantly: Bool, pace: Double = 1) async {
    if instantly {
      shown.wrappedValue = text.count
      return
    }
    for (index, letter) in text.enumerated() {
      shown.wrappedValue = index + 1
      // Quicker than a hand: half the step, and a rest of three after a pause in the line.
      let rest = ",.?\n".contains(letter) ? WSTokens.Motion.type * 3 : WSTokens.Motion.type * 0.5
      try? await Task.sleep(for: .seconds(rest * pace))
      // Taken over by a new line: stop where it stands rather than run on to the end.
      if Task.isCancelled { return }
    }
  }
}
