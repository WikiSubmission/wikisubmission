import SwiftUI
import WSTokens

/// What stands at a community's address: the community, or a vicinity, which lives at the same
/// one. A vicinity's id always holds a hyphen and a community's may (upstate-new-york), so the rows
/// say which it is (`Community.isVicinity`), read first where the app was opened by the link.
struct CommunityAddress: View {
  let id: String
  /// Whether the rows, read for this address, say it is a vicinity.
  @State private var found = false

  var body: some View {
    Group {
      if found || Community.isVicinity(id, vicinities: Community.vicinities) {
        VicinityPage(id: id)
      } else {
        CommunityPage(id: id)
      }
    }
    .task {
      guard id.contains("-"), !Community.isVicinity(id, vicinities: Community.vicinities) else { return }
      let all = (try? await Community.published()) ?? []
      found = Community.isVicinity(id, vicinities: Community.vicinities, in: all)
    }
  }
}

/// A vicinity: the wider place two or more communities share ("Greater Toronto"), as the site's
/// vicinity page sets it, a summary of its places rather than their pages again: each place as its
/// own card under the bar's title (`CommunityCard`), so a reader goes to whichever suits them and
/// none reads as the one they belong to; then Upcoming gatherings, every gathering among them as an
/// agenda, a day at a time, soonest first, each a row with the place that holds it, and Contact persons, everyone to reach in any of
/// them once, saying where, both open at first; and Help with these listings, folded, each place's
/// Request to manage and Suggest a change; then Also nearby, the communities around it
/// (`NearbyShelf`). Each card, and each gathering's place, opens its
/// community. The site's page is the illustration (`apps/web/app/communities/[id]/vicinity.tsx`).
struct VicinityPage: View {
  let id: String
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  @State private var places: Loadable<[Community]> = .idle
  /// The other communities within a drive of any of its places, then the rest of the country.
  @State private var nearby: [Community] = []
  /// Everyone to reach in any of its places, once each, with the places they answer for, read
  /// online as a community's page reads its own (they are not in the communities pack).
  @State private var people: [(contact: Contact, places: [String])] = []
  /// The sections opened by their title's chevron, by title: Upcoming gatherings, Contact persons
  /// and Also nearby open at first, Help folded, as the site's vicinity page has them.
  @State private var opened: Set<String> = [String(localized: "Upcoming gatherings"), String(localized: "Contact persons"), String(localized: "Also nearby")]
  /// Each place's clock, for when its gatherings next meet (`Community.clock`).
  @State private var clocks: [String: TimeZone] = [:]

  private var title: String { Community.vicinities.first { $0.id == id }?.title ?? "" }

