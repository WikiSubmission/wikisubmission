import StudyKit
import SwiftUI
import WSTokens

/// What a person saved, anywhere in the Quran, under the page's head and two headings side by
/// side, which stay while the lists pass beneath: the verses they bookmarked, the latest first, each on a leaf (where it stands in the
/// rubric, its words, its Arabic), opening in the reader, with its mark at the leaf's corner to
/// take it off; and the words they starred, in the Quran's order, as a grid of leaves
/// (`WordTile`), each raising its sheet, where its star is.
struct SavedScreen: View {
  @Environment(Study.self) private var study
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var kind = Kind.bookmarks
  /// What was last read, nil until the first read comes back.
  @State private var bookmarks: [StudyVerse]?
  @State private var starred: [StudyWord]?

  private enum Kind: Hashable {
    case bookmarks, starred
  }

  /// As many columns as fit at a leaf's least width: two to a phone, more to an iPad.
  private static let columns = [GridItem(.adaptive(minimum: WSTokens.Space.hit * 3.25), spacing: WSTokens.Space.sm)]

  var body: some View {
    ScrollView {
      Group {
        switch kind {
        case .bookmarks: bookmarkCards
        case .starred: starredWords
        }
      }
      .frame(maxWidth: WSTokens.Screen.reading, alignment: .leading)
      .frame(maxWidth: .infinity)
      .pageMargins()
      .padding(.top, WSTokens.Space.xs)
      .padding(.bottom, WSTokens.Space.lg)
    }
    .paperGround()
    // Held at the head while the lists pass beneath, on the paper so nothing shows through.
    .safeAreaInset(edge: .top, spacing: 0) {
      VStack(alignment: .leading, spacing: WSTokens.Space.md) {
        PageHead("Saved")
        Switcher(
          choices: [
            .init(id: Kind.bookmarks, title: String(localized: "Bookmarks"), count: count(study.progress.bookmarks.count)),
            .init(id: Kind.starred, title: String(localized: "Starred"), count: count(study.progress.starred.count)),
          ],
          chosen: kind
        ) { kind = $0 }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("What is listed")
      }
      .frame(maxWidth: WSTokens.Screen.reading, alignment: .leading)
      .frame(maxWidth: .infinity)
      .pageMargins()
      .padding(.bottom, WSTokens.Space.xs)
      .background(Tint.paper)
    }
    .toolbar(.hidden, for: .navigationBar)
    .navigationTitle("Saved")
    .navigationBarTitleDisplayMode(.inline)
    // Read as the screen comes into view and again whenever a mark is set or removed.
    .task(id: study.progress.bookmarks) {
      let read = await study.bookmarkedVerses()
      withAnimation(reduceMotion ? nil : WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { bookmarks = read }
    }
    .task(id: study.progress.starred) {
      let read = await study.starredWords()
      withAnimation(reduceMotion ? nil : WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { starred = read }
    }
  }

  /// A count beside a name where there is something to count; none says nothing.
  private func count(_ count: Int) -> Int? { count > 0 ? count : nil }

  @ViewBuilder private var bookmarkCards: some View {
    if let bookmarks, bookmarks.isEmpty {
      Note("No bookmarks.")
    }
    LazyVStack(spacing: WSTokens.Space.sm) {
      ForEach(bookmarks ?? []) { verse in
        BookmarkCard(verse: verse, name: name(verse.ref.chapter))
          .transition(.opacity)
      }
    }
  }

  @ViewBuilder private var starredWords: some View {
    if let starred, starred.isEmpty {
      Note("No starred words.")
    }
    LazyVGrid(columns: Self.columns, spacing: WSTokens.Space.sm) {
      ForEach(starred ?? []) { word in
        Button {
          study.word = word
        } label: {
          WordTile(word: word)
        }
        .buttonStyle(.plain)
        .transition(.opacity)
      }
    }
  }

  private func name(_ number: Int) -> String {
    let name = study.chapters.first { $0.number == number }?.english ?? ""
    return name.isEmpty ? String(localized: "Sura \(number)") : name
  }
}

/// A bookmarked verse on a leaf: where it stands in the rubric, with its mark at the trailing
/// corner, which takes it off; its words in the verse's hand; its Arabic beneath, from the
/// right. The leaf opens the verse in the reader.
private struct BookmarkCard: View {
  let verse: StudyVerse
  /// The verse's sura by name.
  let name: String
  @Environment(Study.self) private var study

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      HStack(alignment: .center, spacing: WSTokens.Space.sm) {
        Address("\(name), \(verse.ref)").lineLimit(1)
        Spacer(minLength: WSTokens.Space.sm)
        Button("Remove bookmark", systemImage: "bookmark.fill") {
          study.toggleBookmark(verse.ref)
        }
        .labelStyle(.iconOnly)
        .buttonStyle(.plain)
        .foregroundStyle(Tint.rubric)
        .frame(minWidth: WSTokens.Space.hitSm, minHeight: WSTokens.Space.hitSm, alignment: .trailing)
        .contentShape(Rectangle())
      }
      Text(verse.plainEnglish)
        .role(Script.verse)
        .foregroundStyle(Tint.ink1)
        .multilineTextAlignment(.leading)
        .lineLimit(6)
        .frame(maxWidth: .infinity, alignment: .leading)
      if !verse.arabic.isEmpty {
        Text(verse.arabic)
          .role(WSTokens.Role.arabic)
          .foregroundStyle(Tint.ink2)
          .multilineTextAlignment(.trailing)
          .lineLimit(3)
          .frame(maxWidth: .infinity, alignment: .trailing)
          .environment(\.layoutDirection, .rightToLeft)
      }
    }
    .padding(.horizontal, WSTokens.Space.md)
    .padding(.top, WSTokens.Space.xs)
    .padding(.bottom, WSTokens.Space.md)
    .leaf()
    .contentShape(leafShape)
    .onTapGesture { Task { await study.open(verse.ref) } }
    .accessibilityElement(children: .contain)
    .accessibilityAction(named: "Open in the reader") { Task { await study.open(verse.ref) } }
  }
}
