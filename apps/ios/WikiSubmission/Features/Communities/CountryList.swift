import SwiftUI
import WSTokens

/// Every community of a long row as a list under a field that finds one by city, state or name,
/// the sheet See all raises on Communities (a country's) and Explore (a region's), set as the
/// search sheet sets its rows: the flag, the city or vicinity, where it is beneath, and Selected
/// or Nearby at the end, those sharing a vicinity one row. A region of more than one country names
/// each over its own. A press hands the community back (`pick`) for the screen beneath to open in
/// its own stack once the sheet has lowered, as the search sheet does.
struct CountryList: View {
  let title: String
  let communities: [Community]
  let near: Set<String>
  let own: String?
  let pick: (String) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var query = ""

  /// The communities holding every word typed, by country, in the row's order.
  private var countries: [(name: String, items: [Community])] {
    let words = query.split(whereSeparator: \.isWhitespace).map(String.init)
    let shown = words.isEmpty ? communities : communities.filter { $0.matches(words, area: title) }
    var order: [String] = []
    var held: [String: [Community]] = [:]
    for community in shown {
      if held[community.country] == nil { order.append(community.country) }
      held[community.country, default: []].append(community)
    }
    return order.compactMap { country in held[country].map { ($0[0].countryName, $0) } }
  }

  var body: some View {
    NavigationStack {
      List {
        let countries = self.countries
        // Every row on the panel's tone, alike at every height of the sheet (`panelRows`).
        Group {
          ForEach(countries, id: \.name) { country in
            Section {
              ForEach(Community.listed(country.items)) { listed in row(listed) }
            } header: {
              if countries.count > 1 { Text(country.name) }
            }
          }
        }
        .panelRows()
      }
      .listStyle(.insetGrouped)
      .groupedBackground()
      .overlay {
        if !query.isEmpty, countries.isEmpty { ContentUnavailableView.search(text: query) }
      }
      .navigationTitle(title)
      .navigationBarTitleDisplayMode(.inline)
      .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "City, state or name")
      .toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
      }
    }
  }

  @ViewBuilder private func row(_ listed: Community.Listed) -> some View {
    switch listed {
    case .community(let community):
      line(
        flag: community.flag, title: community.city, place: community.state,
        near: near.contains(community.id), yours: community.id == own
      ) { pick(community.id) }
    case .vicinity(let vicinity, let members):
      line(
        flag: members.first?.flag, title: vicinity.title, place: Community.vicinityWhere(members),
        near: members.contains { near.contains($0.id) }, yours: members.contains { $0.id == own }
      ) { pick(members.count == 1 ? members[0].id : vicinity.id) }
    }
  }

  /// One row: the flag, the name with where it is beneath, and Selected (the card's seal) or
  /// Nearby before the chevron.
  private func line(flag: URL?, title: String, place: String, near: Bool, yours: Bool, open: @escaping () -> Void) -> some View {
    Button(action: open) {
      HStack(spacing: WSTokens.Space.md) {
        FlagImage(url: flag)
        VStack(alignment: .leading, spacing: 2) {
          Text(title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          if !place.isEmpty {
            Text(place).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
          }
        }
        .layoutPriority(1)
        Spacer(minLength: WSTokens.Space.sm)
        if yours {
          Image(systemName: "checkmark.seal.fill")
            .symbolRenderingMode(.palette)
            .foregroundStyle(WSTokens.Color.accentInk, WSTokens.Color.success)
            .accessibilityHidden(true)
        } else if near {
          NearYouPill()
        }
        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(WSTokens.Color.ink3)
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .combine)
    .accessibilityLabel(
      [title, place, yours ? String(localized: "Selected") : "", near && !yours ? String(localized: "nearby") : ""]
        .filter { !$0.isEmpty }.joined(separator: ", ")
    )
  }
}