  var body: some View {
    LoadState(state: places, retry: load) { members in
      let near = Set(LocalStore.shared.contents.place.map { Community.near(members, to: $0) }?.map(\.id) ?? [])
      ScrollView {
        // The cards a step closer than sections stand, as one set of places.
        VStack(alignment: .leading, spacing: WSTokens.Space.md) {
          ForEach(members) { community in
            Button { router.show(.community(community.id)) } label: {
              CommunityCard(
                community: community, near: near.contains(community.id),
                yours: community.id == session.profile?.communityID
              )
            }
            .cardLink()
          }
          gatherings(members)
          contacts()
          help(members)
          // The communities around it, as a community's page closes.
          if !nearby.isEmpty {
            section(String(localized: "Also nearby")) { NearbyShelf(communities: nearby) }
          }
          CommunitiesNotice(scope: .directory)
        }
        .pageMargins()
        .padding(.bottom, WSTokens.Space.xl)
      }
      .pageBackground()
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
    .navigationTitle(title)
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .topBarTrailing) {
        ShareLink(item: AppConfig.siteURL.appending(path: "communities/\(id)"))
      }
    }
    .task { await load() }
    .refreshable {
      await Packs.refreshNow()
      await load()
    }
    // As a community's page: checked as it comes into view, and read again as a newer pack lands.
    .readsPacks(["communities", "community-reference"]) { await load() }
  }

  /// Every gathering among its places in one section, the soonest to meet first (`soonest`, as a
  /// community's page orders its own, then across the places), each with the chip saying how long
  /// until it meets, its name, when it falls with its times, and the place that holds it, the way
  /// to that place's page, where the rest of it is: the site's Upcoming gatherings.
  @ViewBuilder
  private func gatherings(_ members: [Community]) -> some View {
    let held = Self.held(members, clocks: clocks)
    if !held.isEmpty {
      section(String(localized: "Upcoming gatherings")) {
        // An agenda: a day's name, then the gatherings that next meet on it as rows on one card,
        // as the site's vicinity page sets them; those with none ahead close it under Later.
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          ForEach(Array(Self.days(held, clocks: clocks).enumerated()), id: \.offset) { _, day in
            VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
              // How long until the day's first gathering, once over the day rather than on each
              // row: "In", since each row says how often.
              if let first = day.held.first, let next = first.next {
                UntilChip(starts: next, zone: clocks[first.place.id] ?? .current, repeats: false)
              }
              Text(day.title)
                .role(WSTokens.Role.heading)
                .foregroundStyle(WSTokens.Color.ink1)
                .accessibilityAddTraits(.isHeader)
              VStack(spacing: 0) {
                ForEach(Array(day.held.enumerated()), id: \.offset) { index, item in
                  if index > 0 {
                    Rectangle()
                      .fill(WSTokens.Color.hairline1)
                      .frame(height: WSTokens.hairline)
                      .padding(.leading, WSTokens.Space.md)
                  }
                  agendaRow(item)
                }
              }
              .solidSurface()
            }
          }
        }
      }
    }
  }

  /// A gathering on the agenda: its name, the place that holds it and how often beneath, its times
  /// at the trailing end; the row the way to the place's page, where the rest of it is.
  private func agendaRow(_ item: Held) -> some View {
    Button { router.show(.community(item.place.id)) } label: {
      HStack(spacing: WSTokens.Space.sm) {
        VStack(alignment: .leading, spacing: 2) {
          Text(item.group[0].title)
            .role(WSTokens.Role.label)
            .foregroundStyle(WSTokens.Color.ink1)
          Text("\(item.place.city) · \(item.group[0].schedule())")
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink3)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        Text(Community.Meetup.listed(item.group.map(\.times)))
          .role(WSTokens.Role.subhead)
          .monospacedDigit()
          .foregroundStyle(WSTokens.Color.ink2)
          .multilineTextAlignment(.trailing)
        Image(systemName: "chevron.right")
          .imageScale(.small)
          .foregroundStyle(WSTokens.Color.ink3)
          .accessibilityHidden(true)
      }
      .padding(.horizontal, WSTokens.Space.md)
      .padding(.vertical, WSTokens.Space.sm)
      .frame(minHeight: WSTokens.Space.hit)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .combine)
  }

  /// The gatherings in their order, a run of them for each day they next meet in their place's
  /// clock, named Today, Tomorrow or by date; those with no meeting ahead last, under Later.
  private static func days(_ held: [Held], clocks: [String: TimeZone]) -> [(title: String, held: [Held])] {
    var out: [(key: Date?, title: String, held: [Held])] = []
    for item in held {
      var calendar = Calendar(identifier: .gregorian)
      if let zone = clocks[item.place.id] { calendar.timeZone = zone }
      let key = item.next.map { calendar.startOfDay(for: $0) }
      if let last = out.last, last.key == key {
        out[out.count - 1].held.append(item)
        continue
      }
      let title: String
      if let next = item.next {
        if calendar.isDateInToday(next) { title = String(localized: "Today") }
        else if calendar.isDateInTomorrow(next) { title = String(localized: "Tomorrow") }
        else {
          var style = Date.FormatStyle.dateTime.weekday(.wide).month(.wide).day()
          style.timeZone = calendar.timeZone
          title = next.formatted(style)
        }
      } else {
        title = String(localized: "Later")
      }
      out.append((key: key, title: title, held: [item]))
    }
    return out.map { (title: $0.title, held: $0.held) }
  }

  /// One of its places' gatherings, with the place that holds it and when it next meets.
  typealias Held = (place: Community, group: [Community.Meetup], next: Date?)

  /// Every place's gatherings together, the soonest to meet first across them (`soonest` within
  /// each), then those with none ahead, place by place.
  private static func held(_ members: [Community], clocks: [String: TimeZone]) -> [Held] {
    var all: [Held] = []
    for c in members {
      for item in CommunityPage.soonest(Community.Meetup.groups(c.gatherings), zone: clocks[c.id], place: c.sunPlace) {
        all.append((place: c, group: item.group, next: item.next))
      }
    }
    let ordered: [(offset: Int, element: Held)] = Array(all.enumerated())
    return ordered.sorted { a, b in
      switch (a.element.next, b.element.next) {
      case let (x?, y?): return x != y ? x < y : a.offset < b.offset
      case (.some, nil): return true
      case (nil, .some): return false
      case (nil, nil): return a.offset < b.offset
      }
    }.map(\.element)
  }

  /// Everyone to reach in any of its places, each once, set as a community's page sets its people:
  /// the person's glyph, the name, where under it (the places they answer for), the ways beneath.
  @ViewBuilder
  private func contacts() -> some View {
    if !people.isEmpty {
      section(String(localized: "Contact persons")) {
        VStack(alignment: .leading, spacing: 0) {
          ForEach(Array(people.enumerated()), id: \.element.contact.id) { index, person in
            HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
              Image(systemName: "person")
                .font(.system(size: WSTokens.Icon.md))
                .foregroundStyle(WSTokens.Color.ink3)
                .frame(width: WSTokens.Icon.lg, alignment: .leading)
                .accessibilityHidden(true)
              VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
                Text(person.contact.shortName ?? "").role(WSTokens.Role.lead).foregroundStyle(WSTokens.Color.ink1)
                Text(Community.Meetup.listed(person.places)).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
                ReachRows(contact: person.contact, named: false)
              }
              .frame(maxWidth: .infinity, alignment: .leading)
            }
            .modifier(Branch(last: index == people.count - 1))
          }
        }
      }
    }
  }

  /// Help with these listings: each place by its city, then Request to manage and Suggest a change
  /// for it, or the seal and Edit for one the reader keeps, as a community's own Help has them
  /// (`HelpRows`, each place's standing read by `CommunityEditing`, without its pencil in the bar).
  private func help(_ members: [Community]) -> some View {
    section(String(localized: "Help with these listings")) {
      VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
        ForEach(members) { c in
          VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
            Text(c.city).role(WSTokens.Role.body, weight: .medium).foregroundStyle(WSTokens.Color.ink1)
            HelpRows()
          }
          // After an edit, that place read again from the database itself: the pack is kept a
          // minute or two at the site, and the old values read back from it looked unsaved.
          .modifier(CommunityEditing(id: c.id, community: c, reload: { await refresh(c.id) }, bar: false))
        }
      }
    }
  }

  /// A section under a hairline, its title folding it (`FoldTitle`).
  private func section<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
    let open = opened.contains(title)
    return VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
      Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline)
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        FoldTitle(title: title, open: open) {
          withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) {
            if open { opened.remove(title) } else { opened.insert(title) }
          }
        }
        if open { content() }
      }
    }
    .padding(.top, WSTokens.Space.sm)
  }

  /// Everyone to reach in the places, as the public reads them (`Backend.reader`), in each place's
  /// order, then once each with the places they answer for.
  private func readPeople(_ members: [Community]) async {
    struct Row: Decodable {
      let communityID: String
      let contacts: Contact?
      enum CodingKeys: String, CodingKey {
        case contacts
        case communityID = "community_id"
      }
    }
    let rows: [Row] = (try? await Backend.reader.from("community_contacts")
      .select("community_id, position, contacts(id, short_name, phone, email, instagram, discord)")
      .in("community_id", values: members.map(\.id))
      .order("position").order("contact_id").execute().value) ?? []
    var kept: [(contact: Contact, places: [String])] = []
    for c in members {
      for row in rows where row.communityID == c.id {
        guard let contact = row.contacts, contact.reachable else { continue }
        if let i = kept.firstIndex(where: { $0.contact.id == contact.id }) {
          kept[i].places.append(c.city)
        } else {
          kept.append((contact, [c.city]))
        }
      }
    }
    people = kept
  }

  /// One place read again from the database rather than the pack, replacing it in the page.
  private func refresh(_ id: String) async {
    guard var members = places.value, let fresh = try? await Community.one(id),
          let at = members.firstIndex(where: { $0.id == id }) else { return }
    members[at] = fresh
    places = .loaded(members)
  }

  private func load() async {
    if places.value == nil { places = .loading }
    do {
      let all = try await Community.published()
      let members = Community.members(of: id, in: all)
      if members.isEmpty {
        places = .failed(String(localized: "There is no such community."))
      } else {
        nearby = Community.alsoNear(members, in: all)
        places = .loaded(members)
        await readPeople(members)
        for c in members { clocks[c.id] = await c.clock() }
      }
    } catch {
      if places.value == nil { places = .failed(error.loadMessage) }
    }
  }
}
