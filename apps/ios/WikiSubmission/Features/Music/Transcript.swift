import SwiftUI
import WSTokens

/// A line of a recording's transcript and the second it starts (`library_text_parts`, timed).
struct TranscriptCue: Identifiable, Hashable, Sendable {
  let position: Int
  let body: String
  let start: Double
  /// A recited verse's line in the language it is recited in, where that is not the reader's own:
  /// the Arabic under an Arabic reciter, the Persian under a Persian one.
  var recited: String? = nil
  /// The recited line is the original Arabic, set in the Quran's face.
  var recitedArabic = false
  var id: Int { position }

  /// The line being said at `elapsed`: the last that has started. The lines are in order, so it
  /// is found by halving rather than read through, four times a second.
  static func current(in cues: [TranscriptCue], at elapsed: Double) -> Int? {
    var low = 0
    var high = cues.count - 1
    var found: Int?
    while low <= high {
      let mid = (low + high) / 2
      if cues[mid].start <= elapsed {
        found = mid
        low = mid + 1
      } else {
        high = mid - 1
      }
    }
    return found
  }
}

/// A recording's transcript in Now Playing, as Music shows a song's lyrics while it is sung, and
/// a recitation's verses the same way: the line being said in the first ink, the rest held back,
/// the view following the line a third of the way down. A tap on a line plays from there (the
/// recording from its second, the recitation from that verse). Moving the words by hand stops
/// them following for a few seconds, so a line further on can be found and tapped.
struct TranscriptView: View {
  let cues: [TranscriptCue]
  /// The line lit, by its place in `cues`: the one being said, or the verse being recited.
  let current: Int?
  /// What a tap on a line does, for VoiceOver: "Plays from 4:10", "Recites verse 5".
  let hint: (TranscriptCue) -> String
  let choose: (TranscriptCue) -> Void
  /// When the transcript was last moved by hand.
  @State private var touched = Date.distantPast

  /// How long a hand on the transcript keeps it from following.
  private static let rest: TimeInterval = 4
  private static let anchor = UnitPoint(x: 0.5, y: 0.3)

  var body: some View {
    ScrollViewReader { proxy in
      ScrollView {
        LazyVStack(alignment: .leading, spacing: WSTokens.Space.md) {
          ForEach(Array(cues.enumerated()), id: \.element.id) { index, cue in
            Button {
              touched = .distantPast
              choose(cue)
            } label: {
              VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
                Text(cue.body)
                  .role(WSTokens.Role.heading)
                  .multilineTextAlignment(.leading)
                  .frame(maxWidth: .infinity, alignment: .leading)
                // The words as they are recited, beneath the reader's, in their own direction.
                if let recited = cue.recited {
                  Text(recited)
                    .role(cue.recitedArabic ? WSTokens.Role.arabic : WSTokens.Role.lead)
                    .reads(recited, fills: true)
                }
              }
              .foregroundStyle(index == current ? WSTokens.Color.ink1 : WSTokens.Color.ink3)
              .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .id(cue.id)
            .accessibilityLabel(cue.recited.map { "\(cue.body)\n\($0)" } ?? cue.body)
            .accessibilityHint(hint(cue))
          }
        }
        .padding(.vertical, WSTokens.Space.xl)
        .animation(.easeOut(duration: WSTokens.Motion.settle), value: current)
      }
      .scrollIndicators(.hidden)
      .simultaneousGesture(DragGesture(minimumDistance: WSTokens.Space.xs).onChanged { _ in touched = .now })
      .mask(
        LinearGradient(
          stops: [
            .init(color: .clear, location: 0), .init(color: .black, location: 0.08),
            .init(color: .black, location: 0.9), .init(color: .clear, location: 1),
          ],
          startPoint: .top, endPoint: .bottom
        )
      )
      .onAppear {
        if let current { proxy.scrollTo(cues[current].id, anchor: Self.anchor) }
      }
      .onChange(of: current) { _, now in
        guard let now, Date.now.timeIntervalSince(touched) > Self.rest else { return }
        withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.page)) { proxy.scrollTo(cues[now].id, anchor: Self.anchor) }
      }
    }
  }
}
