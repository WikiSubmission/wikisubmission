import SwiftUI
import WSTokens

/// The Library searched, as Communities' search is: a sheet whose field takes the keyboard as it
/// rises, finding works on every shelf by title or credit, each word typed somewhere in them, the
/// results by section in the Library's order. A work chosen closes the sheet and opens.
struct LibrarySearch: View {
  let pick: (String) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var query = ""
  @State private var searching = false
  @State private var found: Loadable<[Work]> = .idle

  /// The works by section, the sections as the results first name them.
  private var sections: [(title: String, works: [Work])] {
    var order: [String] = []
    var grouped: [String: [Work]] = [:]
    for work in found.value ?? [] {
      let title = work.sectionTitle ?? work.shelfTitle ?? String(localized: "Library")
      if grouped[title] == nil { order.append(title) }
      grouped[title, default: []].append(work)
    }
    return order.map { ($0, grouped[$0] ?? []) }
  }

  var body: some View {
    NavigationStack {
      List {
        // Every row on the panel's tone, alike at every height of the sheet (`panelRows`).
        Group {
          ForEach(sections, id: \.title) { section in
            Section(section.title) {
              ForEach(section.works) { work in row(work) }
            }
          }
        }
        .panelRows()
      }
      .listStyle(.insetGrouped)
      .groupedBackground()
      .overlay {
        if case .failed = found {
          ContentUnavailableView("The Library could not be searched", systemImage: "wifi.slash")
        } else if !query.trimmingCharacters(in: .whitespaces).isEmpty, found.value?.isEmpty == true {
          ContentUnavailableView.search(text: query)
        }
      }
      .navigationTitle("Library")
      .navigationBarTitleDisplayMode(.inline)
      .searchable(
        text: $query, isPresented: $searching,
        placement: .navigationBarDrawer(displayMode: .always), prompt: "Title or author"
      )
      .toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
      }
      // The field takes the keyboard as the sheet rises: the glyph that opened it asked to search.
      .task { searching = true }
      // A moment's pause after the last key, so a word being typed is not searched letter by letter.
      .task(id: query) {
        guard !query.trimmingCharacters(in: .whitespaces).isEmpty else {
          found = .idle
          return
        }
        try? await Task.sleep(for: .milliseconds(250))
        guard !Task.isCancelled else { return }
        do {
          let works = try await LibraryAPI.find(query)
          guard !Task.isCancelled else { return }
          withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { found = .loaded(works) }
        } catch {
          if !Task.isCancelled { found = .failed(String(localized: "The Library could not be searched")) }
        }
      }
    }
  }

  /// A work as the Library's lists set it: its title, its credit and date beneath.
  private func row(_ work: Work) -> some View {
    Button { pick(work.slug) } label: {
      HStack(spacing: WSTokens.Space.md) {
        VStack(alignment: .leading, spacing: 2) {
          Text(work.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          let line = [work.credit, work.date].filter { !$0.isEmpty }.joined(separator: ", ")
          if !line.isEmpty {
            Text(line).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3).lineLimit(2)
          }
        }
        Spacer(minLength: 0)
        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(WSTokens.Color.ink3)
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
  }
}
