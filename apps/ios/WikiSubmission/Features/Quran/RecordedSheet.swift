import SwiftUI
import UIKit
import WSTokens

/// Every sura a recitation still being recorded has any verse of, the sheet Browse All raises from
/// the alert that a verse is not recorded yet: Play All, then each sura (`RecordedRow`). A tap
/// plays the recorded verses from that sura on, through every recorded sura
/// after it, so the reader hears what there is without walking into each gap (`playRecorded`).
/// The reader opens where it starts, at that verse, so the page follows the recitation from
/// there; Now Playing, if up, stays up. The site's reader offers the same (`RecordedSheet` in
/// `components/reader`).
struct RecordedSheet: View {
  let reciter: String
  /// Plays from a sura, the first recorded where nil, lowering the sheet.
  let play: @MainActor ([Recitation.Recorded], Int?) -> Void
  let close: @MainActor () -> Void
  @State private var suras: [Recitation.Recorded]?
  @State private var failed = false

  var body: some View {
    NavigationStack {
      List {
        Group {
          if let suras {
            Section {
              Button("Play All", systemImage: "play.fill") { play(suras, nil) }
                .disabled(suras.isEmpty)
            }
            Section {
              ForEach(suras) { recorded in
                Button { play(suras, recorded.chapterNumber) } label: {
                  RecordedRow(recorded: recorded).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
              }
            }
          } else if failed {
            Text("The recorded verses could not be read.")
              .role(WSTokens.Role.body)
              .foregroundStyle(WSTokens.Color.ink2)
          }
        }
        .panelRows()
      }
      .listStyle(.insetGrouped)
      .groupedBackground()
      .overlay {
        if suras == nil, !failed { ProgressView() }
      }
      .navigationTitle(Catalog.shared.reciter(reciter)?.shown ?? "")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark", action: close) }
      }
    }
    .task {
      do { suras = try await Recitation.recorded(reciter) } catch { failed = true }
    }
  }

  /// Raised over whatever is on screen, Now Playing included, as the alert it comes from is: a
  /// sheet at the root cannot rise over one already up. The reciter is the one the settings name,
  /// which the recitation plays.
  static func present(on player: Player) {
    weak var host: UIViewController?
    let sheet = RecordedSheet(
      reciter: ReaderSettings.shared.reciter,
      play: { suras, chapter in
        host?.dismiss(animated: true)
        player.opening = Recitation.playRecorded(suras, from: chapter, on: player)
      },
      close: { host?.dismiss(animated: true) }
    )
    let controller = UIHostingController(rootView: sheet)
    controller.modalPresentationStyle = .pageSheet
    if let detents = controller.sheetPresentationController {
      detents.detents = [.medium(), .large()]
      detents.prefersGrabberVisible = true
    }
    host = controller
    Player.present(controller)
  }
}

/// One recorded sura: its number and name, and under the name of one not yet whole a bar of the
/// verses it has (`Meter`), as the site's `RecordedSuras` draws it. A whole sura says nothing
/// more, so the list reads as what there is to hear. The recorded verses' sheet and a reciter's
/// own (`ReciterSheet`) both make it a button that plays from the sura.
struct RecordedRow: View {
  let recorded: Recitation.Recorded

  var body: some View {
    let chapter = Catalog.shared.chapter(recorded.chapterNumber)
    let name = chapter?.title ?? ""
    let all = chapter?.verseCount ?? 0
    let partial = recorded.numbered < all
    HStack(spacing: WSTokens.Space.md) {
      Text("\(recorded.chapterNumber)")
        .role(WSTokens.Role.label)
        .monospacedDigit()
        .foregroundStyle(WSTokens.Color.ink3)
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        Text(name).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        if partial { Meter(run: Double(recorded.numbered) / Double(max(1, all))) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      partial
        ? String(localized: "Sura \(recorded.chapterNumber), \(name), \(recorded.numbered) of \(all) verses")
        : String(localized: "Sura \(recorded.chapterNumber), \(name)")
    )
  }
}
