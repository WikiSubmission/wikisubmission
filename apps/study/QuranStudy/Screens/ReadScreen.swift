import StudyKit
import SwiftUI
import UIKit
import WSTokens

/// The passage read, as a book sets it: each verse on the page itself, its number in the margin,
/// with room between its parts and between it and the next, or its words in a grid, the two
/// chosen in the bar. A long press bookmarks or copies a verse; the suras before and after stand
/// at the foot.
struct ReadScreen: View {
  @Environment(Study.self) private var study

  var body: some View {
    @Bindable var study = study
    ScrollViewReader { proxy in
      ScrollView {
        LazyVStack(alignment: .leading, spacing: 0) {
          ForEach(study.verses) { verse in
            if study.layout == .list, let subtitle = verse.heading {
              // A section's subtitle, set off from the verse before it and standing with the
              // verse it opens, in the text's own column.
              Text(subtitle)
                .role(WSTokens.Role.heading)
                .foregroundStyle(WSTokens.Color.ink1)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, WSTokens.Space.lg)
                .padding(.leading, VerseBlock.margin + WSTokens.Space.md)
                .accessibilityAddTraits(.isHeader)
            }
            VerseBlock(verse: verse, words: study.wordsByVerse[verse.ref.verse] ?? [], layout: study.layout)
              .id(verse.ref)
          }
          foot.padding(.top, WSTokens.Space.lg)
        }
        .frame(maxWidth: WSTokens.Screen.reading)
        .frame(maxWidth: .infinity)
        .pageGutter()
        .padding(.vertical, WSTokens.Space.md)
      }
      .onAppear { land(proxy) }
      .onChange(of: study.landing) { land(proxy) }
      // A verse opened from another tab is landed on once this one is the tab shown.
      .onChange(of: study.tab) { land(proxy) }
    }
    // A new passage is read from its first verse.
    .id(study.passage)
    .pageBackground()
    .studyBar()
    .toolbar { TileLayoutItem(layout: $study.layout, label: "How the passage is set", large: true) }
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
    // After this pass, so the rows are laid out before they are scrolled.
    Task {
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

/// A verse on the page: its number small in the margin, with a bookmark under it where the
/// verse is bookmarked, and beside it the verse's English, then its Arabic, then its footnote
/// folded until it is asked for; or its words in a grid. Each part stands apart from the next,
/// and the verse from its neighbors, by space alone.
private struct VerseBlock: View {
  let verse: StudyVerse
  let words: [StudyWord]
  let layout: TileLayout
  @Environment(Study.self) private var study
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @ScaledMetric(relativeTo: .title2) private var arabicSize = WSTokens.Role.arabic.size
  /// Whether the footnote is open.
  @State private var noted = false

  /// The margin the number stands in.
  static let margin = WSTokens.Space.lg

  var body: some View {
    let bookmarked = study.isBookmarked(verse.ref)
    HStack(alignment: .top, spacing: WSTokens.Space.md) {
      VStack(spacing: WSTokens.Space.xs) {
        Text(verse.ref.verse, format: .number)
          .monospacedDigit()
          .accessibilityLabel("Verse \(verse.ref.verse)")
        if bookmarked {
          Image(systemName: "bookmark.fill").imageScale(.small).accessibilityLabel("Bookmarked")
        }
      }
      .role(WSTokens.Role.subhead)
      .foregroundStyle(WSTokens.Color.ink3)
      .frame(width: Self.margin, alignment: .leading)
      // The number on the line the text starts on, whose line is taller than its own.
      .padding(.top, layout == .list ? WSTokens.Space.xs : 0)
      VStack(alignment: .leading, spacing: WSTokens.Space.md) {
        switch layout {
        case .list: text
        case .grid: WordGrid(words: words)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.vertical, layout == .list ? WSTokens.Space.md : WSTokens.Space.lg)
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
    Text(verse.plainEnglish)
      .role(WSTokens.Role.verse)
      .foregroundStyle(WSTokens.Color.ink1)
      .fixedSize(horizontal: false, vertical: true)
    Text(verse.arabic)
      .role(WSTokens.Role.arabic)
      .foregroundStyle(WSTokens.Color.ink1)
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      .environment(\.layoutDirection, .rightToLeft)
      .padding(.top, -arabicSize * WSTokens.quranUnusedAscent)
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
