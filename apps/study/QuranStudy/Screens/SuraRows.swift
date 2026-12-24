import StudyKit
import SwiftUI
import WSTokens

/// What a field over the suras finds: a sura by its number or its name, or a verse by its
/// address ("9:12", "9 12"), where the Quran has it.
struct SuraSearch {
  private let typed: String
  private let chapters: [StudyChapter]

  init(_ search: String, in chapters: [StudyChapter]) {
    typed = search.trimmingCharacters(in: .whitespaces)
    self.chapters = chapters
  }

  /// A number names a sura by its number alone ("2" is the second, never the twelfth); words
  /// find it in either of its names. Nothing typed finds all.
  var suras: [StudyChapter] {
    guard !typed.isEmpty else { return chapters }
    if let number = Int(typed) { return chapters.filter { $0.number == number } }
    return chapters.filter {
      $0.english.localizedStandardContains(typed) || $0.transliteration.localizedStandardContains(typed)
    }
  }

  var address: (chapter: StudyChapter, ref: VerseRef)? {
    let parts = typed.split(whereSeparator: { $0 == ":" || $0 == " " || $0 == "." })
    guard parts.count == 2, let number = Int(parts[0]), let verse = Int(parts[1]),
      let chapter = chapters.first(where: { $0.number == number }), (1...chapter.verses).contains(verse)
    else { return nil }
    return (chapter, VerseRef(chapter: number, verse: verse))
  }

  /// Whether what is typed finds nothing, for the list to say so.
  var isEmpty: Bool { address == nil && suras.isEmpty }
}

/// Every sura as rows for a list, wherever the suras are chosen from (the home and the suras'
/// sheet): each a row as the WikiSubmission app sets a sura (its `SuraRow`: the number, the name,
/// and beneath it the name as it is said with the count of verses). What is typed finds a sura
/// by its number or its name, and a verse by its address ("9:12"), which stands as the one row.
struct SuraRows: View {
  @Environment(Study.self) private var study
  let search: String
  /// The sura checked as the one studied, where the list says so.
  var chosen: Int?
  /// Whether each sura leads with its painting at a row's size, its number on it, as the
  /// WikiSubmission app's shelf of suras does; a bare number where the list is only chosen from.
  var pictured = false
  let sura: (StudyChapter) -> Void
  let verse: (VerseRef) -> Void

  private var finding: SuraSearch { SuraSearch(search, in: study.chapters) }

  var body: some View {
    let finding = finding
    if let address = finding.address {
      Button {
        verse(address.ref)
      } label: {
        row(number: address.chapter.number, title: String(localized: "\(name(address.chapter)), verse \(address.ref.verse)"), detail: address.chapter.transliteration)
      }
      .buttonStyle(.plain)
    } else {
      ForEach(finding.suras) { chapter in
        Button {
          sura(chapter)
        } label: {
          row(number: chapter.number, title: name(chapter), detail: detail(chapter), chosen: chapter.number == chosen)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(chapter.number == chosen ? .isSelected : [])
        .id(chapter.number)
      }
    }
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
      if pictured {
        CoverThumb(visual: "sura-\(number)", tone: ChapterTone.tone(number), number: number)
      } else {
        Text(number, format: .number)
          .role(WSTokens.Role.subhead)
          .monospacedDigit()
          .foregroundStyle(WSTokens.Color.ink3)
          .frame(minWidth: WSTokens.Space.lg, alignment: .leading)
      }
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
