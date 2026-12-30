import SwiftUI
import WSTokens

/// A reciter's own sheet, raised by the info button beside their name in the list of voices
/// (`ReciterList`) without choosing them: their portrait where they have one, Play, which takes
/// the voice and recites in it, the name where the list shows a shorter one, the language, and
/// how much of the Quran they have recorded as one bar. A recitation is whole unless it is in
/// progress, since one is published only with every verse or as in progress: a whole one's bar
/// is full, and one in progress shows the share of the verses it has (`quran_recorded`) and,
/// beneath, each recorded sura to play from (`RecordedRow`). No count of suras or verses is
/// written out. The site's reader raises the same (`ReciterSheet` in `components/reader`).
struct ReciterSheet: View {
  let reciter: Reciter
  /// Takes the voice and recites in it: for one in progress the verses it has, from a sura on or
  /// the first recorded where nil; for a whole one, nil. The list of voices lowers the sheet.
  let play: @MainActor ([Recitation.Recorded]?, Int?) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var suras: [Recitation.Recorded]?
  @State private var failed = false
  private let catalog = Catalog.shared

  var body: some View {
    NavigationStack {
      List {
        Group {
          if reciter.picture != nil || reciter.isInProgress { head }
          Section {
            Button("Play", systemImage: "play.fill") { play(reciter.isInProgress ? suras : nil, nil) }
              .disabled(reciter.isInProgress && (suras ?? []).isEmpty)
          }
          Section { facts }
          if let have { bar(have) }
          if let suras, !suras.isEmpty {
            Section {
              ForEach(suras) { recorded in
                Button { play(suras, recorded.chapterNumber) } label: {
                  RecordedRow(recorded: recorded).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
              }
            }
          } else if reciter.isInProgress, failed {
            Section {
              Text("The recorded verses could not be read.")
                .role(WSTokens.Role.body)
                .foregroundStyle(WSTokens.Color.ink2)
            }
          } else if reciter.isInProgress, suras == nil {
            Section { ProgressView().frame(maxWidth: .infinity).emptyRow() }
          }
        }
        .panelRows()
      }
      .listStyle(.insetGrouped)
      .groupedBackground()
      .closeUnderBar()
      .navigationTitle(reciter.shown)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) {
          Button("Close", systemImage: "xmark") { dismiss() }
        }
      }
    }
    .presentationDetents([.medium, .large])
    .task {
      // The suras' lengths, which the bars here are set against.
      await catalog.load()
      guard reciter.isInProgress else { return }
      do { suras = try await Recitation.recorded(reciter.id) } catch { failed = true }
    }
  }

  /// The portrait on the list's own ground, and beneath it the pill the list of voices marks a
  /// recitation in progress with.
  private var head: some View {
    Section {
      VStack(spacing: WSTokens.Space.sm) {
        if let picture = reciter.picture {
          RemoteImage(url: picture, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
            ZStack {
              WSTokens.Color.fill
              if let image = phase.image {
                image.resizable().scaledToFill().transition(.opacity)
              }
            }
          }
          .frame(width: WSTokens.Figure.section, height: WSTokens.Figure.section)
          .artworkEdge(radius: WSTokens.Radius.card)
          .accessibilityHidden(true)
        }
        if reciter.isInProgress { TagPill(tag: String(localized: "In progress")) }
      }
      .frame(maxWidth: .infinity)
      .emptyRow()
    }
  }

  /// What the reciter is, a name beside each value.
  @ViewBuilder private var facts: some View {
    if reciter.shown != reciter.name {
      LabeledContent("Name", value: reciter.name)
    }
    LabeledContent("Language", value: NowPlaying.languageLabel(reciter.language))
  }

  /// The Quran's numbered verses, as the catalog counts them.
  private var every: Int {
    (catalog.chapters.value ?? []).reduce(0) { $0 + $1.verseCount }
  }

  /// The numbered verses the recitation has: every one for a whole recitation, and for one in
  /// progress those recorded, nil until they are read.
  private var have: Int? {
    guard reciter.isInProgress else { return every }
    guard let suras else { return nil }
    return suras.reduce(0) { $0 + $1.numbered }
  }

  /// How much of the Quran is recorded, on the list's own ground as the site sets it: the word,
  /// the bar, and beneath it Complete or the share of the verses, never a whole hundred while a
  /// verse is missing and never nothing once one is in.
  private func bar(_ have: Int) -> some View {
    let all = max(1, every)
    let share = have == 0 ? 0 : min(99, max(1, have * 100 / all))
    let said = reciter.isInProgress
      ? (Double(share) / 100).formatted(.percent.precision(.fractionLength(0)))
      : String(localized: "Complete")
    return Section {
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        Text("Recorded").role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        Meter(run: Double(have) / Double(all))
        Text(said).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink2)
      }
      .emptyRow()
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("Recorded")
      .accessibilityValue(said)
    }
  }
}
