import StudyKit
import SwiftUI
import WSTokens

/// Every sura as a list with its count of verses, opened from a screen's title, scrolled to the
/// one studied and checked. A tap takes a sura whole; under the one chosen stand the verse Read
/// goes to and the verses the sura is studied from and to.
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
              if study.passage.verses.count > 1 {
                Picker("Go to verse", selection: place) {
                  ForEach(Array(study.passage.verses), id: \.self) { verse in
                    Text(verse, format: .number).tag(verse)
                  }
                }
              }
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
        Text(chapter.verses == 1 ? String(localized: "1 verse") : String(localized: "\(chapter.verses) verses"))
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
          .monospacedDigit()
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

  /// The verse Read stands on. Set, Read goes to that verse and the sheet closes.
  private var place: Binding<Int> {
    Binding {
      study.place?.verse ?? study.passage.verses.lowerBound
    } set: { verse in
      study.landing = VerseRef(chapter: study.passage.chapter, verse: verse)
      study.tab = .read
      dismiss()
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
