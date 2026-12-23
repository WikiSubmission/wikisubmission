import StudyKit
import SwiftUI
import UIKit
import WSTokens

/// The passage read: each verse a card of glass, as the WikiSubmission app's Verses sets one
/// (`docs/Rules/ios.md`, Text is the object), or its words in a grid, the two chosen in the bar.
/// A long press bookmarks or copies a verse; the suras before and after stand at the foot.
struct ReadScreen: View {
  @Environment(Study.self) private var study
  /// The passage's words by verse, grouped once for each read.
  @State private var words: [Int: [StudyWord]] = [:]

  var body: some View {
    @Bindable var study = study
    ScrollViewReader { proxy in
      ScrollView {
        LazyVStack(alignment: .leading, spacing: WSTokens.Space.sm) {
          ForEach(study.verses) { verse in
            if study.layout == .list, let subtitle = verse.subtitle {
              Text(subtitle)
                .role(WSTokens.Role.label, weight: .semibold)
                .foregroundStyle(WSTokens.Color.ink1)
                .padding(.top, WSTokens.Space.md)
                .padding(.horizontal, WSTokens.Space.md)
                .accessibilityAddTraits(.isHeader)
            }
            VerseCard(verse: verse, words: words[verse.ref.verse] ?? [], layout: study.layout)
              .id(verse.ref)
          }
          foot.padding(.top, WSTokens.Space.md)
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
    .toolbar { TileLayoutItem(layout: $study.layout, label: "How the passage is set") }
    .onChange(of: study.reading, initial: true) { group() }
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

  private func group() {
    words = Dictionary(grouping: study.words, by: \.key.verse).mapValues { $0.sorted { $0.key < $1.key } }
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

/// A verse on its card: its number small at the leading edge, then its English, its Arabic and
/// its footnote, or its words in a grid.
private struct VerseCard: View {
  let verse: StudyVerse
  let words: [StudyWord]
  let layout: TileLayout
  @Environment(Study.self) private var study
  @ScaledMetric(relativeTo: .title2) private var arabicSize = WSTokens.Role.arabic.size

  var body: some View {
    let bookmarked = study.isBookmarked(verse.ref)
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      HStack(spacing: WSTokens.Space.xs) {
        Text(verse.ref.verse, format: .number)
          .monospacedDigit()
          .accessibilityLabel("Verse \(verse.ref.verse)")
        if bookmarked {
          Image(systemName: "bookmark.fill").imageScale(.small).accessibilityLabel("Bookmarked")
        }
      }
      .role(WSTokens.Role.caption)
      .foregroundStyle(WSTokens.Color.ink3)
      switch layout {
      case .list: text
      case .grid: WordGrid(words: words)
      }
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .glassSurface()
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
      Text(note)
        .role(WSTokens.Role.subhead)
        .foregroundStyle(WSTokens.Color.ink2)
        .fixedSize(horizontal: false, vertical: true)
    }
  }
}
