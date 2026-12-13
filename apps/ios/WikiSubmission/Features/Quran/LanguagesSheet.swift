import SwiftUI
import WSTokens

/// The reader's languages in a sheet, raised from the button on the Quran's front, as the site's
/// Languages sheet (`SettingsSheet` in `apps/web/components/reader/settings-sheet.tsx`) sets them:
/// Translations, the one read (a list of the twelve with their own names, in Reading the original
/// Arabic first) and More translations, a list to add and remove; then With each verse, the
/// Arabic (with Word by word beneath it while it is on), the transliteration, the subtitles and
/// the footnotes as switches, and in Verses a Preview, one verse as the reader draws it in these
/// settings (`LanguagesPreview`). Reading has the same switches as With each paragraph, over
/// its own set and without the word by word; read in the original it has the translation alone. The same settings as the reader's menu (`ReaderMenu`), so
/// a choice here is the reader's too.
struct LanguagesSheet: View {
  @Environment(\.dismiss) private var dismiss
  private let settings = ReaderSettings.shared

  var body: some View {
    @Bindable var settings = settings
    NavigationStack {
      List {
        Group {
          Section("Translations") {
            NavigationLink {
              TranslationList()
            } label: {
              LabeledContent("Translation", value: settings.readsOriginal ? String(localized: "Arabic") : settings.primary.label)
            }
            if !settings.readsOriginal {
              NavigationLink {
                MoreTranslationsList()
              } label: {
                let more = (settings.mode == .reading ? settings.beside : settings.additional)
                  .compactMap { if case .translation(let t) = $0 { t.label } else { nil } }
                LabeledContent("More translations", value: more.isEmpty ? String(localized: "None") : more.formatted(.list(type: .and)))
              }
            }
          }
          if !settings.readsOriginal {
            Section(settings.mode == .reading ? LocalizedStringKey("With each paragraph") : LocalizedStringKey("With each verse")) {
              Toggle("Arabic", isOn: shown(.arabic))
              if settings.mode == .verses, settings.additional.contains(.arabic) {
                Toggle(isOn: shown(.words)) {
                  Text("Word by word")
                  Text("Each Arabic word over its meaning")
                }
              }
              Toggle("Transliteration", isOn: shown(.transliteration))
              Toggle("Subtitles", isOn: $settings.subtitles)
              Toggle("Footnotes", isOn: $settings.footnotes)
            }
          }
        }
        .panelRows()
        // The verse stands on its own card, as in the reader, rather than on a row.
        if settings.mode == .verses {
          // A heading of its own, stronger than the groups' captions: the verse is the sheet's
          // second part, not one more group of switches.
          Section {
            LanguagesPreview()
              .listRowBackground(Color.clear)
              .listRowInsets(EdgeInsets())
              .listRowSeparator(.hidden)
          } header: {
            Text("Preview").role(WSTokens.Role.heading).foregroundStyle(WSTokens.Color.ink1).textCase(nil)
          }
        }
      }
      .listStyle(.insetGrouped)
      .groupedBackground()
      .navigationTitle("Languages")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
      }
    }
  }

  /// A switch for one thing each verse carries, or each paragraph has beside it, on while it is
  /// shown in the mode read.
  private func shown(_ language: Additional) -> Binding<Bool> {
    Binding(get: { settings.shows(language) }, set: { _ in settings.toggleShown(language) })
  }
}

/// One verse as the reader draws it in the settings chosen, beneath them, so a switch shows what it
/// does before the sura is opened: 2:20, which carries a subtitle and a footnote, so every switch
/// changes something. Read again whenever the languages or the words change; the other switches
/// only show or hide what is already read. The reader's own card (`VerseRow`), held still: a
/// preview, not a verse to act on.
private struct LanguagesPreview: View {
  static let key = VerseKey(chapter: 2, verse: 20)
  private let settings = ReaderSettings.shared
  @State private var verse: Verse?
  @State private var words: [WordRow.Word] = []
  @State private var footnotes: [String] = []
  @State private var subtitle: String?
  @State private var failed = false

