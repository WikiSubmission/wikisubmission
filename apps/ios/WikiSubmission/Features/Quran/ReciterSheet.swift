import SwiftUI
import WSTokens

/// A reciter's own sheet, raised by the info button beside their name in the list of voices
/// (`ReciterList`) without choosing them: their portrait where they have one, the name where the
/// list shows a shorter one, the language, and how much of the Quran they have recorded. A
/// recitation is whole unless it is in progress, since one is published only with every verse or
/// as in progress; one in progress says how many suras and verses it has (`quran_recorded`), with
/// a bar of the verses and each recorded sura beneath. The site's reader raises the same
/// (`ReciterSheet` in `components/reader`).
struct ReciterSheet: View {
  let reciter: Reciter
  @Environment(\.dismiss) private var dismiss
  @State private var suras: [Recitation.Recorded]?
  @State private var failed = false
  private let catalog = Catalog.shared

  var body: some View {
    NavigationStack {
      List {
        Group {
          if reciter.picture != nil || reciter.isInProgress { head }
          Section { facts }
          if let suras, !suras.isEmpty {
            Section {
              ForEach(suras) { RecordedRow(recorded: $0) }
            } header: {
              bar(suras)
            }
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
      // The suras' lengths, which every count here is set against.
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

  /// What the reciter is, a name beside each value: the whole Quran for a finished recitation,
  /// and for one in progress what it has so far, once that is read.
  @ViewBuilder private var facts: some View {
    if reciter.shown != reciter.name {
      LabeledContent("Name", value: reciter.name)
    }
    LabeledContent("Language", value: NowPlaying.languageLabel(reciter.language))
    if !reciter.isInProgress {
      LabeledContent("Suras", value: String(localized: "All \(whole.suras.formatted())"))
      LabeledContent("Verses", value: String(localized: "All \(whole.verses.formatted())"))
    } else if let suras {
      LabeledContent("Suras", value: String(localized: "\(suras.count.formatted()) of \(whole.suras.formatted())"))
      LabeledContent("Verses", value: String(localized: "\(recorded(suras).formatted()) of \(whole.verses.formatted())"))
    } else if failed {
      Text("The recorded verses could not be read.")
        .role(WSTokens.Role.body)
        .foregroundStyle(WSTokens.Color.ink2)
    } else {
      ProgressView().frame(maxWidth: .infinity)
    }
  }

  /// The Quran's suras and numbered verses, as the catalog counts them.
  private var whole: (suras: Int, verses: Int) {
    let chapters = catalog.chapters.value ?? []
    return (chapters.count, chapters.reduce(0) { $0 + $1.verseCount })
  }

  /// The numbered verses recorded across the suras.
  private func recorded(_ suras: [Recitation.Recorded]) -> Int {
    suras.reduce(0) { $0 + $1.numbered }
  }

  /// How far the recitation has come, verses recorded against all there are, as the site's
  /// `Meter` on a page: a capsule track on the fill with the part run in the accent, over the
  /// recorded suras and as wide as their panel.
  private func bar(_ suras: [Recitation.Recorded]) -> some View {
    let have = recorded(suras)
    let all = max(1, whole.verses)
    let run = min(1, max(0, Double(have) / Double(all)))
    return GeometryReader { place in
      ZStack(alignment: .leading) {
        Capsule().fill(WSTokens.Color.fill2)
        Capsule().fill(WSTokens.Color.accent).frame(width: max(WSTokens.Space.xs, place.size.width * run))
      }
    }
    .frame(height: WSTokens.Space.xs)
    .padding(.bottom, WSTokens.Space.sm)
    .listRowInsets(EdgeInsets())
    .accessibilityElement()
    .accessibilityLabel(String(localized: "\(have.formatted()) of \(all.formatted()) verses recorded"))
  }
}
