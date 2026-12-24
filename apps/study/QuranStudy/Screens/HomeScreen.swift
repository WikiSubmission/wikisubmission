import StudyKit
import SwiftUI
import WSTokens

/// The home, the first tab, which the reader opens out of, set as a book opens: the page's head
/// with the app's name and the magnifier; the sura in hand on a framed leaf, its name across
/// from its name in Arabic, where the person stands in it and how far through, which takes them
/// back there; a word for the day on a leaf; every sura as a
/// row of leaves that scrolls sideways, each opening in the reader; then the roots the Quran's
/// words grow from, the most used first, each opening its words. The Suras heading and the
/// magnifier open every sura as a list, where a sura is found by its number or name
/// and a verse by its address ("9:12").
struct HomeScreen: View {
  @Environment(Study.self) private var study
  /// Whether every sura is up as a list.
  @State private var browsing = false
  @State private var showsRoots = false

  /// How many roots the row holds; its heading opens them all.
  private static let shelved = 24

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: WSTokens.Space.xl) {
        VStack(spacing: WSTokens.Space.md) {
          PageHead("Quran Study", actions: {
            Button("Search", systemImage: "magnifyingglass") { browsing = true }
              .sealAction()
          })
          .padding(.bottom, WSTokens.Space.xs)
          InHand()
          DayWord()
        }
        .frame(maxWidth: WSTokens.Screen.reading)
        .frame(maxWidth: .infinity)
        .pageMargins()
        VStack(alignment: .leading, spacing: WSTokens.Space.md) {
          SectionHead(title: "Suras", more: { browsing = true }).pageMargins()
          SuraShelf()
        }
        if !study.roots.isEmpty {
          VStack(alignment: .leading, spacing: WSTokens.Space.md) {
            SectionHead(title: "Roots", more: { showsRoots = true }).pageMargins()
            RootShelf(roots: Array(study.roots.prefix(Self.shelved)))
          }
          .transition(.opacity)
        }
      }
      .padding(.bottom, WSTokens.Space.xl)
      .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: study.roots.isEmpty)
    }
    .scrollIndicators(.hidden)
    .paperGround()
    .navigationTitle("Quran Study")
    .tabPage()
    .navigationDestination(isPresented: $showsRoots) { RootsScreen() }
    .navigationDestination(for: StudyRoot.self) { RootScreen(root: $0) }
    .sheet(isPresented: $browsing) {
      PassageSheet(reads: true).environment(study)
    }
    .task(id: study.copy) { await study.loadRoots() }
  }
}

/// A sura's name in Arabic, in the Quran's face, at a share of the reading Arabic's size. The
/// face keeps room over and under its line for the marks a verse carries; a name carries few,
/// so the line stands in a little more than its letters' height, the letters at its middle,
/// and what is set beside or under it sits close and level.
struct SuraName: View {
  let arabic: String
  var scale: CGFloat = 1.75
  @ScaledMetric(relativeTo: .title) private var unit: CGFloat = 1

  /// How far under the middle of the face's line a name's letters sit, as a share of their
  /// size, as a root's letters do (`RootLetters`).
  private static let low: CGFloat = 0.39

  var body: some View {
    let size = WSTokens.Role.arabic.size * scale
    Text(arabic)
      .font(.custom(WSTokens.quranFace, size: size, relativeTo: .title))
      .foregroundStyle(Tint.ink1)
      .lineLimit(1)
      .minimumScaleFactor(0.5)
      .fixedSize(horizontal: false, vertical: true)
      .offset(y: -size * unit * Self.low)
      .frame(height: size * unit * 1.5)
      .environment(\.layoutDirection, .rightToLeft)
      .accessibilityHidden(true)
  }
}

/// The sura in hand on a framed leaf: Begin or Continue in the rubric, then the sura's name
/// and how it is said at the leading edge with its name in Arabic across from them, a line of
/// how far through, and where the person stands. A tap goes back to that verse in the reader.
private struct InHand: View {
  @Environment(Study.self) private var study

