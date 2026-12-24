import StudyKit
import SwiftUI
import WSTokens

/// Every sura as a ledger on paper, and nothing else, opened from a screen's title or from the
/// home: the suras' rows (`SuraRows`), scrolled to the one studied, which stands on the rubric's
/// wash. A tap takes a sura whole and closes the sheet; from the home (`reads`) it opens the
/// sura in the reader too. The field finds a sura by its number or its name, and a verse by its
/// address ("9:12"), which the reader then opens on.
struct PassageSheet: View {
  /// Whether a sura taken is opened in the reader, as the home's list does; a screen's title
  /// only changes the sura it studies.
  var reads = false
  @Environment(Study.self) private var study
  @Environment(\.dismiss) private var dismiss
  @State private var search = ""

  var body: some View {
    NavigationStack {
      ScrollViewReader { proxy in
        ScrollView {
          LazyVStack(spacing: 0) {
            SuraRows(search: search, chosen: study.passage.chapter) { chapter in
              Task {
                if reads {
                  await study.read(chapter)
                } else if let whole = chapter.passage {
                  await study.choose(whole)
                }
                dismiss()
              }
            } verse: { ref in
              Task {
                await study.open(ref)
                dismiss()
              }
            }
          }
          .pageMargins()
          .padding(.bottom, WSTokens.Space.lg)
        }
        .paperGround()
        .overlay {
          if SuraSearch(search, in: study.chapters).isEmpty { ContentUnavailableView.search(text: search) }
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
    .presentationBackground(Tint.paper)
    .tint(Tint.ink1)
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
      .pageMargins()
      .padding(.top, WSTokens.Space.sm)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .navigationTitle("Verses")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) {
          Button("Close", systemImage: "xmark") { dismiss() }
        }
        // In the bar, where a sheet's steps stand, not under the wheels.
        ToolbarItem(placement: .topBarTrailing) {
          Button("Whole sura") { set(study.chapter?.passage) }
            .disabled(study.isWholeSura)
        }
      }
    }
    .presentationDetents([.medium])
    .presentationBackground(Tint.paper)
    .tint(Tint.ink1)
  }

  private func wheel(_ name: LocalizedStringKey, selection: Binding<Int>) -> some View {
    VStack(spacing: 0) {
      Text(name).role(Script.small, weight: .semibold).foregroundStyle(Tint.rubric)
      Picker(name, selection: selection) {
        ForEach(1...max(count, 1), id: \.self) { verse in
          Text(verse, format: .number).role(Script.gloss).foregroundStyle(Tint.ink1).monospacedDigit().tag(verse)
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
