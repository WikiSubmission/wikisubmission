import StudyKit
import SwiftUI
import WSTokens

/// Practice, the tab the two drills open inside, on the ground they stand on: the drills side by
/// side as tiles in the WikiSubmission app's tones and geometry, each opening its drill and
/// saying how many of the passage's words were last answered right there, of how many, the roots
/// a known word belongs to, and a meter of the same; under them the verses of the sura that are
/// practiced, which open on two wheels; then the words last answered wrong in either drill, and
/// the passage's words that come most often, the ones worth knowing first, each raising its
/// sheet.
struct PracticeScreen: View {
  @Environment(Study.self) private var study
  /// The passage's commonest words, counted when its words change.
  @State private var common: [Common] = []

  /// A word of the passage with how many times the passage has it.
  private struct Common: Equatable {
    let word: StudyWord
    let times: Int
  }

  /// How many of the commonest words are listed.
  private static let shown = 20

  /// How many missed words are listed; the count beside the heading says the rest.
  private static let listed = 100

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
        VStack(spacing: WSTokens.Space.sm) {
          // One height, the taller's, however their words wrap.
          HStack(alignment: .top, spacing: WSTokens.Space.sm) {
            tile(.flashcards)
            tile(.choices)
          }
          .fixedSize(horizontal: false, vertical: true)
          verses
        }
        missed
        mostUsed
      }
      .drillColumn()
    }
    .drillGround()
    .studyBar()
    .task(id: study.reading) { common = Self.common(in: study.words) }
  }

  /// The words written the same way, counted, the most frequent first and equal counts in the
  /// Quran's order, each as its first place in the passage.
  private static func common(in words: [StudyWord]) -> [Common] {
    Dictionary(grouping: words.filter(\.isStudied), by: \.arabic)
      .compactMap { group in group.value.min { $0.key < $1.key }.map { Common(word: $0, times: group.value.count) } }
      .filter { $0.times > 1 }
      .sorted { ($1.times, $0.word.key) < ($0.times, $1.word.key) }
      .prefix(shown)
      .map { $0 }
  }

  private func tile(_ drill: Drill) -> some View {
    let words = study.progress.score(drill, over: study.words)
    let roots = study.progress.rootScore(drill, among: study.words)
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    let cards = drill == .flashcards
    return Button {
      study.drill = [drill]
    } label: {
      VStack(alignment: .leading, spacing: 2) {
        Text(cards ? "Flashcards" : "Choices")
          .role(WSTokens.Role.heading)
        Spacer(minLength: WSTokens.Space.xl)
        Text(words.known, format: .number)
          .role(WSTokens.Role.numeral)
          .monospacedDigit()
          .contentTransition(.numericText())
        // The tile's white is its only ink, so its second is the white held back.
        Group {
          Text("of \(words.total) words")
          Text("\(roots.known) of \(roots.total) roots")
        }
        .role(WSTokens.Role.subhead)
        .monospacedDigit()
        .opacity(0.8)
        meter(words).padding(.top, WSTokens.Space.sm)
      }
      .multilineTextAlignment(.leading)
      .foregroundStyle(WSTokens.Color.accentInk)
      .padding(WSTokens.Space.md)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .background {
        TileBackdrop(
          tone: cards ? WSTokens.Color.tileIndigo : WSTokens.Color.tilePlum,
          pattern: cards ? .rays : .rings, flip: cards)
      }
      .clipShape(shape)
      .contentShape(shape)
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .combine)
  }

  /// The words known as a share of a track, in the tile's white.
  private func meter(_ score: Score) -> some View {
    Capsule()
      .fill(WSTokens.Color.accentInk.opacity(0.25))
      .frame(height: WSTokens.Space.xs)
      .overlay(alignment: .leading) {
        GeometryReader { space in
          Capsule().fill(WSTokens.Color.accentInk).frame(width: space.size.width * score.fraction)
        }
      }
      .clipShape(Capsule())
      .accessibilityHidden(true)
  }

  /// The verses practiced, as a row that says them and opens the wheels that set them.
  private var verses: some View {
    Button {
      study.ranging = true
    } label: {
      HStack(spacing: WSTokens.Space.sm) {
        Text("Verses").role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        Spacer(minLength: WSTokens.Space.sm)
        Text(study.isWholeSura ? String(localized: "All") : String(localized: "\(study.passage.verses.lowerBound) to \(study.passage.verses.upperBound)"))
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
          .monospacedDigit()
        Image(systemName: "chevron.forward")
          .font(.footnote.weight(.semibold))
          .foregroundStyle(WSTokens.Color.ink3)
          .accessibilityHidden(true)
      }
      .padding(WSTokens.Space.md)
      .frame(maxWidth: .infinity)
      .glassSurface()
      .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .combine)
  }

  @ViewBuilder private var mostUsed: some View {
    if !common.isEmpty {
      let times = Dictionary(uniqueKeysWithValues: common.map { ($0.word.key, $0.times) })
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        Text("Most used")
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
          .accessibilityAddTraits(.isHeader)
        WordRows(words: common.map(\.word), place: { "\(times[$0.key] ?? 1)\u{00D7}" }) {
          study.word = $0
        }
      }
    }
  }

  /// The passage's words last answered wrong in either drill, in the Quran's order.
  private var missedWords: [StudyWord] {
    let cards = study.progress[.flashcards]
    let choices = study.progress[.choices]
    return study.words.filter { cards[$0.key] == .missed || choices[$0.key] == .missed }
  }

  @ViewBuilder private var missed: some View {
    let words = missedWords
    if !words.isEmpty {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        CountedHeading(title: "Missed", count: words.count)
        WordRows(words: Array(words.prefix(Self.listed)), place: { String(localized: "\($0.key.verse)") }) {
          study.word = $0
        }
      }
    }
  }
}
