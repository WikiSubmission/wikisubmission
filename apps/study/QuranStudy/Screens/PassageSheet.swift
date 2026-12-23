import StudyKit
import SwiftUI
import WSTokens

/// Every sura as a list, opened from the bar's title, scrolled to the one studied and checked.
/// A tap takes a sura whole; the verses it is studied from and to stand under the one chosen.
struct PassageSheet: View {
  @Environment(Study.self) private var study
  @Environment(\.dismiss) private var dismiss
  @State private var search = ""

  private var found: [StudyChapter] {
    let query = search.trimmingCharacters(in: .whitespaces)
    guard !query.isEmpty else { return study.chapters }
    return study.chapters.filter { chapter in
      String(chapter.number).hasPrefix(query)
        || chapter.english.localizedStandardContains(query)
        || chapter.transliteration.localizedStandardContains(query)
    }
  }

  var body: some View {
    NavigationStack {
      ScrollViewReader { proxy in
        List {
          ForEach(found) { chapter in
            row(chapter).id(chapter.number)
            if chapter.number == study.passage.chapter, chapter.verses > 1 {
              Picker("From verse", selection: start(in: chapter)) { verses(of: chapter) }
              Picker("To verse", selection: end(in: chapter)) { verses(of: chapter) }
            }
          }
          .panelRows()
        }
        .groupedBackground()
        .onAppear { proxy.scrollTo(study.passage.chapter, anchor: .top) }
      }
      .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always))
      .navigationTitle("Suras")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) {
          Button("Close", systemImage: "xmark") { dismiss() }
        }
      }
    }
    .presentationDetents([.large])
  }

  private func row(_ chapter: StudyChapter) -> some View {
    Button {
      Task {
        if let whole = chapter.passage { await study.choose(whole) }
        dismiss()
      }
    } label: {
      HStack(spacing: WSTokens.Space.sm) {
        Text(chapter.number, format: .number)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
          .monospacedDigit()
          .frame(minWidth: WSTokens.Space.lg, alignment: .leading)
        VStack(alignment: .leading, spacing: 0) {
          Text(chapter.english.isEmpty ? String(localized: "Sura \(chapter.number)") : chapter.english)
            .foregroundStyle(WSTokens.Color.ink1)
          if !chapter.transliteration.isEmpty {
            Text(chapter.transliteration).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
          }
        }
        Spacer(minLength: WSTokens.Space.sm)
        if chapter.number == study.passage.chapter {
          Image(systemName: "checkmark")
            .font(.body.weight(.semibold))
            .foregroundStyle(WSTokens.Color.accent)
            .accessibilityHidden(true)
        }
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(chapter.number == study.passage.chapter ? .isSelected : [])
  }

  private func verses(of chapter: StudyChapter) -> some View {
    ForEach(1...chapter.verses, id: \.self) { verse in
      Text(verse, format: .number).tag(verse)
    }
  }

  /// The first verse studied. Set past the last, it takes the last with it.
  private func start(in chapter: StudyChapter) -> Binding<Int> {
    Binding {
      study.passage.verses.lowerBound
    } set: { start in
      set(chapter.passage(from: start, to: max(start, study.passage.verses.upperBound)))
    }
  }

  /// The last verse studied. Set before the first, it takes the first with it.
  private func end(in chapter: StudyChapter) -> Binding<Int> {
    Binding {
      study.passage.verses.upperBound
    } set: { end in
      set(chapter.passage(from: min(end, study.passage.verses.lowerBound), to: end))
    }
  }

  private func set(_ passage: Passage?) {
    guard let passage else { return }
    Task { await study.choose(passage) }
  }
}
