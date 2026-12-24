import StudyKit
import SwiftUI
import WSTokens

/// The home, the first tab, which the reader opens out of, set as the WikiSubmission app sets
/// its Quran front: a row that swipes, the sura in hand on its painting, where the person stands
/// in it and how far through, which takes them back there, then a word for the day on glass;
/// then every sura as a shelf of its paintings, each opening in the reader; then the roots the
/// Quran's words grow from, the most used first, each opening its words. The Suras heading and
/// the magnifier in the bar open every sura as a list, where a sura is found by its number or
/// name and a verse by its address ("9:12").
struct HomeScreen: View {
  @Environment(Study.self) private var study
  /// Whether every sura is up as a list.
  @State private var browsing = false
  @State private var showsRoots = false

  /// How many roots the shelf holds; its heading opens them all.
  private static let shelved = 24

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 0) {
        HomeHead()
          .pageSection(band: false)
          // The folds of light the WikiSubmission app's Quran front opens on, reaching up under
          // the title and staying behind at half speed, fading, as the page scrolls.
          .background(alignment: .top) {
            Backdrop(drawing: .flourish, prominence: 1.5)
              .frame(height: WSTokens.Figure.hero * 1.6)
              .offset(y: -WSTokens.Figure.hero * 0.9)
              .visualEffect { content, proxy in
                let risen = max(0, -proxy.frame(in: .scrollView).minY)
                return content.offset(y: risen * 0.5).opacity(1 - min(1, risen / 360))
              }
          }
        VStack(alignment: .leading, spacing: WSTokens.Space.md) {
          SectionHeader(title: "Suras", more: { browsing = true })
          SuraShelf()
        }
        .pageSection(band: true)
        if !study.roots.isEmpty {
          VStack(alignment: .leading, spacing: WSTokens.Space.md) {
            SectionHeader(title: "Roots", more: { showsRoots = true })
            RootShelf(roots: Array(study.roots.prefix(Self.shelved)))
          }
          .pageSection(band: false)
          .transition(.opacity)
        }
      }
      .padding(.bottom, WSTokens.Space.xl)
      .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: study.roots.isEmpty)
    }
    .scrollIndicators(.hidden)
    .background(WSTokens.Color.page.ignoresSafeArea())
    .navigationTitle("Quran Study")
    .toolbar {
      ToolbarItem(placement: .topBarTrailing) {
        Button("Search", systemImage: "magnifyingglass") { browsing = true }
      }
    }
    .navigationDestination(isPresented: $showsRoots) { RootsScreen() }
    .navigationDestination(for: StudyRoot.self) { RootScreen(root: $0) }
    .sheet(isPresented: $browsing) {
      PassageSheet(reads: true).environment(study)
    }
    .task(id: study.copy) { await study.loadRoots() }
  }
}

/// The head of the home: the row that swipes, as the WikiSubmission app's day row does, each
/// card the page's width less a little so the next shows at the edge, the two one height.
private struct HomeHead: View {
  @Environment(Study.self) private var study

  /// The row's least height, the WikiSubmission app's compact day row's.
  private static let height = WSTokens.Space.xl * 6

  var body: some View {
    Shelf(even: true) {
      Button {
        study.resume()
      } label: {
        ContinueCard(
          caption: study.stood == nil ? String(localized: "Begin") : String(localized: "Continue"),
          title: study.suraName,
          subtitle: said,
          foot: foot,
          progress: study.reached,
          visual: "sura-\(study.passage.chapter)",
          tone: ChapterTone.tone(study.passage.chapter)
        )
        .frame(minHeight: Self.height)
      }
      .buttonStyle(.plain)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text("\(study.stood == nil ? "Begin" : "Continue"), \(study.suraName), \(foot)"))
      .accessibilityAddTraits(.isButton)
      .shelfItem()
      DayWord()
        .frame(minHeight: Self.height)
        .shelfItem()
    }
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

/// A word for the day on glass, as the WikiSubmission app holds up the day's verse: the word
/// large over how it is said, what it means, and where it stands at the card's foot; a tap
/// raises its sheet. Another draws a word from the whole Quran in its place for as long as the
/// page stands; each launch opens on the day's word again. Until its word comes, the card holds
/// its room as the system's placeholder.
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
          .role(WSTokens.Role.caption, weight: .semibold)
          .textCase(.uppercase)
          .tracking(WSTokens.Role.caption.size * 0.08)
          .foregroundStyle(WSTokens.Color.ink3)
          .lineLimit(1)
        Spacer(minLength: WSTokens.Space.sm)
        Button("Another word", systemImage: "arrow.clockwise") {
          drawn = Int.random(in: 0..<Int(Int32.max))
        }
        .labelStyle(.iconOnly)
        .glassAction(size: .small)
        .disabled(word == nil)
      }
      Spacer(minLength: 0)
      VStack(spacing: WSTokens.Space.sm) {
        WordFace(word: shown)
        Text(shown.gloss)
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
          .multilineTextAlignment(.center)
          .lineLimit(2)
      }
      .redacted(reason: word == nil ? .placeholder : [])
      .id(shown.key)
      .transition(.opacity)
      Spacer(minLength: 0)
      Text(citation(shown.key.verseRef))
        .role(WSTokens.Role.subhead)
        .foregroundStyle(WSTokens.Color.ink2)
        .monospacedDigit()
        .redacted(reason: word == nil ? .placeholder : [])
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(WSTokens.Space.md)
    // The row's height, the tallest card's, so the glass stands as tall as the card beside it.
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .glassSurface()
    .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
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

/// Every sura as a shelf of its paintings, in the Quran's order, a little over two to a phone's
/// width so the next one's edge invites the swipe: its name and how it is said at the head, its
/// number at the foot. A tap opens the sura whole in the reader.
private struct SuraShelf: View {
  @Environment(Study.self) private var study

  var body: some View {
    Shelf(size: .covers) {
      ForEach(study.chapters) { chapter in
        let name = chapter.english.isEmpty ? String(localized: "Sura \(chapter.number)") : chapter.english
        Button {
          Task { await study.read(chapter) }
        } label: {
          Poster(
            visual: "sura-\(chapter.number)",
            tone: ChapterTone.tone(chapter.number),
            title: name,
            subtitle: chapter.transliteration.isEmpty ? nil : chapter.transliteration,
            figure: "\(chapter.number)",
            label: Text("Sura \(chapter.number), \(name)"),
            aspect: WSTokens.Aspect.chapter
          )
        }
        .buttonStyle(.plain)
        .shelfItem(.covers)
      }
    }
  }
}

/// Roots as a shelf of glass tiles: a root's letters large, the meaning most of its words carry,
/// and how many words of the Quran come from it. A tile opens the root's words.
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
              .role(WSTokens.Role.label)
              .foregroundStyle(WSTokens.Color.ink1)
              .multilineTextAlignment(.leading)
              .lineLimit(2)
            Text("\(root.uses) words")
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink3)
              .monospacedDigit()
          }
          .padding(WSTokens.Space.md)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
          .glassSurface()
          .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .shelfItem(.covers)
      }
    }
  }
}
