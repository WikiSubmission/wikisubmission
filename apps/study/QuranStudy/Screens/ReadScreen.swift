import StudyKit
import SwiftUI
import UIKit
import WSTokens

/// The passage read, as a page of the book. It opens on the sura's heading, a framed leaf as a
/// copied sura opens under its own: its number in the rubric, its name in Arabic, its name and
/// how it is said, its count of verses, and the steps to the suras before and after. Each verse
/// then stands on the page under its own address in the rubric, a rule between one verse and
/// the next, as its words or as text. A verse is bookmarked by the mark beside its address, and
/// a long press copies it; the suras before and after stand again at the foot. One round floats
/// at the trailing corner of the foot, over the tabs: how the passage is set.
struct ReadScreen: View {
  @Environment(Study.self) private var study
  /// Whether the sura's heading is in view, which stands in for the bar's title while it is.
  @State private var opening = true

  var body: some View {
    @Bindable var study = study
    ScrollViewReader { proxy in
      ScrollView {
        LazyVStack(alignment: .leading, spacing: 0) {
          head
          ForEach(study.verses) { verse in
            // A rule between one verse and the next. Over the first there is none, only room:
            // the heading's own foot already parts it from what is above.
            if verse.id == study.verses.first?.id {
              Color.clear.frame(height: WSTokens.Space.lg).accessibilityHidden(true)
            } else {
              Rule().padding(.vertical, WSTokens.Space.lg)
            }
            if study.layout == .list, let subtitle = verse.heading {
              // A section's subtitle, standing with the verse it opens.
              Text(subtitle)
                .role(Script.heading)
                .foregroundStyle(Tint.ink1)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.bottom, WSTokens.Space.md)
                .accessibilityAddTraits(.isHeader)
            }
            VerseBlock(verse: verse, words: study.wordsByVerse[verse.ref.verse] ?? [], layout: study.layout)
              .id(verse.ref)
          }
          foot.padding(.top, WSTokens.Space.xl)
        }
        .scrollTargetLayout()
        .frame(maxWidth: WSTokens.Screen.reading)
        .frame(maxWidth: .infinity)
        .pageMargins()
        .padding(.top, WSTokens.Space.sm)
        .padding(.bottom, WSTokens.Space.md)
      }
      // Room at the foot for the floating control, so the last buttons clear it.
      .contentMargins(.bottom, WSTokens.Space.hit + WSTokens.Space.lg, for: .scrollContent)
      .scrollPosition(id: $study.place, anchor: .top)
      .onAppear { land(proxy) }
      .onChange(of: study.landing) { land(proxy) }
      // A verse opened from another tab is landed on once this one is the tab shown.
      .onChange(of: study.tab) { land(proxy) }
    }
    // A new passage is read from its first verse.
    .id(study.passage)
    .paperGround()
    .readBar(quiet: atOpening)
    .overlay(alignment: .bottomTrailing) { controls }
  }

  /// The reader's controls, floating at the trailing corner of the foot where a thumb rests,
  /// not in the bar: how the passage is set.
  private var controls: some View {
    @Bindable var study = study
    let side = WSTokens.Space.hit + WSTokens.Space.sm
    return Menu {
      Picker("How the passage is set", selection: $study.layout) {
        Label("Word by word", systemImage: "square.grid.2x2").tag(ReadLayout.grid)
        Label("Verses", systemImage: "text.alignleft").tag(ReadLayout.list)
      }
    } label: {
      // The round drawn here: a menu takes no button's style.
      Image(systemName: "ellipsis")
        .role(Script.heading)
        .foregroundStyle(Tint.onInk)
        .frame(width: side, height: side)
        .background(Tint.ink1, in: Circle())
        .contentShape(Circle())
    }
    .menuOrder(.fixed)
    .buttonStyle(.plain)
    .accessibilityLabel("Reader")
    .pageMargins()
    .padding(.bottom, WSTokens.Space.sm)
  }

  /// Whether the page stands on the sura's opening. Landed on a verse far down, the opening is
  /// never laid out to say it is out of view, so the verse the page stands on says so too.
  private var atOpening: Bool {
    opening && (study.place == nil || study.place?.verse == study.passage.verses.lowerBound)
  }

  /// The sura's heading, the leaf the page opens on, with the steps to the suras before and
  /// after at its two lower corners.
  private var head: some View {
    VStack(spacing: WSTokens.Space.xs) {
      Address(String(localized: "Sura \(study.passage.chapter)"))
      if let arabic = study.chapter?.arabic, !arabic.isEmpty {
        SuraName(arabic: arabic, scale: 2.5)
          .padding(.top, WSTokens.Space.md)
      }
      Text(study.suraName)
        .role(Script.display)
        .foregroundStyle(Tint.ink1)
        .multilineTextAlignment(.center)
        .accessibilityAddTraits(.isHeader)
      if let said {
        Text(said).role(Script.lead).foregroundStyle(Tint.ink2)
      }
      HStack(spacing: WSTokens.Space.sm) {
        stepButton(-1, glyph: "chevron.left")
        Text(facts)
          .role(Script.small)
          .foregroundStyle(Tint.ink3)
          .monospacedDigit()
          .frame(maxWidth: .infinity)
        stepButton(1, glyph: "chevron.right")
      }
      .padding(.top, WSTokens.Space.md)
    }
    .padding(WSTokens.Space.md + WSTokens.Space.xs)
    .padding(.top, WSTokens.Space.xs)
    .frame(maxWidth: .infinity)
    .leaf(framed: true)
    // Out of view once its foot has passed under the bar.
    .onGeometryChange(for: Bool.self) { proxy in
      proxy.frame(in: .scrollView).maxY > 0
    } action: { opening = $0 }
  }

  /// The sura's name as it is said, where the copy has it.
  private var said: String? {
    study.chapter.map(\.transliteration).flatMap { $0.isEmpty ? nil : $0 }
  }

  /// The sura's count of verses, or the verses studied of that count.
  private var facts: String {
    let passage = study.passage
    let count = study.chapter?.verses ?? passage.verses.count
    return study.isWholeSura
      ? (count == 1 ? String(localized: "1 verse") : String(localized: "\(count) verses"))
      : String(localized: "Verses \(passage.verses.lowerBound) to \(passage.verses.upperBound) of \(count)")
  }

  /// A step to the sura before or after, as a small round; there where there is no such sura,
  /// but disabled, so the pair keeps its place.
  private func stepButton(_ step: Int, glyph: String) -> some View {
    let chapter = study.neighbor(step)
    return Button {
      if let chapter { self.step(to: chapter) }
    } label: {
      Image(systemName: glyph)
    }
    .sealAction(small: true)
    .disabled(chapter == nil)
    .accessibilityLabel(chapter.map { Text("Sura \($0.number)") } ?? Text(step < 0 ? "No sura before" : "No sura after"))
  }

  /// The sura before at the leading end and the sura after at the trailing end, as a book's
  /// chapters step.
  private var foot: some View {
    HStack(spacing: WSTokens.Space.sm) {
      if let before = study.neighbor(-1) {
        Button {
          step(to: before)
        } label: {
          Label("Sura \(before.number)", systemImage: "chevron.left")
        }
        .ruledAction(small: true)
      }
      Spacer(minLength: 0)
      if let after = study.neighbor(1) {
        Button {
          step(to: after)
        } label: {
          Label("Sura \(after.number)", systemImage: "chevron.right").labelStyle(TrailingGlyph())
        }
        .ruledAction(small: true)
      }
    }
  }

  private func step(to chapter: StudyChapter) {
    guard let whole = chapter.passage else { return }
    Task { await study.choose(whole) }
  }

  /// Stands the verse asked for at the top, once the passage that holds it is the one read.
  private func land(_ proxy: ScrollViewProxy) {
    guard let verse = study.landing, study.verses.contains(where: { $0.ref == verse }) else { return }
    // After this pass, so the rows are laid out before they are scrolled. A verse far down a
    // lazy column is reached by an estimate of the rows between, so it is stood at the top again
    // once the rows around it are laid out; and the page is told where it stands, which a jump
    // made for it does not report.
    Task {
      proxy.scrollTo(verse, anchor: .top)
      study.place = verse
      try? await Task.sleep(for: .seconds(WSTokens.Motion.fast))
      proxy.scrollTo(verse, anchor: .top)
      study.landing = nil
    }
  }
}

