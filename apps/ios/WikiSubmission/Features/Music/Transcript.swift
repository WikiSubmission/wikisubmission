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
  /// The translations a recited verse's lines are in, so each is set in its own face and direction
  /// (`translationFace`, `directed`): left to the system, Persian and Urdu fell to a slanted
  /// Nastaliq face, set from the left, its lines all but touching. Nil for a recording's line.
  var bodyTranslation: Translation? = nil
  var recitedTranslation: Translation? = nil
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
  /// The gap from one verse with its recited line to the next, wider than the step inside a verse;
  /// a recording's lines, one each, keep the closer gap.
  private var lines: CGFloat { cues.first?.bodyTranslation != nil ? WSTokens.Space.lg : WSTokens.Space.md }

  /// A line in its translation's face and direction, where it is a verse's; a recording's line in
  /// the role, set in the direction its own words read.
  @ViewBuilder
  private func line(_ text: String, in translation: Translation?, role: WSTokens.TextRole) -> some View {
    if let translation {
      Text(text).translationFace(translation, role: role).directed(translation)
    } else {
      Text(text).role(role).reads(text, fills: true)
    }
  }

  var body: some View {
    ScrollViewReader { proxy in
      ScrollView {
        LazyVStack(alignment: .leading, spacing: lines) {
          ForEach(Array(cues.enumerated()), id: \.element.id) { index, cue in
            Button {
              touched = .distantPast
              choose(cue)
            } label: {
              // A verse's lines kept together, set a step apart, with a wider gap between one
              // verse and the next (`lines`), so the recited line reads as the verse's own.
              VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
                line(cue.body, in: cue.bodyTranslation, role: WSTokens.Role.heading)
                // The words as they are recited, beneath the reader's, in their own direction.
                if let recited = cue.recited {
                  if cue.recitedArabic {
                    Text(recited)
                      .role(WSTokens.Role.arabic)
                      .reads(recited, fills: true)
                  } else {
                    line(recited, in: cue.recitedTranslation, role: WSTokens.Role.lead)
                  }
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
