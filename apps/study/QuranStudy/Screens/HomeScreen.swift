import StudyKit
import SwiftUI
import WSTokens

/// The home, the first tab, which the reader opens out of: the sura being studied on its
/// painting, with where the person stands in it, which takes them back there; then every sura
/// as a row led by its painting, each opening in the reader. The field in the bar finds a sura by its number
/// or name and a verse by its address ("9:12").
struct HomeScreen: View {
  @Environment(Study.self) private var study
  @State private var search = ""
  /// Whether the field is in use.
  @State private var finding = false

  private var searching: Bool { !search.trimmingCharacters(in: .whitespaces).isEmpty }

  var body: some View {
    List {
      if !searching {
        Section {
          Button {
            study.resume()
          } label: {
            tile
          }
          .buttonStyle(.plain)
          .listRowInsets(EdgeInsets())
          .listRowBackground(Color.clear)
        }
      }
      Section {
        SuraRows(search: search, pictured: true) { chapter in
          Task {
            await study.read(chapter)
            found()
          }
        } verse: { ref in
          Task {
            await study.open(ref)
            found()
          }
        }
        .panelRows()
      } header: {
        if !searching { Text("Suras") }
      }
    }
    .listStyle(.insetGrouped)
    .closeUnderBar()
    .groupedBackground()
    .overlay {
      if SuraSearch(search, in: study.chapters).isEmpty { ContentUnavailableView.search(text: search) }
    }
    .searchable(text: $search, isPresented: $finding, prompt: "Sura or verse")
    .navigationTitle("Quran Study")
  }

  /// Puts the field away once what it found is opened, so the way back is to the home whole.
  private func found() {
    search = ""
    finding = false
  }

  /// The sura being studied on its painting, the WikiSubmission app's poster set wide since it
  /// leads the page: its name and where the person stands in it at the top, its number at the
  /// foot.
  private var tile: some View {
    Poster(
      visual: "sura-\(study.passage.chapter)",
      tone: ChapterTone.tone(study.passage.chapter),
      title: study.suraName,
      subtitle: study.standing(following: true),
      figure: "\(study.passage.chapter)",
      label: Text("Continue, \(study.suraName), \(study.standing(following: true))"),
      aspect: WSTokens.Aspect.video
    )
  }
}
