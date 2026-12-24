import StudyKit
import SwiftUI
import WSTokens

/// What a person saved, anywhere in the Quran: the verses they bookmarked, the latest first, each
/// opening in Read, and the words they starred, by sura. A swipe removes either.
struct SavedScreen: View {
  @Environment(Study.self) private var study
  @State private var kind = Kind.bookmarks
  /// What was last read, nil until the first read comes back.
  @State private var bookmarks: [StudyVerse]?
  @State private var starred: [StudyWord]?

  private enum Kind: Hashable {
    case bookmarks, starred
  }

  private struct Sura: Identifiable {
    let number: Int
    let words: [StudyWord]
    var id: Int { number }
  }

  private var suras: [Sura] {
    Dictionary(grouping: starred ?? [], by: \.key.chapter)
      .map { Sura(number: $0.key, words: $0.value) }
      .sorted { $0.number < $1.number }
  }

  var body: some View {
    List {
      switch kind {
      case .bookmarks: bookmarkRows
      case .starred: starredRows
      }
    }
    .groupedBackground()
    .pinnedBar {
      Segmented(
        choices: [
          RowChoice(id: Kind.bookmarks, title: String(localized: "Bookmarks"), count: count(study.progress.bookmarks.count)),
          RowChoice(id: Kind.starred, title: String(localized: "Starred"), count: count(study.progress.starred.count)),
        ],
        chosen: kind, large: true
      ) { kind = $0 }
      .accessibilityElement(children: .contain)
      .accessibilityLabel("What is listed")
      .pageGutter()
      .padding(.vertical, WSTokens.Space.xs)
    }
    .navigationTitle("Saved")
    .navigationBarTitleDisplayMode(.inline)
    // Read as the screen comes into view and again whenever a mark is set or removed.
    .task(id: study.progress.bookmarks) { bookmarks = await study.bookmarkedVerses() }
    .task(id: study.progress.starred) { starred = await study.starredWords() }
  }

  /// A count beside a name where there is something to count; none says nothing.
  private func count(_ count: Int) -> Int? { count > 0 ? count : nil }

  @ViewBuilder private var bookmarkRows: some View {
    if let bookmarks, bookmarks.isEmpty {
      EmptyState("No bookmarks.").emptyRow()
    }
    Section {
      ForEach(bookmarks ?? []) { verse in
        Button {
          Task { await study.open(verse.ref) }
        } label: {
          HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
            Text(verbatim: "\(verse.ref)")
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink3)
              .monospacedDigit()
              .frame(minWidth: WSTokens.Space.xl, alignment: .leading)
            Text(verse.plainEnglish)
              .foregroundStyle(WSTokens.Color.ink1)
              .lineLimit(2)
              .multilineTextAlignment(.leading)
            Spacer(minLength: WSTokens.Space.sm)
            Image(systemName: "chevron.right")
              .font(.footnote.weight(.semibold))
              .foregroundStyle(WSTokens.Color.ink3)
              .accessibilityHidden(true)
          }
          .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .swipeActions {
          Button("Remove", systemImage: "bookmark.slash", role: .destructive) {
            study.toggleBookmark(verse.ref)
          }
        }
      }
    }
    .panelRows()
  }

  @ViewBuilder private var starredRows: some View {
    if let starred, starred.isEmpty {
      EmptyState("No starred words.").emptyRow()
    }
    ForEach(suras) { sura in
      Section {
        ForEach(sura.words) { word in
          HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
            Text(word.key.verse, format: .number)
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink3)
              .monospacedDigit()
              .frame(minWidth: WSTokens.Space.lg, alignment: .leading)
              .accessibilityLabel("Verse \(word.key.verse)")
            VStack(alignment: .leading, spacing: 0) {
              Text(word.gloss).foregroundStyle(WSTokens.Color.ink1)
              if !word.transliteration.isEmpty {
                Text(word.transliteration).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
              }
            }
            Spacer(minLength: WSTokens.Space.sm)
            Text(word.arabic)
              .role(WSTokens.Role.arabic)
              .foregroundStyle(WSTokens.Color.ink1)
              .lineLimit(1)
          }
          .accessibilityElement(children: .combine)
          .swipeActions {
            Button("Remove", systemImage: "star.slash", role: .destructive) {
              study.toggleStar(word.key)
            }
          }
        }
      } header: {
        Text("Sura \(sura.number)")
      }
      .panelRows()
    }
  }
}
