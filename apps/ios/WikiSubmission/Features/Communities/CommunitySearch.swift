import SwiftUI
import WSTokens

extension Community {
  /// Whether every word typed is in its name, city, state, country, region or vicinity, so "texas"
  /// finds Dallas, "uk london" finds London and "san francisco" the place its card names so.
  @MainActor func matches(_ words: [String], area title: String) -> Bool {
    let near = Self.vicinities.first { $0.id == vicinity }?.title ?? ""
    let text = [name, city, region, countryName, country, title, near].joined(separator: " ")
    return words.allSatisfy { text.localizedStandardContains($0) }
  }
}

/// Every community in one sheet, whichever screen raised it: All and each region as the app's
/// filter (`RowChips`) under a field that finds one by city, state, country or name, and beneath
/// them a section a region, its flag beside its title where it is one country's own, so no row
/// repeats it, and its chevron at the end that folds it. It opens on the region its caller was showing (`focus`): See all under a row on
/// Communities or Explore opens on that row's region; the list button and Explore's search open
/// on All. Each row is set as the suras' sheet sets one (`SuraRow` with its painting): the
/// community's picture as its card has it, the city or vicinity, where it is beneath, and
/// Selected or Nearby at the end, those sharing a vicinity one row. A press hands the community
/// back (`pick`) for the screen beneath to open in its own stack once the sheet has lowered,
/// rather than stacking a second page in the sheet.
struct CommunitySearch: View {
  let communities: [Community]
  /// The reader's own community, whose row carries the seal and whose region leads.
  let own: String?
  let pick: (String) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var query = ""
  /// The region the list narrows to, by area id ("" for Elsewhere); nil for All.
  @State private var chosen: String?
  /// The regions folded under their heading's chevron, by area id; every region starts open.
  @State private var folded: Set<String> = []

  /// `focus`, the region to open on, by area id; nil opens on All.
  init(communities: [Community], focus: String? = nil, own: String? = nil, pick: @escaping (String) -> Void) {
    self.communities = communities
    self.own = own
    self.pick = pick
    _chosen = State(initialValue: focus)
  }

  /// A region as the sheet lists it: its area's id, its title and its communities.
  typealias Region = (id: String, title: String, items: [Community])

  /// Every region with communities, the reader's own first and then by nearness, as the
  /// Communities list orders them (`Community.byNearness`).
  private var regions: [Region] {
    Community.byNearness(
      communities, to: LocalStore.shared.contents.place, own: own,
      country: Locale.current.region?.identifier
    )
    .map { (id: Community.areaID(of: $0.items), title: $0.title, items: $0.items) }
  }

  /// The regions the list shows: the one chosen, or every one for All, each holding only the
  /// communities with every word typed, and none left empty.
  static func shown(_ regions: [Region], chosen: String?, words: [String]) -> [Region] {
    regions.compactMap { region in
      guard chosen == nil || chosen == region.id else { return nil }
      let items = words.isEmpty ? region.items : region.items.filter { $0.matches(words, area: region.title) }
      return items.isEmpty ? nil : (region.id, region.title, items)
    }
  }