  var body: some View {
    Button {
      study.resume()
    } label: {
      VStack(alignment: .leading, spacing: WSTokens.Space.md) {
        HStack(alignment: .firstTextBaseline) {
          Text(study.stood == nil ? "Begin" : "Continue")
            .role(Script.small, weight: .semibold)
            .foregroundStyle(Tint.rubric)
          Spacer(minLength: WSTokens.Space.sm)
          Image(systemName: "arrow.forward")
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(Tint.rubric)
            .accessibilityHidden(true)
        }
        HStack(alignment: .center, spacing: WSTokens.Space.md) {
          VStack(alignment: .leading, spacing: 2) {
            Text(study.suraName)
              .role(Script.title)
              .foregroundStyle(Tint.ink1)
              .multilineTextAlignment(.leading)
              .fixedSize(horizontal: false, vertical: true)
            if let said {
              Text(said).role(Script.said).foregroundStyle(Tint.ink2)
            }
          }
          Spacer(minLength: 0)
          if let arabic = study.chapter?.arabic, !arabic.isEmpty {
            SuraName(arabic: arabic, scale: 2).layoutPriority(-1)
          }
        }
        VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
          if let reached = study.reached {
            Meter(share: reached)
          }
          Text(foot)
            .role(Script.small)
            .foregroundStyle(Tint.ink3)
            .monospacedDigit()
            .contentTransition(.numericText())
        }
      }
      .padding(WSTokens.Space.md + WSTokens.Space.xs)
      .frame(maxWidth: .infinity, alignment: .leading)
      .leaf(framed: true)
      .contentShape(leafShape)
    }
    .leafPress()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text("\(study.stood == nil ? "Begin" : "Continue"), \(study.suraName), \(foot)"))
    .accessibilityAddTraits(.isButton)
  }

  /// The sura's name as it is said, where it has one.
  private var said: String? {
    let name = study.chapter?.transliteration ?? ""
    return name.isEmpty ? nil : name
  }

  /// Where the person stands in the passage, or what the passage is before they have read it.
  private var foot: String {
    let verses = study.passage.verses
    if let stood = study.stood {
      return String(localized: "Verse \(stood) of \(study.chapter?.verses ?? verses.upperBound)")
    }
    return study.isWholeSura
      ? String(localized: "Sura \(study.passage.chapter), \(verses.count) verses")
      : String(localized: "Sura \(study.passage.chapter), verses \(verses.lowerBound) to \(verses.upperBound)")
  }
}

/// A word for the day on a leaf: the word large over how it is said, a stroke of the rubric,
/// what it means, and where it stands at the leaf's foot; a tap raises its sheet. Another draws
/// a word from the whole Quran in its place for as long as the page stands; each launch opens
/// on the day's word again. Until its word comes, the leaf holds its room as the system's
/// placeholder.
private struct DayWord: View {
  @Environment(Study.self) private var study
  @State private var word: StudyWord?
  /// A number drawn in place of the day's, for as long as the page stands.
  @State private var drawn: Int?

  /// The day as a number, the same all day.
  private static var today: Int {
    Calendar.current.ordinality(of: .day, in: .era, for: .now) ?? 0
  }

  private static let held = StudyWord(
    key: WordKey(chapter: 1, verse: 1, index: 1), arabic: "بِسْمِ", transliteration: "bismi", gloss: "In the name")

  var body: some View {
    let shown = word ?? Self.held
    VStack(spacing: WSTokens.Space.sm) {
      HStack(alignment: .center) {
        Text(drawn == nil ? "Word of the day" : "Another word")
          .role(Script.small, weight: .semibold)
          .foregroundStyle(Tint.rubric)
          .lineLimit(1)
        Spacer(minLength: WSTokens.Space.sm)
        Button("Another word", systemImage: "arrow.clockwise") {
          drawn = Int.random(in: 0..<Int(Int32.max))
        }
        .sealAction(small: true)
        .disabled(word == nil)
      }
      VStack(spacing: WSTokens.Space.sm) {
        WordFace(word: shown)
        RubricDash()
        Text(shown.gloss)
          .role(Script.gloss)
          .foregroundStyle(Tint.ink1)
          .multilineTextAlignment(.center)
          .lineLimit(2)
      }
      .redacted(reason: word == nil ? .placeholder : [])
      .id(shown.key)
      .transition(.opacity)
      Text(citation(shown.key.verseRef))
        .role(Script.small)
        .foregroundStyle(Tint.ink3)
        .monospacedDigit()
        .redacted(reason: word == nil ? .placeholder : [])
        .padding(.top, WSTokens.Space.xs)
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity)
    .leaf()
    .contentShape(leafShape)
    .onTapGesture { if let word { study.word = word } }
    .accessibilityElement(children: .combine)
    .accessibilityHint("Shows the word")
    .animation(.easeInOut(duration: WSTokens.Motion.page), value: word)
    // Drawn once the roots are counted, and again for each number asked for.
    .task(id: Draw(number: drawn ?? Self.today, roots: study.roots.count)) {
      guard let next = await study.word(drawn: drawn ?? Self.today), !Task.isCancelled else { return }
      word = next
    }
  }

