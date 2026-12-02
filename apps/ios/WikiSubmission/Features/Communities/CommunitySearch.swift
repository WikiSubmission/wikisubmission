import SwiftUI
import WSTokens

extension Community {
  /// Whether every word typed is in its name, city, state, country or region, so "texas" finds
  /// Dallas and "uk london" finds London, as a search field across a directory should.
  func matches(_ words: [String], area title: String) -> Bool {
    let text = [name, city, region, countryName, country, title].joined(separator: " ")
    return words.allSatisfy { text.localizedStandardContains($0) }
  }
}

/// Every community, found by a city, a state, a country or a name: a sheet over Explore with the
/// communities by area beneath its search field until a word narrows them; the keyboard waits for
/// a tap on the field, so the sheet opens on the directory. A press hands the community back (`pick`) for Explore to open in its own stack, as its
/// cards do, rather than stacking a second page in the sheet.
struct CommunitySearch: View {
  let communities: [Community]
  let pick: (String) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var query = ""

  /// The communities whose words hold every word typed, by area, in the areas' order.
  private var areas: [(title: String, items: [Community])] {
    let words = query.split(whereSeparator: \.isWhitespace).map(String.init)
    return Community.byArea(communities).compactMap { area in
      let items = words.isEmpty ? area.items : area.items.filter { $0.matches(words, area: area.title) }
      return items.isEmpty ? nil : (area.title, items)
    }
  }

  var body: some View {
    NavigationStack {
      List {
        // Every row on the panel's tone, alike at every height of the sheet (`panelRows`).
        Group {
          ForEach(areas, id: \.title) { area in
            Section(area.title) {
              ForEach(area.items) { community in row(community) }
            }
          }
        }
        .panelRows()
      }
      .listStyle(.insetGrouped)
      .groupedBackground()
      .overlay {
        if !query.isEmpty, areas.isEmpty { ContentUnavailableView.search(text: query) }
      }
      .navigationTitle("Communities")
      .navigationBarTitleDisplayMode(.inline)
      .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "City, state or country")
      .toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
      }
    }
  }

  /// A community as the directory lists it: the flag, the city, and where it is beneath.
  private func row(_ community: Community) -> some View {
    Button { pick(community.id) } label: {
      HStack(spacing: WSTokens.Space.md) {
        FlagImage(url: community.flag)
        VStack(alignment: .leading, spacing: 2) {
          Text(community.city).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          Text(community.place).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
        }
        Spacer(minLength: 0)
        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(WSTokens.Color.ink3)
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel("\(community.city), \(community.countryName)")
  }
}
