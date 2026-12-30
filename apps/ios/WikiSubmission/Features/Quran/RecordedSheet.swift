import SwiftUI
import UIKit
import WSTokens

/// Every sura a recitation still being recorded has any verse of, the sheet Browse All raises from
/// the alert that a verse is not recorded yet: Play All, then each sura with how many of its
/// verses are in. A tap plays the recorded verses from that sura on, through every recorded sura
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

/// One recorded sura: its number and name, and how many of its verses are in, in the third ink.
/// The recorded verses' sheet makes it a button that plays from the sura; a reciter's own sheet
/// (`ReciterSheet`) only says it.
struct RecordedRow: View {
  let recorded: Recitation.Recorded

  var body: some View {
    let chapter = Catalog.shared.chapter(recorded.chapterNumber)
    let name = chapter?.title ?? ""
    let count = String(localized: "\(recorded.numbered) of \(chapter?.verseCount ?? 0)")
    HStack(spacing: WSTokens.Space.md) {
      Text("\(recorded.chapterNumber)")
        .role(WSTokens.Role.label)
        .monospacedDigit()
        .foregroundStyle(WSTokens.Color.ink3)
      Text(name).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
      Spacer(minLength: WSTokens.Space.sm)
      Text(count).role(WSTokens.Role.subhead).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
    }
    .accessibilityElement(children: .combine)
    .accessibilityLabel(String(localized: "Sura \(recorded.chapterNumber), \(name), \(count) verses"))
  }
}
