import StudyKit
import SwiftUI
import WSTokens

/// Every sura as a list, and nothing else, opened from a screen's title: each a row as the
/// WikiSubmission app sets a sura (its `SuraRow`: the number, the name, and beneath it the name
/// as it is said with the count of verses), scrolled to the one studied, which is checked. A tap
/// takes a sura whole and closes the sheet. The field finds a sura by its number or its name,
/// and a verse by its address ("9:12"), which Read then opens on.
struct PassageSheet: View {
  @Environment(Study.self) private var study
  @Environment(\.dismiss) private var dismiss
  @State private var search = ""

  private var typed: String { search.trimmingCharacters(in: .whitespaces) }

  /// The suras the field finds. A number names a sura by its number alone ("2" is the second,
  /// never the twelfth); words find it in either of its names. Nothing typed finds all.
  private var found: [StudyChapter] {
    guard !typed.isEmpty else { return study.chapters }
    if let number = Int(typed) { return study.chapters.filter { $0.number == number } }
    return study.chapters.filter {
      $0.english.localizedStandardContains(typed) || $0.transliteration.localizedStandardContains(typed)
    }
  }

  /// The verse an address typed names ("9:12", "9 12"), where the Quran has it.
  private var verse: (chapter: StudyChapter, ref: VerseRef)? {
    let parts = typed.split(whereSeparator: { $0 == ":" || $0 == " " || $0 == "." })
    guard parts.count == 2, let number = Int(parts[0]), let verse = Int(parts[1]),
      let chapter = study.chapters.first(where: { $0.number == number }), (1...chapter.verses).contains(verse)
    else { return nil }
    return (chapter, VerseRef(chapter: number, verse: verse))
  }

  var body: some View {
    NavigationStack {
      ScrollViewReader { proxy in
        List {
          if let verse {
            Button {
              Task {
                await study.open(verse.ref)
                dismiss()
              }
            } label: {
              row(number: verse.chapter.number, title: String(localized: "\(name(verse.chapter)), verse \(verse.ref.verse)"), detail: verse.chapter.transliteration)
            }
            .buttonStyle(.plain)
            .panelRows()
          } else {
            ForEach(found) { chapter in
              Button {
                Task {
                  if let whole = chapter.passage { await study.choose(whole) }
                  dismiss()
                }
              } label: {
                row(number: chapter.number, title: name(chapter), detail: detail(chapter), chosen: chapter.number == study.passage.chapter)
              }
              .buttonStyle(.plain)
              .accessibilityAddTraits(chapter.number == study.passage.chapter ? .isSelected : [])
              .id(chapter.number)
            }
            .panelRows()
          }
        }
        .listStyle(.insetGrouped)
        .groupedBackground()
        .overlay {
          if verse == nil, found.isEmpty { ContentUnavailableView.search(text: search) }
        }
        .onAppear { proxy.scrollTo(study.passage.chapter, anchor: .center) }
      }
      .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Number or name")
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

  private func name(_ chapter: StudyChapter) -> String {
    chapter.english.isEmpty ? String(localized: "Sura \(chapter.number)") : chapter.english
  }

  /// The name as it is said, then the count of verses.
  private func detail(_ chapter: StudyChapter) -> String {
    let verses = chapter.verses == 1 ? String(localized: "1 verse") : String(localized: "\(chapter.verses) verses")
    return chapter.transliteration.isEmpty ? verses : String(localized: "\(chapter.transliteration), \(verses)")
  }

  /// A row to the measures of the WikiSubmission app's `SuraRow`, with the check of the one
  /// studied at its end.
  private func row(number: Int, title: String, detail: String, chosen: Bool = false) -> some View {
    HStack(spacing: WSTokens.Space.md) {
      Text(number, format: .number)
        .role(WSTokens.Role.subhead)
        .monospacedDigit()
        .foregroundStyle(WSTokens.Color.ink3)
        .frame(minWidth: WSTokens.Space.lg, alignment: .leading)
      VStack(alignment: .leading, spacing: 2) {
        Text(title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        if !detail.isEmpty {
          Text(detail).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3).monospacedDigit()
        }
      }
      Spacer(minLength: 0)
      if chosen {
        Image(systemName: "checkmark")
          .font(.body.weight(.semibold))
          .foregroundStyle(WSTokens.Color.accent)
          .accessibilityHidden(true)
      }
    }
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }
}

/// The verses of the sura that are studied, from a drill's menu: the first and the last on two
/// wheels, and the way back to the sura whole in the bar. Each turn of a wheel is taken as it
/// settles.
struct VersesSheet: View {
  @Environment(Study.self) private var study
  @Environment(\.dismiss) private var dismiss

  private var count: Int { study.chapter?.verses ?? study.passage.verses.upperBound }

  var body: some View {
    NavigationStack {
      HStack(spacing: WSTokens.Space.sm) {
        wheel("From", selection: start)
        wheel("To", selection: end)
      }
      .pageGutter()
      .padding(.top, WSTokens.Space.sm)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .navigationTitle("Verses")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) {
          Button("Close", systemImage: "xmark") { dismiss() }
        }
        // In the bar, where a sheet's steps stand: under the wheels it sat on the glass over
        // whatever the screen behind had there.
        ToolbarItem(placement: .topBarTrailing) {
          Button("Whole sura") { set(study.chapter?.passage) }
            .disabled(study.isWholeSura)
        }
      }
    }
    .presentationDetents([.medium])
  }

  private func wheel(_ name: LocalizedStringKey, selection: Binding<Int>) -> some View {
    VStack(spacing: 0) {
      Text(name).role(WSTokens.Role.labelSm).foregroundStyle(WSTokens.Color.ink2)
      Picker(name, selection: selection) {
        ForEach(1...max(count, 1), id: \.self) { verse in
          Text(verse, format: .number).monospacedDigit().tag(verse)
        }
      }
      .pickerStyle(.wheel)
      .labelsHidden()
    }
    .frame(maxWidth: .infinity)
  }

  /// The first verse studied. Set past the last, it takes the last with it.
  private var start: Binding<Int> {
    Binding {
      study.passage.verses.lowerBound
    } set: { start in
      set(study.chapter?.passage(from: start, to: max(start, study.passage.verses.upperBound)))
    }
  }

  /// The last verse studied. Set before the first, it takes the first with it.
  private var end: Binding<Int> {
    Binding {
      study.passage.verses.upperBound
    } set: { end in
      set(study.chapter?.passage(from: min(end, study.passage.verses.lowerBound), to: end))
    }
  }

  private func set(_ passage: Passage?) {
    guard let passage else { return }
    Task { await study.choose(passage) }
  }
}
