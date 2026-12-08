import SwiftUI
import WSTokens

/// The reader's languages in a sheet, raised from the chip on the Quran's front, as the site's
/// Languages sheet (`SettingsSheet` in `apps/web/components/reader/settings-sheet.tsx`) sets them:
/// Translation, a list of the twelve with their own names (in Reading the original Arabic first);
/// then in Verses, With each verse, the Arabic (with Word by word beneath it while it is on), the
/// transliteration, the subtitles and the footnotes as switches, and More translations, a list to
/// add and remove. The same settings as the reader's menu (`ReaderMenu`), so a choice here is the
/// reader's too.
struct LanguagesSheet: View {
  @Environment(\.dismiss) private var dismiss
  private let settings = ReaderSettings.shared

  var body: some View {
    @Bindable var settings = settings
    NavigationStack {
      List {
        Group {
          Section {
            NavigationLink {
              TranslationList()
            } label: {
              LabeledContent("Translation", value: settings.readsOriginal ? String(localized: "Arabic") : settings.primary.label)
            }
          }
          if settings.mode == .verses {
            Section("With each verse") {
              Toggle("Arabic", isOn: shown(.arabic))
              if settings.additional.contains(.arabic) {
                Toggle(isOn: shown(.words)) {
                  Text("Word by word")
                  Text("Each Arabic word over its meaning")
                }
              }
              Toggle("Transliteration", isOn: shown(.transliteration))
              Toggle("Subtitles", isOn: $settings.subtitles)
              Toggle("Footnotes", isOn: $settings.footnotes)
              NavigationLink {
                MoreTranslationsList()
              } label: {
                let more = settings.additional.compactMap { if case .translation(let t) = $0 { t.label } else { nil } }
                LabeledContent("More translations", value: more.isEmpty ? String(localized: "None") : more.formatted(.list(type: .and)))
              }
            }
          }
        }
        .panelRows()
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

  /// A switch for one thing each verse carries, on while it is shown.
  private func shown(_ language: Additional) -> Binding<Bool> {
    Binding(get: { settings.additional.contains(language) }, set: { _ in settings.toggle(language) })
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

/// The other translations each verse carries beneath the one read, in the order chosen: a list
/// to add to and take from, which stays open for several at once.
private struct MoreTranslationsList: View {
  private let settings = ReaderSettings.shared

  var body: some View {
    List {
      Group {
        ForEach(Translation.allCases.filter { $0 != settings.primary }) { t in
          LanguageRow(title: t.label, detail: t.native, chosen: settings.additional.contains(.translation(t))) {
            settings.toggle(.translation(t))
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
/// checkmark while it is chosen.
private struct LanguageRow: View {
  let title: String
  let detail: String
  let chosen: Bool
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
        if chosen { Image(systemName: "checkmark").foregroundStyle(WSTokens.Color.accent) }
      }
      .contentShape(Rectangle())
    }
    .accessibilityAddTraits(chosen ? .isSelected : [])
  }
}

#Preview { LanguagesSheet().previewEnvironment() }
