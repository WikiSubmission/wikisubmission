import StudyKit
import SwiftUI
import UIKit
import WSTokens

/// The reader, the one screen the app stands on. It opens on the sura's name, large, with its
/// count of verses and the steps to the suras before and after; the name opens every sura. Each
/// verse then stands on the page under its own address, a hairline between one verse and the
/// next, as its words or as text. A verse is bookmarked by the mark beside its address, and a
/// long press copies it; the suras before and after stand again at the foot. One round of glass
/// floats at the trailing corner of the foot: how the passage is set, and the ways out to
/// Practice and Saved.
struct ReadScreen: View {
  @Environment(Study.self) private var study
  /// Whether the sura's opening is in view, which stands in for the bar's title while it is.
  @State private var opening = true
  /// How far the bar reaches down the screen, which the opening has gone behind once past it.
  @State private var bar: CGFloat = 0

  var body: some View {
    @Bindable var study = study
    ScrollViewReader { proxy in
      ScrollView {
        LazyVStack(alignment: .leading, spacing: 0) {
          head
          ForEach(study.verses) { verse in
            Rectangle()
              .fill(WSTokens.Color.hairline1)
              .frame(height: WSTokens.hairline)
              .padding(.vertical, WSTokens.Space.lg)
              .accessibilityHidden(true)
            if study.layout == .list, let subtitle = verse.heading {
              // A section's subtitle, standing with the verse it opens.
              Text(subtitle)
                .role(WSTokens.Role.heading)
                .foregroundStyle(WSTokens.Color.ink1)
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
        .pageGutter()
        .padding(.vertical, WSTokens.Space.md)
      }
      // Room at the foot for the floating control, so the last buttons clear it.
      .contentMargins(.bottom, WSTokens.Space.hit + WSTokens.Space.lg, for: .scrollContent)
      .scrollPosition(id: $study.place, anchor: .top)
      .onGeometryChange(for: CGFloat.self) { $0.safeAreaInsets.top } action: { bar = $0 }
      .onAppear { land(proxy) }
      .onChange(of: study.landing) { land(proxy) }
      // A verse opened from a screen over the reader is landed on once the reader is back.
      .onChange(of: study.path) { land(proxy) }
    }
    // A new passage is read from its first verse.
    .id(study.passage)
    .pageBackground()
    .readBar(quiet: atOpening)
    .overlay(alignment: .bottomTrailing) { controls }
  }

  /// The reader's controls, floating at the trailing corner of the foot where a thumb rests,
  /// not in the bar: how the passage is set, then the ways out of the reader.
  private var controls: some View {
    @Bindable var study = study
    return Menu {
      Picker("How the passage is set", selection: $study.layout) {
        Label("Word by word", systemImage: "square.grid.2x2").tag(TileLayout.grid)
        Label("Verses", systemImage: "text.alignleft").tag(TileLayout.list)
      }
      Divider()
      Button("Practice", systemImage: "rectangle.on.rectangle") { study.path = [.practice] }
      Button("Saved", systemImage: "bookmark") { study.path = [.saved] }
    } label: {
      // The round drawn here, on the app's own glass: a menu takes no button's glass from a
      // style, and stood as three bare dots over the text.
      Image(systemName: "ellipsis")
        .role(WSTokens.Role.heading)
        .foregroundStyle(WSTokens.Color.ink1)
        .frame(width: WSTokens.Space.hit + WSTokens.Space.sm, height: WSTokens.Space.hit + WSTokens.Space.sm)
        .glassSurface(radius: WSTokens.Radius.pill, interactive: true)
        .contentShape(Circle())
    }
    .menuOrder(.fixed)
    .buttonStyle(.plain)
    .accessibilityLabel("Reader")
    .pageGutter()
    .padding(.bottom, WSTokens.Space.sm)
  }

  /// Whether the page stands on the sura's opening. Landed on a verse far down, the opening is
  /// never laid out to say it is out of view, so the verse the page stands on says so too.
  private var atOpening: Bool {
    opening && (study.place == nil || study.place?.verse == study.passage.verses.lowerBound)
  }

  /// The sura's opening: its name, large, which opens every sura, over where the passage is in
  /// it, and the steps to the suras on either side.
  private var head: some View {
    HStack(alignment: .center, spacing: WSTokens.Space.sm) {
      Button {
        study.choosing = true
      } label: {
        VStack(alignment: .leading, spacing: WSTokens.Space.xs / 2) {
          ChevronTitle(study.suraName)
            .role(WSTokens.Role.title)
            .foregroundStyle(WSTokens.Color.ink1)
            .fixedSize(horizontal: false, vertical: true)
          Text(extent)
            .role(WSTokens.Role.subhead)
            .foregroundStyle(WSTokens.Color.ink2)
            .monospacedDigit()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .accessibilityAddTraits(.isHeader)
      .accessibilityHint("Chooses a sura")
      HStack(spacing: WSTokens.Space.xs) {
        stepButton(-1, glyph: "chevron.left")
        stepButton(1, glyph: "chevron.right")
      }
    }
    .padding(.top, WSTokens.Space.sm)
    // In the window's space, where the bar's reach is its foot: the scroll's own space starts
    // under the bar, so the opening read as gone while it stood in full view.
    .onGeometryChange(for: Bool.self) { [bar] in $0.frame(in: .global).maxY > bar } action: { opening = $0 }
  }

  /// Where the passage is in its sura: the sura whole by its count of verses, a part of it by
  /// its verses.
  private var extent: String {
    let passage = study.passage
    let count = study.chapter?.verses ?? passage.verses.count
    guard !study.isWholeSura else {
      return count == 1
        ? String(localized: "Sura \(passage.chapter), 1 verse")
        : String(localized: "Sura \(passage.chapter), \(count) verses")
    }
    return String(localized: "Sura \(passage.chapter), verses \(passage.verses.lowerBound) to \(passage.verses.upperBound) of \(count)")
  }

  /// A step to the sura before or after, as a round of glass; there where there is no such sura,
  /// but disabled, so the pair keeps its place.
  private func stepButton(_ step: Int, glyph: String) -> some View {
    let chapter = study.neighbor(step)
    return Button {
      if let chapter { self.step(to: chapter) }
    } label: {
      Image(systemName: glyph)
    }
    .glassAction(size: .regular)
    .buttonBorderShape(.circle)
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
        .glassAction(size: .regular)
      }
      Spacer(minLength: 0)
      if let after = study.neighbor(1) {
        Button {
          step(to: after)
        } label: {
          Label("Sura \(after.number)", systemImage: "chevron.right").labelStyle(TrailingGlyph())
        }
        .glassAction(size: .regular)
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

/// A verse on the page: its address with the mark that bookmarks it, then its words flowed as a
/// line, or as text: the Arabic first and large, as the thing studied, its English beneath in
/// the reading size, and its footnote folded until it is asked for. Each part stands apart from
/// the next by space.
private struct VerseBlock: View {
  let verse: StudyVerse
  let words: [StudyWord]
  let layout: TileLayout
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
        Text(verse.ref.description)
          .role(WSTokens.Role.labelSm)
          .foregroundStyle(WSTokens.Color.ink2)
          .monospacedDigit()
          .accessibilityLabel("Verse \(verse.ref.verse)")
        Spacer(minLength: 0)
        Button {
          study.toggleBookmark(verse.ref)
        } label: {
          Image(systemName: bookmarked ? "bookmark.fill" : "bookmark")
            .role(WSTokens.Role.subhead)
            .foregroundStyle(bookmarked ? WSTokens.Color.ink1 : WSTokens.Color.ink3)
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
    .contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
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
      .foregroundStyle(WSTokens.Color.ink1)
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      .environment(\.layoutDirection, .rightToLeft)
      .padding(.top, -arabicSize * WSTokens.quranUnusedAscent)
    Text(verse.plainEnglish)
      .role(WSTokens.Role.verse)
      .foregroundStyle(WSTokens.Color.ink1)
      .fixedSize(horizontal: false, vertical: true)
    if let note = verse.note {
      footnote(note)
    }
  }

  /// The footnote behind its own word: folded, the verse is its text alone; pressed, the note
  /// falls open beneath, and pressed again it folds. The chevron takes the accent, as a section
  /// that folds does (`docs/Rules/ios.md`).
  private func footnote(_ note: String) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      Button {
        withAnimation(reduceMotion ? nil : WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { noted.toggle() }
      } label: {
        HStack(spacing: WSTokens.Space.xs) {
          Text("Footnote")
            .role(WSTokens.Role.labelSm)
            .foregroundStyle(WSTokens.Color.ink2)
          Image(systemName: "chevron.down")
            .imageScale(.small)
            .fontWeight(.semibold)
            .foregroundStyle(WSTokens.Color.accent)
            .rotationEffect(.degrees(noted ? 180 : 0))
        }
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .accessibilityValue(noted ? Text("Shown") : Text("Folded"))
      if noted {
        Text(note)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink2)
          .fixedSize(horizontal: false, vertical: true)
          .transition(.opacity)
      }
    }
  }
}