  /// What a draw is made from, so one is made again when either changes.
  private struct Draw: Equatable {
    let number: Int
    let roots: Int
  }

  /// "The Heifer, 2:255".
  private func citation(_ verse: VerseRef) -> String {
    let name = study.chapters.first { $0.number == verse.chapter }?.english ?? ""
    return name.isEmpty ? verse.description : "\(name), \(verse.description)"
  }
}

/// Every sura as a row of leaves, in the Quran's order, a little over two to a phone's width so
/// the next one's edge invites the swipe: its number in the rubric and its count of verses at
/// the head, its name in Arabic at the middle, its name and how it is said at the foot. A tap
/// opens the sura whole in the reader.
private struct SuraShelf: View {
  @Environment(Study.self) private var study

  var body: some View {
    Shelf(size: .covers) {
      ForEach(study.chapters) { chapter in
        let name = chapter.english.isEmpty ? String(localized: "Sura \(chapter.number)") : chapter.english
        Button {
          Task { await study.read(chapter) }
        } label: {
          VStack(spacing: WSTokens.Space.xs) {
            HStack(alignment: .firstTextBaseline) {
              Address("\(chapter.number)")
              Spacer(minLength: WSTokens.Space.xs)
              Text(chapter.verses, format: .number)
                .role(Script.small)
                .foregroundStyle(Tint.ink3)
                .monospacedDigit()
            }
            SuraName(arabic: chapter.arabic.isEmpty ? " " : chapter.arabic)
              .padding(.vertical, WSTokens.Space.xs)
            // The names close together at the head of the room two lines of name would take,
            // so every leaf is one height and a short name leaves no gap over how it is said.
            ZStack(alignment: .top) {
              VStack(spacing: 2) {
                Text(verbatim: " ").role(Script.label).lineLimit(2, reservesSpace: true)
                Text(verbatim: " ").role(Script.said)
              }
              .hidden()
              VStack(spacing: 2) {
                Text(name)
                  .role(Script.label)
                  .foregroundStyle(Tint.ink1)
                  .multilineTextAlignment(.center)
                  .lineLimit(2)
                if !chapter.transliteration.isEmpty {
                  Text(chapter.transliteration)
                    .role(Script.said)
                    .foregroundStyle(Tint.ink3)
                    .lineLimit(1)
                }
              }
            }
          }
          .padding(WSTokens.Space.md)
          .frame(maxWidth: .infinity)
          .leaf()
          .contentShape(leafShape)
        }
        .leafPress()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("Sura \(chapter.number), \(name), \(chapter.verses) verses"))
        .shelfItem(.covers)
      }
    }
  }
}

/// Roots as a row of leaves: a root's letters large, the meaning most of its words carry, and
/// how many words of the Quran come from it. A leaf opens the root's words.
private struct RootShelf: View {
  let roots: [StudyRoot]

  var body: some View {
    Shelf(size: .covers, even: true) {
      ForEach(roots) { root in
        NavigationLink(value: root) {
          VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
            RootLetters(root: root, scale: 1.5)
              .frame(maxWidth: .infinity, alignment: .trailing)
            Spacer(minLength: WSTokens.Space.sm)
            Text(root.gloss)
              .role(Script.label)
              .foregroundStyle(Tint.ink1)
              .multilineTextAlignment(.leading)
              .lineLimit(2)
            Text("\(root.uses) words")
              .role(Script.small)
              .foregroundStyle(Tint.ink3)
              .monospacedDigit()
          }
          .padding(WSTokens.Space.md)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
          .leaf()
          .contentShape(leafShape)
        }
        .leafPress()
        .accessibilityElement(children: .combine)
        .shelfItem(.covers)
      }
    }
  }
}