  /// What the read depends on: the languages, in order, and whether the words are shown.
  private var reading: String {
    settings.translations.map(\.rawValue).joined(separator: ",") + (settings.showsWords ? "+words" : "")
  }

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      if let verse {
        if settings.subtitles, let subtitle { SubtitleLine(text: subtitle) }
        VerseRow(
          verse: verse, words: settings.showsWords ? words : [],
          footnotes: settings.footnotes ? footnotes : [],
          live: false, picked: false, about: {}
        )
        .allowsHitTesting(false)
      } else if failed {
        Text("The verse could not be read.")
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
          .frame(maxWidth: .infinity)
      } else {
        ProgressView().frame(maxWidth: .infinity)
      }
    }
    .task(id: reading) { await load() }
  }

  private func load() async {
    let translations = settings.translations
    let primary = settings.primary
    do {
      async let row = QuranAPI.verse(Self.key, in: translations)
      async let notes = QuranAPI.footnotes(Self.key, in: primary)
      async let heading = QuranAPI.subtitle(Self.key, in: primary)
      async let rows = wordsRead(settings.showsWords)
      guard let row = try await row else { failed = true; return }
      var texts: [Translation: String] = [:]
      for t in translations { texts[t] = row[t.rawValue]?.stringValue ?? "" }
      let read = Verse(
        chapterNumber: Self.key.chapter, verseNumber: Self.key.verse,
        arabic: row["arabic"]?.stringValue ?? "", transliterated: row["transliterated"]?.stringValue ?? "",
        texts: texts
      )
      footnotes = (try? await notes) ?? []
      subtitle = try? await heading
      words = (try? await rows)?.first(where: { $0.verseNumber == Self.key.verse })?.words ?? []
      verse = read
      failed = false
    } catch {
      if verse == nil { failed = true }
    }
  }

  /// The verse's words where word by word is on; none otherwise.
  private func wordsRead(_ shown: Bool) async throws -> [WordRow] {
    shown ? try await QuranAPI.words(Self.key.chapter, verse: Self.key.verse) : []
  }
}

/// The translation read: one of the twelve, or in Reading the original Arabic, first. Choosing
/// one goes back to the languages, as the site's list closes once chosen from.
private struct TranslationList: View {
  @Environment(\.dismiss) private var dismiss
  private let settings = ReaderSettings.shared

  var body: some View {
    List {
      Group {
        if settings.mode == .reading {
          LanguageRow(title: String(localized: "Arabic"), detail: String(localized: "The original"), chosen: settings.readsOriginal) {
            settings.original = true
            dismiss()
          }
        }
        ForEach(Translation.allCases) { t in
          LanguageRow(title: t.label, detail: t.native, chosen: !settings.readsOriginal && settings.primary == t) {
            settings.primary = t
            settings.original = false
            dismiss()
          }
        }
      }
      .panelRows()
    }
    .listStyle(.insetGrouped)
    .groupedBackground()
    .navigationTitle("Translation")
    .navigationBarTitleDisplayMode(.inline)
  }
}

/// The other translations each verse carries beneath the one read, in the order chosen, or in
/// Reading each paragraph has beside it: a list to add to and take from, which stays open for
/// several at once.
private struct MoreTranslationsList: View {
  private let settings = ReaderSettings.shared

  var body: some View {
    List {
      Group {
        ForEach(Translation.allCases.filter { $0 != settings.primary }) { t in
          LanguageRow(title: t.label, detail: t.native, chosen: settings.shows(.translation(t)), several: true) {
            settings.toggleShown(.translation(t))
          }
        }
      }
      .panelRows()
    }
    .listStyle(.insetGrouped)
    .groupedBackground()
    .navigationTitle("More translations")
    .navigationBarTitleDisplayMode(.inline)
  }
}

/// A language's row: its name, its own name beneath where that is another word, and the
/// checkmark while it is chosen; in a list where several are chosen together, the selection mark
/// (`SelectionMark`), a ring that fills once chosen, so the list reads as more than one choice.
private struct LanguageRow: View {
  let title: String
  let detail: String
  let chosen: Bool
  var several = false
  let choose: () -> Void

  var body: some View {
    Button(action: choose) {
      HStack(spacing: WSTokens.Space.sm) {
        VStack(alignment: .leading, spacing: 0) {
          Text(verbatim: title).foregroundStyle(WSTokens.Color.ink1)
          if detail != title {
            Text(verbatim: detail).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
          }
        }
        Spacer(minLength: 0)
        if several {
          SelectionMark(chosen: chosen)
        } else if chosen {
          Image(systemName: "checkmark").foregroundStyle(WSTokens.Color.accent)
        }
      }
      .contentShape(Rectangle())
    }
    .accessibilityAddTraits(chosen ? .isSelected : [])
  }
}

#Preview { LanguagesSheet().previewEnvironment() }
