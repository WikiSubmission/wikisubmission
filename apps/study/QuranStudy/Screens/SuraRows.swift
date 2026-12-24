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

/// Every sura as rows of a ledger, wherever the suras are chosen from: its number in the rubric,
/// its name over the name as it is said with the count of verses, and its name in Arabic at the
/// trailing edge, a rule under each. The one studied stands on the rubric's wash. What is typed
/// finds a sura by its number or its name, and a verse by its address ("9:12"), which stands as
/// the one row.
struct SuraRows: View {
  @Environment(Study.self) private var study
  let search: String
  /// The sura marked as the one studied, where the list says so.
  var chosen: Int?
  let sura: (StudyChapter) -> Void
  let verse: (VerseRef) -> Void

  private var finding: SuraSearch { SuraSearch(search, in: study.chapters) }

  var body: some View {
    let finding = finding
    if let address = finding.address {
      Button {
        verse(address.ref)
      } label: {
        row(address.chapter, title: String(localized: "\(name(address.chapter)), verse \(address.ref.verse)"), detail: address.chapter.transliteration)
      }
      .buttonStyle(.plain)
      Rule()
    } else {
      ForEach(finding.suras) { chapter in
        Button {
          sura(chapter)
        } label: {
          row(chapter, title: name(chapter), detail: detail(chapter), chosen: chapter.number == chosen)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(chapter.number == chosen ? .isSelected : [])
        .id(chapter.number)
        Rule()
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

  private func row(_ chapter: StudyChapter, title: String, detail: String, chosen: Bool = false) -> some View {
    HStack(spacing: WSTokens.Space.sm) {
      Address("\(chapter.number)")
        .frame(minWidth: WSTokens.Space.lg, alignment: .leading)
      VStack(alignment: .leading, spacing: 2) {
        Text(title).role(Script.label).foregroundStyle(Tint.ink1).multilineTextAlignment(.leading)
        if !detail.isEmpty {
          Text(detail).role(Script.small).foregroundStyle(Tint.ink3).monospacedDigit()
        }
      }
      Spacer(minLength: WSTokens.Space.sm)
      if !chapter.arabic.isEmpty {
        SuraName(arabic: chapter.arabic, scale: 1)
      }
    }
    .padding(.vertical, WSTokens.Space.sm)
    .padding(.horizontal, WSTokens.Space.sm)
    .background(chosen ? Tint.rubricWash : .clear)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }
}