/// A label with its glyph after its words, for a button that leads onward.
private struct TrailingGlyph: LabelStyle {
  func makeBody(configuration: Configuration) -> some View {
    HStack(spacing: WSTokens.Space.xs) {
      configuration.title
      configuration.icon
    }
  }
}

/// A verse on the page: its address in the rubric with the mark that bookmarks it, then its words flowed as a
/// line, or as text: the Arabic first and large, as the thing studied, its English beneath in
/// the reading size, and its footnote folded until it is asked for. Each part stands apart from
/// the next by space.
private struct VerseBlock: View {
  let verse: StudyVerse
  let words: [StudyWord]
  let layout: ReadLayout
  @Environment(Study.self) private var study
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @ScaledMetric(relativeTo: .title2) private var arabicSize = VerseBlock.arabicSize
  /// The Arabic a quarter again the reading role's, since it leads the verse here.
  private static let arabicSize = WSTokens.Role.arabic.size * 1.25
  /// Whether the footnote is open.
  @State private var noted = false

  var body: some View {
    let bookmarked = study.isBookmarked(verse.ref)
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      HStack(spacing: WSTokens.Space.sm) {
        Address(verse.ref.description)
          .accessibilityLabel("Verse \(verse.ref.verse)")
        Spacer(minLength: 0)
        Button {
          study.toggleBookmark(verse.ref)
        } label: {
          Image(systemName: bookmarked ? "bookmark.fill" : "bookmark")
            .role(Script.note)
            .foregroundStyle(bookmarked ? Tint.rubric : Tint.ink3)
            .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hitSm, alignment: .trailing)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(bookmarked ? "Remove bookmark" : "Bookmark")
        .sensoryFeedback(.selection, trigger: bookmarked)
      }
      switch layout {
      case .list: text
      case .grid: WordGrid(words: words)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(.contextMenuPreview, leafShape)
    .contextMenu {
      Button(bookmarked ? "Remove bookmark" : "Bookmark", systemImage: bookmarked ? "bookmark.slash" : "bookmark") {
        study.toggleBookmark(verse.ref)
      }
      Button("Copy", systemImage: "doc.on.doc") {
        UIPasteboard.general.string = "[\(verse.ref)] \(verse.plainEnglish)"
      }
    }
  }

  @ViewBuilder private var text: some View {
    Text(verse.arabic)
      .font(.custom(WSTokens.quranFace, size: Self.arabicSize, relativeTo: .title2))
      .foregroundStyle(Tint.ink1)
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      .environment(\.layoutDirection, .rightToLeft)
      .padding(.top, -arabicSize * WSTokens.quranUnusedAscent)
    Text(verse.plainEnglish)
      .role(Script.verse)
      .foregroundStyle(Tint.ink1)
      .fixedSize(horizontal: false, vertical: true)
    if let note = verse.note {
      footnote(note)
    }
  }

  /// The footnote behind its own word: folded, the verse is its text alone; pressed, the note
  /// falls open beneath, and pressed again it folds. The chevron takes the rubric.
  private func footnote(_ note: String) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      Button {
        withAnimation(reduceMotion ? nil : WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { noted.toggle() }
      } label: {
        HStack(spacing: WSTokens.Space.xs) {
          Text("Footnote")
            .role(Script.small, weight: .semibold)
            .foregroundStyle(Tint.ink2)
          Image(systemName: "chevron.down")
            .imageScale(.small)
            .fontWeight(.semibold)
            .foregroundStyle(Tint.rubric)
            .rotationEffect(.degrees(noted ? 180 : 0))
        }
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .accessibilityValue(noted ? Text("Shown") : Text("Folded"))
      if noted {
        Text(note)
          .role(Script.note)
          .foregroundStyle(Tint.ink2)
          .fixedSize(horizontal: false, vertical: true)
          .transition(.opacity)
      }
    }
  }
}