  var body: some View {
    let regions = self.regions
    let words = query.split(whereSeparator: \.isWhitespace).map(String.init)
    let shown = Self.shown(regions, chosen: chosen, words: words)
    let near = Set(LocalStore.shared.contents.place.map { Community.near(communities, to: $0) }?.map(\.id) ?? [])
    NavigationStack {
      List {
        // The filters as the list's first row, not a bar pinned over it, as History sets them: a
        // sideways scroll standing in a bar from the screen's first layout, under the search
        // field's drawer, drew as an empty band, the navigation bar taking it for the page.
        // History's list is plain; this one is grouped, which already stands a section in from
        // the screen's sides and a section's gap from what is above and below it. So the track
        // adds no margin of its own, beginning where the field above and the cards beneath begin
        // and fading where they end, and the section keeps no gap to the first region's title.
        if regions.count > 1 {
          Section {
            RowChips(
              choices: [RowChoice(id: String?.none, title: String(localized: "All"))]
                + regions.map { RowChoice(id: Optional($0.id), title: $0.title) },
              chosen: chosen
            ) { region in
              withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { chosen = region }
            }
            .environment(\.pageMargin, 0)
            .padding(.vertical, WSTokens.Space.xs)
            .listRowInsets(EdgeInsets())
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
          }
          .listSectionSpacing(0)
        }
        // Every row on the panel's tone, alike at every height of the sheet (`panelRows`).
        Group {
          ForEach(shown, id: \.id) { region in
            let named = !Community.isCountryArea(of: region.items)
            let open = !folded.contains(region.id)
            Section {
              if open {
                ForEach(Community.listed(region.items)) { listed in row(listed, near: near, named: named) }
              }
            } header: {
              header(region, open: open)
            }
          }
        }
        .panelRows()
      }
      .listStyle(.insetGrouped)
      // Close under the search field, as Fasting's list sits under its bar, not a grouped list's
      // gap down, which left a band empty between the field and the filters.
      .contentMargins(.top, WSTokens.Space.xs, for: .scrollContent)
      .groupedBackground()
      .overlay {
        if !query.isEmpty, shown.isEmpty { ContentUnavailableView.search(text: query) }
      }
      .navigationTitle("Communities")
      .navigationBarTitleDisplayMode(.inline)
      .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "City, state or country")
      .toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
      }
    }
  }

  /// A region's title in the heading's role, its flag before it where it is one country's own,
  /// with the chevron at its end that folds its communities away and opens them again, as Communities
  /// sets its regions.
  private func header(_ region: Region, open: Bool) -> some View {
    Button {
      withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) {
        if open { folded.insert(region.id) } else { folded.remove(region.id) }
      }
    } label: {
      HStack(spacing: WSTokens.Space.sm) {
        if let code = Community.flagCountry(of: region.items) {
          FlagImage(url: Community.flag(code), width: WSTokens.Icon.lg)
        }
        RegionTitle(title: region.title, role: WSTokens.Role.heading).textCase(nil)
        Spacer(minLength: WSTokens.Space.sm)
        FoldChevron(open: open)
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(.isHeader)
    .accessibilityLabel(region.title)
    .accessibilityValue(open ? String(localized: "Expanded") : String(localized: "Collapsed"))
  }

  /// A community, or a vicinity with the ones it holds, as a row.
  private func row(_ listed: Community.Listed, near: Set<String>, named: Bool) -> some View {
    CommunityLine(listed: listed, near: near, own: own, named: named, open: pick)
  }
}

/// A community, or a vicinity with the ones it holds, as a row, in the sheet of every community and
/// on Communities as rows: the picture, the name with where it is beneath, and Selected (the card's
/// seal) or Nearby before the chevron. `named`, in a region of many countries, says its country
/// where it would say its state, as its card does. A vicinity of one place opens that place itself.
struct CommunityLine: View {
  let listed: Community.Listed
  let near: Set<String>
  let own: String?
  var named = false
  let open: (String) -> Void

  var body: some View {
    switch listed {
    case .community(let community):
      line(
        picture: community.picture, title: community.city,
        place: named ? community.countryName : community.state,
        near: near.contains(community.id), yours: community.id == own
      ) { open(community.id) }
    case .vicinity(let vicinity, let members):
      line(
        picture: vicinity.picture ?? members.first { $0.picture != nil }?.picture,
        title: vicinity.title, place: Community.vicinityWhere(members),
        near: members.contains { near.contains($0.id) }, yours: members.contains { $0.id == own }
      ) { open(members.count == 1 ? members[0].id : vicinity.id) }
    }
  }

  /// One row: the picture, the name with where it is beneath, and Selected (the card's seal) or
  /// Nearby before the chevron.
  private func line(picture: URL?, title: String, place: String, near: Bool, yours: Bool, open: @escaping () -> Void) -> some View {
    Button(action: open) {
      HStack(spacing: WSTokens.Space.sm) {
        CommunityThumb(picture: picture)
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

/// A community's picture at a row's size, as a sura's painting stands beside its row
/// (`CoverThumb`): cropped to its middle in a square as tall as a control, at the control radius
/// inside the artwork's hairline rim (`artworkEdge`).
/// The plain fill until it loads, and where it has none, as its card waits. The row names it, so
/// it says nothing to VoiceOver.
struct CommunityThumb: View {
  let picture: URL?

  var body: some View {
    WSTokens.Color.fill
      .overlay {
        RemoteImage(url: picture, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
          if let image = phase.image {
            image.resizable().scaledToFill().transition(.opacity)
          }
        }
      }
      .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
      .artworkEdge(radius: WSTokens.Radius.control)
      .accessibilityHidden(true)
  }
}
