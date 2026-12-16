import MapKit
import Supabase
import SwiftUI
import WSTokens

/// One community, as the site's page heads it: its picture with its city and where it is over it
/// (`CommunityCard`, the plain card where it has no picture); a few words; each gathering by its name with its tags, then when and where,
/// each led by its glyph, the place with its ways to reach it; the other places it gathers; the
/// people to reach, each a block as a gathering's details are; and its groups online. The site's
/// community page is the illustration (`apps/web/app/communities/[id]/page.tsx`).
struct CommunityPage: View {
  /// The id the page was opened by: the community's own, or one of its other ids from an old link.
  let id: String
  /// The community's own id, once the page was opened by another of its ids (`Community.own`).
  @State private var own: String?
  /// The id everything on the page names the community by.
  private var key: String { own ?? id }
  @Environment(Session.self) private var session
  @Environment(Router.self) private var router
  @Environment(\.dismiss) private var dismiss
  @Environment(\.pageMargin) private var margin
  @State private var page: Loadable<Page> = .idle
  /// The sections folded away by their title's chevron, by title: Prayer times starts folded, as
  /// Help with this listing does, so the listing itself leads the page.
  @State private var folded: Set<String> = [String(localized: "Prayer times")]
  /// The community's clock, for when each gathering next meets (`Community.clock`).
  @State private var clock: TimeZone?

  struct Page {
    let community: Community
    let locations: [Community.Location]
    let contacts: [Contact]
    let online: [OnlineCommunity]
    /// The other communities within a drive, nearest first, for the row at the foot.
    let nearby: [Community]
  }

  var body: some View {
    LoadState(state: page, retry: load) { page in
      let c = page.community
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.xl) {
          CommunityCard(community: c, heading: true)
            .accessibilityAddTraits(.isHeader)
            .pageMargins()
          VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
            if !c.description.isEmpty {
              Text(c.description).role(WSTokens.Role.lead).foregroundStyle(WSTokens.Color.ink1)
            }
            let people = page.contacts.filter(\.reachable)
            gatherings(c, contacts: people, others: page.locations.filter { place in !c.gatherings.contains { $0.locations?.id == place.id } })
            if !people.isEmpty {
              // Set apart from the gatherings as one gathering is from the next, each person a
              // block as a gathering's details are: the glyph, the name, the ways beneath.
              Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline)
              section("Contact persons", folds: true) {
                VStack(alignment: .leading, spacing: 0) {
                  ForEach(Array(people.enumerated()), id: \.element.id) { index, person in
                    block("person", lines: [person.shortName ?? ""]) {
                      ReachRows(contact: person, named: false)
                    }
                    .modifier(Branch(last: index == people.count - 1))
                  }
                }
              }
            }
            if !page.online.isEmpty {
              // Set apart by a hairline, as each section after the gatherings is.
              Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline)
              section(String(localized: "Online"), folds: true) {
                ForEach(page.online) { group in
                  Button { router.show(.onlineGroup(group)) } label: { OnlineRow(group: group) }
                    .buttonStyle(.plain)
                }
              }
            }
            // The day's prayer times where it gathers, a section of its own on its own clock,
            // set apart by a hairline as one gathering is from the next, above the footnote.
            if let latitude = c.latitude, let longitude = c.longitude {
              Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline)
              section(String(localized: "Prayer times"), folds: true) {
                CommunityPrayers(place: c.titled, latitude: latitude, longitude: longitude, zone: c.timeZone)
              }
            }
            // The ways to help with the listing, or for its keeper that it is theirs, above the
            // footnote as the site has them.
            CommunityHelp()
            // The other communities within a drive, then the rest of its country, nearest first
            // (`Community.alsoNear`), as the room's cards, in a row that scrolls
            // sideways to the screen's edges; open, unlike the sections above it, since it is
            // the way on from this page.
            if !page.nearby.isEmpty {
              Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline)
              section(String(localized: "Also nearby"), folds: true) {
                Shelf(size: .cards) {
                  ForEach(page.nearby) { other in
                    Button { router.show(.community(other.id)) } label: {
                      CommunityCard(community: other, yours: other.id == session.profile?.communityID)
                    }
                    .cardLink()
                    .shelfItem(.cards)
                  }
                }
                .padding(.horizontal, -margin)
              }
            }
            CommunitiesNotice(scope: .listing, disclaimer: c.showsDisclaimer)
          }
          // An address, a time or a name is held to copy, as on the site.
          .textSelection(.enabled)
          .pageMargins()
        }
        .padding(.bottom, WSTokens.Space.xl)
      }
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
    .navigationTitle(page.value?.community.city ?? "")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .topBarTrailing) {
        ShareLink(item: AppConfig.siteURL.appending(path: "communities/\(key)"))
      }
      // Whether it is the reader's own, in the bar where it had been a section.
      ToolbarItem(placement: .topBarTrailing) { CommunityYours(id: key) }
    }
    .modifier(CommunityEditing(id: key, community: page.value?.community, reload: { await read(fresh: true) }))
    // Read each time the page is shown, not only the first: the contact persons are read online
    // (they are not in the communities pack), so a name changed on the site shows on return.
    .task { await load() }
    .task(id: page.value?.community.id) { clock = await page.value?.community.clock() }
    .refreshable {
      await Packs.refreshNow()
      await load()
    }
    // A check each time the page comes into view, and a newer communities pack read again as it
    // lands, so an edit on the site shows without a pull.
    .readsPacks(["communities", "community-reference"]) { await load() }
  }

  /// The gatherings in one section under Gatherings, the soonest to meet first, each with its
  /// name ("Friday prayer") a step under the section's title, its tags, then when and where
  /// (`details`), so a community that gathers at noon at one place and at one at another shows
  /// both, and Contact persons after it never reads as one more gathering; without any, as the
  /// site says it: the people below where there are any, else the way to write to us.
  @ViewBuilder
  private func gatherings(_ c: Community, contacts: [Contact], others: [Community.Location]) -> some View {
    let all = c.gatherings
    if all.isEmpty, !others.isEmpty {
      // A place and no gathering yet: the place is the section, hung from its title as a
      // gathering's details are, one given as its area saying so as it does under a gathering,
      // and a quiet line beneath says no times are listed and where to ask, as the site sets it.
      // No line where every place is given as its area: each has already said where to ask.
      section(String(localized: "Where we gather"), folds: true) {
        VStack(alignment: .leading, spacing: 0) {
          ForEach(Array(others.enumerated()), id: \.element.id) { index, place in
            placeRows(place).modifier(Branch(last: index == others.count - 1))
          }
        }
        if !others.allSatisfy({ $0.approximate == true }) {
          noTimes(city: c.city, people: !contacts.isEmpty)
            .padding(.top, WSTokens.Space.lg)
        }
      }
    } else if all.isEmpty {
      section(String(localized: "When we gather")) {
        if !contacts.isEmpty {
          Text("Reach out to the people below for this week's gathering.")
            .role(WSTokens.Role.body).foregroundStyle(WSTokens.Color.ink1)
        } else {
          writeToUs(city: c.city)
        }
        ForEach(others) { place in placeRows(place) }
      }
    } else {
      let set = Self.soonest(Community.Meetup.groups(all), zone: clock, place: c.sunPlace)
      section(String(localized: "Gatherings"), folds: true) {
        // Each gathering hung from the title on the page's tree (`Branch`), its tick meeting the
        // name, its own details on a tree of their own within.
        VStack(alignment: .leading, spacing: 0) {
          ForEach(Array(set.enumerated()), id: \.offset) { index, item in
            // The other places it gathers follow the last gathering, with no heading of their
            // own: "Where we gather" under the gatherings read as one title twice.
            gathering(item.group, next: item.next, others: index == set.count - 1 ? others : [])
              // Gatherings a section's step apart, the trunk running on through it.
              .padding(.bottom, index == set.count - 1 ? 0 : WSTokens.Space.sm)
              .modifier(Branch(last: index == set.count - 1, role: WSTokens.Role.heading))
          }
        }
      }
    }
  }

  /// A gathering within Gatherings: its name in the heading's size, a step under the section's
  /// title, one row of chips under it, how long until it meets (`untilWords`) and then its tags,
  /// then when and where.
  private func gathering(_ group: [Community.Meetup], next: Date?, others: [Community.Location]) -> some View {
    let tags = Self.tags(of: group)
    return VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        Text(group[0].title)
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
          .accessibilityAddTraits(.isHeader)
        // One row of chips under the name, how long until it meets and then its tags, as the site
        // sets them.
        if next != nil || !tags.isEmpty {
          FlowLayout(spacing: WSTokens.Space.xs, lineSpacing: WSTokens.Space.xs) {
            if let next, let clock { UntilChip(starts: next, zone: clock, repeats: group[0].repeats != .once) }
            ForEach(tags, id: \.self) { tag in TagPill(tag: tag) }
          }
          .accessibilityElement(children: .combine)
        }
      }
      details(group, next: next, others: others)
    }
  }

  /// The gatherings, each with when it next starts on the community's clock (the soonest of its
  /// sittings, `bySoonest` on the site), the soonest first, whatever order they were entered in.
  /// One on a single date is gone once it is over, where the read keeps it to the end of its day;
  /// the rest with none ahead, or with no clock to count by, follow in the order they came.
  /// `place` is where a start by the sun is read.
  static func soonest(
    _ groups: [[Community.Meetup]], zone timeZone: TimeZone?, place: Community.Meetup.SunPlace? = nil
  ) -> [(group: [Community.Meetup], next: Date?)] {
    let now = Date.now
    let dated = groups.map { group in
      (group: group, next: timeZone.flatMap { tz in group.compactMap { $0.next(zone: tz, now: now, place: place)?.starts }.min() })
    }.filter { $0.next != nil || timeZone == nil || $0.group.first?.repeats != .once }
    return dated.enumerated().sorted { a, b in
      switch (a.element.next, b.element.next) {
      case let (x?, y?): x != y ? x < y : a.offset < b.offset
      case (.some, nil): true
      case (nil, .some): false
      case (nil, nil): a.offset < b.offset
      }
    }.map(\.element)
  }

  /// One name's gatherings, as the site sets them: when, the schedule with every time and the
  /// gatherings' notes; then where, a block for each place, with its own times where they are
  /// held at more than one; then the community's other places, if these close its gatherings.
  /// They sit straight under the gathering's name, a short step apart, with no tree of their own:
  /// the gathering already hangs on the section's.
  ///
  /// One that starts by the sun says so ("1 hour before sunrise") and, under it, the time that
  /// comes to on the day it next meets ("5:21 AM today"). One that meets online names the clock
  /// its times are on, since its readers are on others, then its next start on the phone's own
  /// clock where that differs, in brackets against the line it restates, and closes with where
  /// it meets online: the link's host and Join.
  private func details(_ group: [Community.Meetup], next: Date?, others: [Community.Location]) -> some View {
    let places = group.compactMap(\.locations).reduce(into: [Community.Location]()) { kept, place in
      if !kept.contains(where: { $0.id == place.id }) { kept.append(place) }
    }
    let several = places.count > 1 || (places.count == 1 && group.contains { $0.locations == nil })
    let links = group.compactMap(\.link).reduce(into: [URL]()) { kept, link in
      if !kept.contains(link) { kept.append(link) }
    }
    let bySun = group.contains { $0.sun != nil }
    let times = Community.Meetup.listed(group.map(\.times))
    // The clock's name only for a gathering online, as a reader anywhere knows it.
    let clockName = links.isEmpty ? nil : clock.map { Self.zoneWords($0) }
    let sunClock = bySun ? Self.sunClock(next, in: clock, named: clockName) : nil
    let when = clockName.flatMap { sunClock == nil ? "\(times), \($0)" : nil } ?? times
    return VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      block("calendar", lines: [group[0].schedule(), when]) {
        if let sunClock {
          Text(sunClock).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2).monospacedDigit()
        }
        if !links.isEmpty, let next, let clock, clock.secondsFromGMT(for: next) != TimeZone.current.secondsFromGMT(for: next) {
          Text("(\(Clock.time(next)) your time)")
            .role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2).monospacedDigit()
            // Against the line above, giving up the step the block keeps between what it holds.
            .padding(.top, -WSTokens.Space.xs)
        }
        notes(group.map(\.notes))
      }
      ForEach(places, id: \.id) { place in
        placeRows(place, times: several ? Community.Meetup.listed(group.filter { $0.locations?.id == place.id }.map(\.times)) : nil)
      }
      // Where it meets online, under the globe: the link's host, and the way in.
      ForEach(links, id: \.self) { link in
        let host = Self.shown(link.host() ?? link.absoluteString)
        block("globe", lines: [String(localized: "Online"), host]) {
          Link(destination: link) {
            HStack(spacing: WSTokens.Space.xs) {
              Text("Join")
              Image(systemName: "arrow.up.right").imageScale(.small)
            }
          }
          .glassAction(size: .small)
          .accessibilityLabel(Text("Join online, \(host)"))
          .padding(.top, WSTokens.Space.xs)
        }
      }
      ForEach(others, id: \.id) { place in placeRows(place) }
    }
  }

  /// A zone as a reader anywhere knows it, "India Standard Time", "Pacific Time" (`zoneWords` on
  /// the site); its own id where the phone names none.
  private static func zoneWords(_ zone: TimeZone) -> String {
    zone.localizedName(for: .generic, locale: .current) ?? zone.identifier
  }

  /// The time a start by the sun comes to on the day it next meets, on the community's clock:
  /// "5:21 AM today", "5:22 AM tomorrow", else with its date, and with the clock's name for a
  /// gathering online. Nil without a next start or a clock to say it on.
  private static func sunClock(_ next: Date?, in zone: TimeZone?, named: String?) -> String? {
    guard let next, let zone else { return nil }
    let time = Clock.time(next, in: zone)
    let day = CalendarDay.at(next, in: zone)
    let today = CalendarDay.at(.now, in: zone)
    let words = if day == today {
      String(localized: "\(time) today")
    } else if day == CalendarDay.adding(1, to: today) {
      String(localized: "\(time) tomorrow")
    } else {
      String(localized: "\(time) on \(CalendarDay.label(day))")
    }
    return named.map { "\(words), \($0)" } ?? words
  }

  /// The tags of any of a group's gatherings, each once, in the order they come.
  private static func tags(of group: [Community.Meetup]) -> [String] {
    group.flatMap(\.tags).reduce(into: [String]()) { kept, tag in
      if !kept.contains(where: { $0.caseInsensitiveCompare(tag) == .orderedSame }) { kept.append(tag) }
    }
  }

  /// A block of a gathering: its glyph in a narrow leading column, level with the first line, and
  /// beside it its lines in the lead's size, a step under the gathering's name, the first in the
  /// first ink and the rest in the second, then what more it holds. Nothing stands behind it: the gathering's section holds it.
  private func block<More: View>(_ symbol: String, lines: [String], @ViewBuilder more: () -> More) -> some View {
    let shown = lines.filter { !$0.isEmpty }
    return HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
      Image(systemName: symbol)
        .font(.system(size: WSTokens.Icon.md))
        .foregroundStyle(WSTokens.Color.ink3)
        // At the column's leading edge, so the tree's branch stops as short of the glyph as it
        // does of a prayer's name or the seal; centered, it stood a few points further off.
        .frame(width: WSTokens.Icon.lg, alignment: .leading)
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        // The first line in the first ink, the rest in the second: "Every Friday" over its times,
        // a street over its city and country. Each line its own text, so those after the first
        // sit close under it at the face's own spacing, as one address, as the site sets them;
        // joined, the role's full line held them apart.
        if !shown.isEmpty {
          VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(shown.enumerated()), id: \.offset) { index, line in
              // At the face's own spacing where a line wraps ("Every other Sunday from November
              // 29"): set before the role, so it stands over the role's added line.
              Text(line)
                .lineSpacing(0)
                .role(WSTokens.Role.lead)
                .foregroundStyle(index == 0 ? WSTokens.Color.ink1 : WSTokens.Color.ink2)
                .monospacedDigit()
                .fixedSize(horizontal: false, vertical: true)
            }
          }
        }
        more()
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  /// The notes a gathering's row keeps, each as a line in the second ink.
  @ViewBuilder
  private func notes(_ all: [String]) -> some View {
    ForEach(Array(all.filter { !$0.isEmpty }.enumerated()), id: \.offset) { _, note in
      Text(note).role(WSTokens.Role.body).foregroundStyle(WSTokens.Color.ink2)
    }
  }

  /// The note under a place that is listed with no gathering yet (`PLACE_ONLY` on the site), the
  /// compact empty state a place given as its area has: no times are listed, and the people below to ask where there are any, else the place itself or
  /// us, the address the link, the mail's subject naming the city.
  private func noTimes(city: String, people: Bool) -> some View {
    let words: AttributedString
    if people {
      words = AttributedString(localized: "No times are listed yet. Reach out to the people below for this week's gathering.")
    } else {
      var parts = URLComponents()
      parts.scheme = "mailto"
      parts.path = AppConfig.contactEmail
      parts.queryItems = [.init(name: "subject", value: String(localized: "Put me in touch with the community in \(city)"))]
      var address = AttributedString(AppConfig.contactEmail)
      address.link = parts.url
      words = AttributedString(localized: "No times are listed yet. Ask the place when it meets, or write to us at ") + address
        + AttributedString(".")
    }
    return EmptyState(attributed: words, compact: true)
  }

  /// The note under a place given only as its area (`AREA_ONLY` on the site), a compact empty state so it
  /// is read before the area is taken for the door: the people below to ask for the exact
  /// address, else us, the address the link, the mail's subject naming the city.
  private func areaOnly(city: String, people: Bool) -> some View {
    let words: AttributedString
    if people {
      words = AttributedString(localized: "The general area. Ask the people below for the exact address.")
    } else {
      var parts = URLComponents()
      parts.scheme = "mailto"
      parts.path = AppConfig.contactEmail
      parts.queryItems = [.init(name: "subject", value: String(localized: "Put me in touch with the community in \(city)"))]
      var address = AttributedString(AppConfig.contactEmail)
      address.link = parts.url
      words = AttributedString(localized: "The general area. Write to us at ") + address
        + AttributedString(localized: " for the exact address.")
    }
    return EmptyState(attributed: words, compact: true)
  }

  /// The way to write to us where a community lists no gathering and no one to reach, as the
  /// site says it (`NO_GATHERING` in `apps/web/content/communities.ts`): the address in the line
  /// is the link, shown as text so it can be copied without a mail app, and the mail's subject
  /// names the community's city, so the request says where it is from.
  private func writeToUs(city: String) -> some View {
    var parts = URLComponents()
    parts.scheme = "mailto"
    parts.path = AppConfig.contactEmail
    parts.queryItems = [.init(name: "subject", value: String(localized: "Put me in touch with the community in \(city)"))]
    var address = AttributedString(AppConfig.contactEmail)
    address.link = parts.url
    let words = AttributedString(localized: "No gathering is listed yet. Write to us at ") + address
      + AttributedString(localized: " and we will put you in touch.")
    return Text(words)
      .role(WSTokens.Role.body)
      .foregroundStyle(WSTokens.Color.ink2)
      .linkInk()
  }

  /// A place it gathers, as where: its address line by line as a postal address reads, then the
  /// times held there where a gathering has several places, its notes ("Room B3, upstairs."),
  /// Address, which opens one menu of the two ways into maps, Apple's and Google's, and Copy
  /// address, as the site's `MapLinks` offers them, then its ways to reach it, buttons in the same row.
  @ViewBuilder
  private func placeRows(_ place: Community.Location, times: String? = nil) -> some View {
    if place.approximate == true {
      areaRows(place, times: times)
    } else {
      exactRows(place, times: times)
    }
  }

  /// A place given only as its area, a city or a postal code (`approximate`), as the site sets it:
  /// the area alone, the country left to the page's place, with the arrow into maps beside it
  /// (the same menu as Address), so a reader can see where the area is; its times under it as
  /// When sets them; then that it is the general area and where to ask for the exact address
  /// (`AREA_ONLY`), in place of Address and Copy address, which would offer the area as the door.
  private func areaRows(_ place: Community.Location, times: String?) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
      Image(systemName: "mappin.and.ellipse")
        .font(.system(size: WSTokens.Icon.md))
        .foregroundStyle(WSTokens.Color.ink3)
        .frame(width: WSTokens.Icon.lg, alignment: .leading)
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        VStack(alignment: .leading, spacing: 0) {
          // The arrow centered on the area's line.
          HStack(spacing: WSTokens.Space.xs) {
            Text(place.addressLines.first ?? place.title)
              .role(WSTokens.Role.lead)
              .foregroundStyle(WSTokens.Color.ink1)
            if let at = place.coordinate {
              MapsButton(title: place.title, at: at, google: Self.google(place, at: at), arrowOnly: true)
            }
          }
          if let times {
            Text(times)
              .role(WSTokens.Role.lead)
              .foregroundStyle(WSTokens.Color.ink2)
              .monospacedDigit()
          }
        }
        areaOnly(city: page.value?.community.city ?? "", people: page.value?.contacts.contains(where: \.reachable) ?? false)
        if let notes = place.notes, !notes.isEmpty {
          Text(notes).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
        }
        if place.reachable {
          FlowLayout(spacing: WSTokens.Space.xs, lineSpacing: WSTokens.Space.xs) { ways(place) }
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  /// A place with its address: the street as the lead and the rest of the address on one line
  /// under it, its times and notes, then one row of small glass buttons, Address first (the maps
  /// and the copy in one menu) and then its ways to reach it, as the site sets them.
  private func exactRows(_ place: Community.Location, times: String?) -> some View {
    let lines = place.addressLines
    let address = place.address.trimmingCharacters(in: .whitespacesAndNewlines)
    return block("mappin.and.ellipse", lines: lines.isEmpty ? [place.title] : [lines[0], lines.dropFirst().joined(separator: ", ")]) {
      if let times {
        Text(times).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
      }
      if let notes = place.notes, !notes.isEmpty {
        Text(notes).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
      }
      if place.coordinate != nil || !address.isEmpty || place.reachable {
        // Wrapped as a sheet's actions wrap, so the buttons never run off a narrow phone.
        FlowLayout(spacing: WSTokens.Space.xs, lineSpacing: WSTokens.Space.xs) {
          if place.coordinate != nil || !address.isEmpty {
            MapsButton(
              title: place.title,
              at: place.coordinate,
              google: place.coordinate.flatMap { Self.google(place, at: $0) },
              address: address
            )
          }
          ways(place)
        }
        .padding(.top, WSTokens.Space.xs)
      }
    }
  }

  /// The place's ways to reach it as small glass buttons (`PlaceWays` on the site): Website, which
  /// leaves for the browser, Call (a place answers a call where a person is texted), Email and
  /// Instagram. Each names its way, and says its number or address to VoiceOver.
  @ViewBuilder
  private func ways(_ place: Community.Location) -> some View {
    if let website = place.website, !website.isEmpty, let url = URL(string: website) {
      Link(destination: url) {
        Label {
          HStack(spacing: WSTokens.Space.xs) {
            Text("Website")
            Image(systemName: "arrow.up.right").imageScale(.small)
          }
        } icon: { Image(systemName: "globe") }
      }
      .glassAction(size: .small)
      .accessibilityLabel(Text("Website, \(Self.shown(website))"))
    }
    if let phone = place.phone, !phone.isEmpty, let url = URL(string: "tel:\(phone.filter { $0 == "+" || $0.isNumber })") {
      Link(destination: url) { Label("Call", systemImage: "phone") }
        .glassAction(size: .small)
        .accessibilityLabel(Text("Call \(PhoneNumber.shown(phone))"))
    }
    if let email = place.email, !email.isEmpty, let url = URL(string: "mailto:\(email)") {
      Link(destination: url) { Label("Email", systemImage: "envelope") }
        .glassAction(size: .small)
        .accessibilityLabel(Text("Email \(email)"))
    }
    if let instagram = place.instagram, !instagram.isEmpty {
      let handle = instagram.hasPrefix("@") ? String(instagram.dropFirst()) : instagram
      if let url = URL(string: "https://instagram.com/\(handle)") {
        Link(destination: url) {
          Label {
            HStack(spacing: WSTokens.Space.xs) {
              Text("Instagram")
              Image(systemName: "arrow.up.right").imageScale(.small)
            }
          } icon: { Image(systemName: "camera") }
        }
        .glassAction(size: .small)
        .accessibilityLabel(Text("Instagram, @\(handle)"))
      }
    }
  }

  /// A site's address as a reader says it: without its scheme, its www or a closing slash.
  static func shown(_ website: String) -> String {
    var text = website
    for prefix in ["https://", "http://", "www."] where text.lowercased().hasPrefix(prefix) {
      text = String(text.dropFirst(prefix.count))
    }
    return text.hasSuffix("/") ? String(text.dropLast()) : text
  }

  /// A section of the page under its title, then its content; one that `folds` carries the accent
  /// chevron right after its title, as the site's community page has it: down while open, across
  /// while folded away.
  private func section<Content: View>(_ title: String, folds: Bool = false, @ViewBuilder content: () -> Content) -> some View {
    let open = !folds || !folded.contains(title)
    return VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      if folds {
        foldTitle(title, open: open)
      } else {
        Text(title).role(WSTokens.Role.title).foregroundStyle(WSTokens.Color.ink1).accessibilityAddTraits(.isHeader)
      }
      if open { content() }
    }
  }

  /// A section's title that folds it (`FoldTitle`).
  private func foldTitle(_ title: String, open: Bool) -> some View {
    FoldTitle(title: title, open: open) {
      withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) {
        if open { folded.insert(title) } else { folded.remove(title) }
      }
    }
  }

  /// The place in Google Maps, by its id where Google gave one, else its coordinates: the app
  /// where it is installed, the site where not (`googleMapsUrl` on the site).
  static func google(_ place: Community.Location, at: CLLocationCoordinate2D) -> URL? {
    var parts = URLComponents(string: "https://www.google.com/maps/search/")
    parts?.queryItems = [.init(name: "api", value: "1"), .init(name: "query", value: "\(at.latitude),\(at.longitude)")]
    if let id = place.placeId, !id.isEmpty { parts?.queryItems?.append(.init(name: "query_place_id", value: id)) }
    return parts?.url
  }

  private func load() async { await read(fresh: false) }

  /// The page as the pack holds it, or `fresh` from the database itself, as after the editor
  /// closes: the pack is kept a minute or two at the site and the edge, and an edit read back
  /// from it showed the old values, as if the save had failed.
  private func read(fresh: Bool) async {
    if page.value == nil { page = .loading }
    do {
      struct PersonRow: Decodable { let contacts: Contact? }
      // An id the community had before, or answers to besides its own, opens it as its own does.
      let id = await Community.own(key)
      if id != self.id { own = id }
      async let found = Self.community(id, fresh: fresh)
      async let places = Self.places(id, fresh: fresh)
      // As the public reads them (`Backend.reader`): a member's own role reads no contact. In the
      // order the dashboard sets, then as they were added, as the site lists them.
      async let people: [PersonRow] = Backend.reader.from("community_contacts")
        .select("position, contacts(id, short_name, phone, email, instagram, discord)")
        .eq("community_id", value: id).order("position").order("contact_id").execute().value
      async let groups = OnlineCommunity.published()
      async let all = Community.published()
      guard let community = try await found else {
        // Turned off in the editor: it has no public page now, so the way back is taken rather
        // than leaving the contributor on a page that says it does not exist.
        if fresh, page.value != nil {
          dismiss()
          return
        }
        page = .failed(String(localized: "There is no such community."))
        return
      }
      let others = ((try? await all) ?? []).filter { $0.id != id }
      page = .loaded(Page(
        community: community,
        locations: (try? await places) ?? [],
        contacts: (try? await people.compactMap(\.contacts)) ?? [],
        online: ((try? await groups) ?? []).filter { $0.communityId == id },
        nearby: Community.alsoNear(community, in: others)
      ))
    } catch {
      if page.value == nil { page = .failed(error.loadMessage) }
    }
  }

  /// The community as the public reads it: from the database where `fresh`, else from the
  /// phone's copy of the pack where it is held. Nil where it is not published.
  private static func community(_ id: String, fresh: Bool) async throws -> Community? {
    if fresh { return try await Community.one(id) }
    return try await Community.published().first { $0.id == id }
  }

  /// The places a community gathers, in its order: from the phone's copy of the `communities`
  /// pack where it is held and not `fresh`, else the network.
  private static func places(_ id: String, fresh: Bool) async throws -> [Community.Location] {
    if !fresh, let held = await ContentDatabase.local("communities", {
      try await $0.decode(Community.Location.self, table: "locations", """
        select l.* from community_locations c join locations l on l.id = c.location_id
        where c.community_id = ? order by c.position
        """, [.text(id)])
    }) { return held }
    struct PlaceRow: Decodable { let locations: Community.Location? }
    let rows: [PlaceRow] = try await Backend.client.from("community_locations")
      .select("position, locations(\(Community.Location.columns))")
      .eq("community_id", value: id).order("position").execute().value
    return rows.compactMap(\.locations)
  }
}

/// The way into editing a community from its page's bar, for anyone with an account: Edit for
/// someone who keeps it (by a grant of it, of its area or of every community, or as a developer),
/// which raises the editor; Request to manage for one who does not, which asks for this one
/// community with an optional note, offering Suggest a change as the lighter way; once asked,
/// Requested, a menu holding Withdraw request, while that waits for a developer. Signed out,
/// Request to manage asks them to sign in. It is read each time the page opens, so an approval shows as Edit on the next
/// visit, and again when the community, the account or its role changes: a page opened from a
/// link at launch has its community before the profile arrives, and a sign-out takes Edit away. A
/// modifier of its own so the page's body stays one the compiler reads quickly.
struct CommunityEditing: ViewModifier {
  let id: String
  let community: Community?
  let reload: () async -> Void
  /// The pencil in the bar; off where one page holds several communities' help (a vicinity's).
  var bar = true
  @Environment(Session.self) private var session
  /// Nil until read, or where it could not be read: nothing is offered.
  @State private var standing: Contribute.Standing?
  @State private var editing = false
  @State private var asking = false
  /// Why someone signed out is asked to sign in, while the sheet that asks is up.
  @State private var signInFor: String?
  @State private var withdrawing = false
  @State private var suggesting = false
  /// Suggest a change was chosen in the request's note: it opens once the request's sheet is down.
  @State private var suggestNext = false
  @State private var suggested = false
  @State private var refused: String?

  func body(content: Content) -> some View {
    content
      .environment(\.communityHelp, standing.map { standing in
        CommunityHelp.Ways(
          standing: standing, city: community?.city ?? "", suggested: suggested,
          edit: { editing = true }, ask: { asking = true }, signIn: { signInFor = $0 },
          suggest: {
            if standing == .outside {
              signInFor = String(localized: "Sign in to suggest a change to \(community?.city ?? "").")
            } else { suggesting = true }
          },
          withdraw: { if case .asked(let request) = standing { withdraw(request) } }
        )
      })
      .toolbar {
        if bar, let standing {
          ToolbarItem(placement: .topBarTrailing) {
            // One pencil whatever the standing, what it opens saying the rest: the editor for a
            // keeper, the request's sheet for anyone else, sign-in for a stranger, and while a
            // request waits, a menu saying so with the way to withdraw it.
            switch standing {
            case .may:
              Button("Edit", systemImage: "pencil") { editing = true }
            case .ask:
              Button("Request to manage", systemImage: "pencil") { asking = true }
            case .outside:
              Button("Request to manage", systemImage: "pencil") {
                signInFor = String(localized: "Sign in to request to manage \(community?.city ?? "").")
              }
            case .asked(let request):
              Menu {
                Section("Requested") {
                  Button("Withdraw request", role: .destructive) { withdraw(request) }
                }
              } label: {
                Label("Requested", systemImage: "pencil")
              }
              .disabled(withdrawing)
            }
          }
        }
      }
      // The page reads again from the database once the editor lowers. A pack checked now
      // would still be the old one, and the check would put off the next for its interval.
      .sheet(isPresented: $editing, onDismiss: { Task { await reload() } }) { CommunityEditor(id: id) }
      .sheet(isPresented: $asking, onDismiss: {
        if suggestNext {
          suggestNext = false
          suggesting = true
        }
        Task { await stand() }
      }) {
        AskToEdit(scope: "community:\(id)", city: community?.city ?? "", suggested: suggested) {
          suggestNext = true
          asking = false
        }
      }
      .sheet(isPresented: $suggesting) {
        SuggestionSheet(kind: .community, subject: id, what: community?.city ?? "") { suggested = true }
      }
      .sheet(isPresented: Binding(get: { signInFor != nil }, set: { if !$0 { signInFor = nil } })) {
        SignInSheet(reason: signInFor ?? "").environment(session)
      }
      .alert("Not withdrawn", isPresented: Binding(get: { refused != nil }, set: { if !$0 { refused = nil } })) {
        Button("OK", role: .cancel) {}
      } message: {
        Text(refused ?? "")
      }
      .task(id: [id, community?.area ?? "", session.user?.id.uuidString ?? "", session.profile?.role.rawValue ?? ""]) { await stand() }
  }

  /// Where the person stands, once the community is read: its area decides whether a grant of the
  /// area covers it.
  private func stand() async {
    guard session.user == nil || community != nil else { return }
    standing = await Contribute.standing("communities", scope: "community:\(id)", area: community?.area, as: session.profile, id: session.user?.id)
  }

  private func withdraw(_ request: UUID) {
    withdrawing = true
    Task {
      do { try await Contribute.withdraw(request) } catch { refused = error.localizedDescription }
      await stand()
      withdrawing = false
    }
  }
}

extension EnvironmentValues {
  /// What the page's help section offers, set by `CommunityEditing` once the person's standing is
  /// read; nil until then, so the section offers nothing rather than the wrong thing.
  @Entry var communityHelp: CommunityHelp.Ways?
}

/// A community page's last section, above the footnote, as the site's `CommunityHelp`: set apart
/// by a hairline under its own folding title as Prayer times is, its buttons hung from the title
/// on the page's tree, a line each and no other words. Request to manage asks to manage
/// (the toolbar pencil's own request); Suggest a change sends one change for whoever keeps it to
/// make, without taking on the upkeep (`SuggestionSheet`). For someone who keeps it, the one line
/// says so, the seal leading, with Edit at its end.
struct CommunityHelp: View {
  /// The person's standing and the page's actions for it, from `CommunityEditing`.
  struct Ways {
    let standing: Contribute.Standing
    let city: String
    /// A suggestion has gone from this page: its button says so.
    let suggested: Bool
    let edit: () -> Void
    let ask: () -> Void
    /// Asks someone signed out to sign in, saying what for (`SignInSheet`).
    let signIn: (String) -> Void
    let suggest: () -> Void
    let withdraw: () -> Void
  }

  @Environment(\.communityHelp) private var ways
  /// Folded at first, as Prayer times is.
  @State private var open = false

  var body: some View {
    if ways != nil {
      VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
        Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline)
        VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
          FoldTitle(title: String(localized: "Help with this listing"), open: open) {
            withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { open.toggle() }
          }
          if open {
            HelpRows()
          }
        }
      }
    }
  }
}

/// Help's rows on the page's tree, as the person stands (`CommunityHelp.Ways`, from
/// `CommunityEditing`): for a keeper, the seal, You can edit and Edit; for anyone else, Request to
/// manage and Suggest a change. A community's Help section hangs them once; a vicinity's, once for
/// each of its places.
struct HelpRows: View {
  @Environment(\.communityHelp) private var ways

  var body: some View {
    if let ways {
      VStack(alignment: .leading, spacing: 0) {
        if ways.standing == .may {
          HStack(spacing: WSTokens.Space.sm) {
            Image(systemName: "checkmark.seal.fill")
              .symbolRenderingMode(.palette)
              .foregroundStyle(WSTokens.Color.accentInk, WSTokens.Color.success)
              .accessibilityHidden(true)
            Text("You can edit \(ways.city)").role(WSTokens.Role.body, weight: .medium).foregroundStyle(WSTokens.Color.ink1)
            Spacer(minLength: 0)
            Button("Edit", action: ways.edit).glassAction(size: .small)
          }
          .modifier(ControlBranch(last: true))
        } else {
          manage(ways).modifier(ControlBranch(last: false))
          // Once sent, the same button closed with the seal, as Requested is.
          Button(action: ways.suggest) {
            if ways.suggested {
              HStack(spacing: WSTokens.Space.xs) {
                Image(systemName: "checkmark.seal.fill")
                  .symbolRenderingMode(.palette)
                  .foregroundStyle(WSTokens.Color.accentInk, WSTokens.Color.success)
                  .accessibilityHidden(true)
                Text("Sent")
              }
            } else {
              Text(ChangeSuggestion.Kind.community.action)
            }
          }
          .glassAction(size: .small)
          .disabled(ways.suggested)
          .modifier(ControlBranch(last: true))
        }
      }
    }
  }

  /// Managing the listing as the person stands: Request to manage, which asks, through signing in
  /// for a stranger; or, while a request waits, Requested, the same button closed with the seal
  /// (the toolbar's pencil keeps the way to withdraw it).
  @ViewBuilder
  private func manage(_ ways: CommunityHelp.Ways) -> some View {
    switch ways.standing {
    case .asked:
      Button {} label: {
        HStack(spacing: WSTokens.Space.xs) {
          Image(systemName: "checkmark.seal.fill")
            .symbolRenderingMode(.palette)
            .foregroundStyle(WSTokens.Color.accentInk, WSTokens.Color.success)
            .accessibilityHidden(true)
          Text("Requested")
        }
      }
      .glassAction(size: .small)
      .disabled(true)
    case .outside:
      Button("Request to manage") {
        ways.signIn(String(localized: "Sign in to request to manage \(ways.city)."))
      }
      .glassAction(size: .small)
    default:
      Button("Request to manage", action: ways.ask).glassAction(size: .small)
    }
  }
}

/// Whether the community is the reader's own, in the page's bar beside the pencil, as the site's
/// header has it: a plus where it is not, opening the chooser Settings opens, where they choose,
/// so a change is a choice, never a press that overwrites one community with another; the seal
/// where it is, opening the same chooser to change it; for someone signed out, the way to sign in.
struct CommunityYours: View {
  let id: String
  @Environment(Session.self) private var session
  @Environment(\.communityHelp) private var ways
  @State private var changing = false
  /// Signing in, asked here rather than through the page's help, which is nil until the person's
  /// standing is read: a tap before then did nothing.
  @State private var signingIn = false

  var body: some View {
    let yours = session.profile?.communityID == id
    Button(
      yours ? String(localized: "This is your community") : String(localized: "Set as your community"),
      systemImage: yours ? "checkmark.seal" : "plus"
    ) {
      if session.user == nil { signingIn = true } else { changing = true }
    }
    .sheet(isPresented: $signingIn) {
      SignInSheet(reason: String(localized: "Sign in to set \(ways?.city ?? String(localized: "a community")) as your community."))
        .environment(session)
    }
    .sheet(isPresented: $changing) {
      CommunityStep(done: { changing = false }, greets: false)
        .environment(session)
        .pageBackground()
    }
  }
}

/// A row of the page's tree that is a button, or a line ending in one: the branch meets the row's
/// middle, a short step between rows, as the site's `Branches` hangs controls.
struct ControlBranch: ViewModifier {
  let last: Bool

  func body(content: Content) -> some View {
    content
      .padding(.leading, WSTokens.Space.lg)
      .background(alignment: .leading) {
        Turn(last: last).stroke(WSTokens.Color.ink3, lineWidth: WSTokens.hairline)
          .frame(width: WSTokens.Space.lg)
          .flipsForRightToLeftLayoutDirection(true)
          .accessibilityHidden(true)
      }
      .padding(.bottom, last ? 0 : WSTokens.Space.xs)
      .background(alignment: .leading) {
        // The trunk runs on through the step to the next row.
        if !last {
          Rectangle().fill(WSTokens.Color.ink3).frame(width: WSTokens.hairline)
            .flipsForRightToLeftLayoutDirection(true)
            .accessibilityHidden(true)
        }
      }
  }
}

/// The chip over a gathering's name saying how long until it meets (`untilWords`, `UntilPill` on
/// the site): outlined, apart from the gathering's tags beneath, which are filled; Now, while it
/// is under way, is the live state, the accent on its wash.
struct UntilChip: View {
  let starts: Date
  /// The community's clock, whose calendar counts the days.
  let zone: TimeZone
  let repeats: Bool

  var body: some View {
    // Read again each minute, so "In 5 minutes" counts down and turns to Now while the page is
    // open, as the site's chip keeps itself current.
    TimelineView(.everyMinute) { context in
      let live = starts <= context.date
      Text(Community.Meetup.untilWords(starts, now: context.date, zone: zone, repeats: repeats))
        .role(WSTokens.Role.caption, weight: .medium)
        .foregroundStyle(live ? WSTokens.Color.accent : WSTokens.Color.ink2)
        .padding(.horizontal, WSTokens.Space.sm)
        .padding(.vertical, 3)
        .background(live ? WSTokens.Color.accentWash : .clear, in: Capsule())
        .overlay { if !live { Capsule().strokeBorder(WSTokens.Color.hairline2, lineWidth: WSTokens.hairline) } }
    }
  }
}

/// A section's title with the chevron after its words that folds it, as the region headings fold
/// theirs, the chevron set inline rather than at the row's end and set down to the middle of the
/// title's small letters, since a title is in sentence case: centered on its line, it read high.
/// The chevron is in the accent, as a verse's study and a community's page set their sections.
struct FoldTitle: View {
  let title: String
  let open: Bool
  let toggle: () -> Void
  /// Half the step from a capital's middle to a small letter's, at the heading's size, growing
  /// with Dynamic Type.
  @ScaledMetric(relativeTo: .title) private var drop: CGFloat = 3

  var body: some View {
    Button(action: toggle) {
      HStack(spacing: WSTokens.Space.sm) {
        Text(title).role(WSTokens.Role.title).foregroundStyle(WSTokens.Color.ink1)
        FoldChevron(open: open).offset(y: drop)
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(.isHeader)
    .accessibilityLabel(title)
    .accessibilityValue(open ? String(localized: "Expanded") : String(localized: "Collapsed"))
  }
}

/// A region's name with how many places it holds straight after it, on the name's baseline:
/// the bare number in the name's own role drawn a little smaller, so the two heights
/// nearly meet, in the light weight and the third ink, close to the name, so it belongs to the
/// title without competing with it: on Explore, on Communities and in the
/// sheet of every community. A vicinity counts once, as it is one card (`Community.listed`).
struct RegionTitle: View {
  let title: String
  let count: Int
  var role = WSTokens.Role.title

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.xs) {
      Text(title).role(role).foregroundStyle(WSTokens.Color.ink1)
      Text(verbatim: count.formatted())
        .role(role, weight: .light)
        .foregroundStyle(WSTokens.Color.ink3)
        // Relative to whichever name it follows, which no one role can say.
        .scaleEffect(0.85, anchor: .bottomLeading)
    }
  }

  /// A region's sentence in the parts a screen sets: the words before the count of the rest, how
  /// many more it has past those it names (none when it names them all), and the words after.
  struct Summary {
    let before: String
    let more: Int
    let after: String

    /// "9 more", the part a screen links to the region's full list.
    var rest: String { more > 0 ? String(localized: "\(more.formatted()) more") : "" }
    /// The sentence as plain words, for VoiceOver.
    var words: String { before + rest + after }
  }

  /// A region in one plain sentence, under its name whether it is open or folded: its first
  /// communities by their own names, never a vicinity's, and in a region of many countries, where
  /// they are. "Los Angeles, Irvine, San Jose, Tucson, Phoenix and 6 more." under United States, "Pristina and
  /// Stockholm in Kosovo and Sweden." under Europe. Five communities at most are named, then how
  /// many more there are; three countries, then "and beyond". No region with no place has one. The
  /// site says it in the same words (`areaSummary`).
  @MainActor static func summary(of items: [Community]) -> Summary? {
    // Each community by its own name, never the vicinity a card gathers it under.
    var places: [String] = []
    for name in items.map(\.city) where !name.isEmpty && !places.contains(name) { places.append(name) }
    guard !places.isEmpty else { return nil }
    var countries: [String] = []
    // A country's own region is titled with it, so the sentence does not say it again.
    if !Community.isCountryArea(of: items) {
      for name in items.map(\.countryName) where !name.isEmpty && !countries.contains(name) { countries.append(name) }
    }
    let lands = countries.map { withArticle.contains($0) || $0.hasPrefix("United ") || $0.hasSuffix("Islands") ? String(localized: "the \($0)") : $0 }
    let land = lands.count > 3
      ? String(localized: "\(lands.prefix(3).joined(separator: ", ")) and beyond")
      : Community.Meetup.listed(lands)
    let after = land.isEmpty ? "." : String(localized: " in \(land).")
    guard places.count > 5 else { return Summary(before: Community.Meetup.listed(places), more: 0, after: after) }
    return Summary(before: String(localized: "\(places.prefix(5).joined(separator: ", ")) and "), more: places.count - 5, after: after)
  }

  /// Countries English names with an article, beside those that begin "United" or end "Islands".
  private static let withArticle: Set<String> = [
    "Netherlands", "Philippines", "Bahamas", "Maldives", "Gambia", "Czech Republic", "Dominican Republic",
    "Central African Republic",
  ]

  /// The heading as VoiceOver says it: "Canada, 4 places".
  static func spoken(_ title: String, _ count: Int) -> String {
    count == 1 ? String(localized: "\(title), 1 place") : String(localized: "\(title), \(count.formatted()) places")
  }
}

/// The chevron that folds a section, in the accent: down while it is open, turned to the side once
/// folded. `FoldTitle` sets it after a title's words; a region's heading at the row's end.
struct FoldChevron: View {
  let open: Bool

  var body: some View {
    Image(systemName: "chevron.down")
      .role(WSTokens.Role.heading, weight: .semibold)
      .imageScale(.small)
      .foregroundStyle(WSTokens.Color.accent)
      .rotationEffect(.degrees(open ? 0 : -90))
  }
}

/// Request to manage one community, in the site's words (`COMMUNITY_EDIT`): the sheet names it by
/// its city, takes an optional note for whoever decides, and asks; its footer ends on the lighter
/// way, suggest, a link that lowers the sheet for the suggestion's own (`suggest`), unless one has
/// gone from this page already. The database's refusal (three requests already open, say) stands in
/// the footer in its place.
private struct AskToEdit: View {
  let scope: String
  let city: String
  let suggested: Bool
  let suggest: () -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var note = ""
  @State private var asking = false
  @State private var refused: String?

  var body: some View {
    NavigationStack {
      Form {
        Section {
          TextField("Notes", text: $note, prompt: Text("Notes (optional)"), axis: .vertical).lineLimit(3...6)
        } footer: {
          if let refused {
            Text(refused).foregroundStyle(WSTokens.Color.danger)
          } else {
            Text(footnote).foregroundStyle(WSTokens.Color.ink2)
              .environment(\.openURL, OpenURLAction { url in
                guard url.scheme == "wikisubmission-suggest" else { return .systemAction }
                suggest()
                return .handled
              })
          }
        }
      }
      .navigationTitle("Request to manage")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("Request") {
            asking = true
            Task {
              do {
                try await Contribute.ask("communities", scope: scope, note: String(note.trimmingCharacters(in: .whitespacesAndNewlines).prefix(500)))
                dismiss()
              } catch { refused = error.localizedDescription }
              asking = false
            }
          }
          .disabled(asking)
        }
      }
    }
    .presentationDetents([.medium])
  }

  /// What the request asks, and, where no suggestion has gone yet, the lighter way, its middle word
  /// the link to it.
  private var footnote: AttributedString {
    var words = AttributedString(String(localized: "This requests to manage \(city). You will be able to update its information in real time."))
    guard !suggested else { return words }
    var link = AttributedString(String(localized: "suggest"))
    link.link = URL(string: "wikisubmission-suggest:community")
    link.foregroundColor = WSTokens.Color.accent
    words += AttributedString(" " + String(localized: "You can also") + " ") + link + AttributedString(" " + String(localized: "a change or correction."))
    return words
  }
}

/// Address, the way to open a place in maps and to copy its address: the system's menu of Apple
/// Maps and, where the place has a link for it, Google Maps, each with its maker's mark and the
/// arrow out, then Copy address, after which the label says Copied with a check for a moment, as
/// the site's `MapLinks` offers them. A menu takes no button style, so its label is the small
/// glass button itself, drawn and not pressed (the menu takes the press).
private struct MapsButton: View {
  let title: String
  /// Where it is, for the maps; nil where it was never placed, leaving the copy alone.
  let at: CLLocationCoordinate2D?
  let google: URL?
  /// The whole address, which the menu's last item copies; empty for none.
  var address = ""
  /// The arrow out alone, inline after a place given only as its area, rather than the button.
  var arrowOnly = false
  @Environment(\.openURL) private var openURL
  @State private var copied = false

  var body: some View {
    Menu {
      if let at {
        Button {
          let item = MKMapItem(placemark: MKPlacemark(coordinate: at))
          item.name = title
          item.openInMaps()
        } label: {
          Label {
            Text("Apple Maps ") + Text(Image(systemName: "arrow.up.right"))
          } icon: {
            Image(uiImage: Self.appleMark)
          }
        }
      }
      if let google {
        Button { openURL(google) } label: {
          Label {
            Text("Google Maps ") + Text(Image(systemName: "arrow.up.right"))
          } icon: {
            Image(uiImage: Self.googleMark)
          }
        }
      }
      if !address.isEmpty {
        Button {
          UIPasteboard.general.string = address
          Haptics.play(.success)
          copied = true
        } label: {
          Label { Text("Copy address") } icon: { Image(uiImage: Self.copyMark) }
        }
      }
    } label: {
      if arrowOnly {
        Image(systemName: "arrow.up.right")
          .role(WSTokens.Role.lead)
          .imageScale(.small)
          .foregroundStyle(WSTokens.Color.ink2)
          .frame(minWidth: WSTokens.Icon.lg, minHeight: WSTokens.Icon.lg)
          .contentShape(Rectangle())
          .accessibilityLabel(Text("Open in maps"))
      } else {
        // Copied for a moment once the address is on the clipboard.
        Button {} label: {
          Label {
            HStack(spacing: WSTokens.Space.xs) {
              Text(copied ? "Copied" : "Address")
              Image(systemName: "chevron.down").imageScale(.small)
            }
          } icon: {
            Image(systemName: copied ? "checkmark" : "mappin").contentTransition(.symbolEffect(.replace))
          }
        }
        .glassAction(size: .small)
        .allowsHitTesting(false)
      }
    }
    .menuStyle(.button)
    .buttonStyle(.plain)
    .task(id: copied) {
      guard copied else { return }
      try? await Task.sleep(for: .seconds(WSTokens.Motion.pause))
      copied = false
    }
  }

  /// The copy glyph in the label's ink, as the makers' marks are, so the menu's three read alike.
  private static let copyMark: UIImage =
    UIImage(systemName: "doc.on.doc")?.withTintColor(.label, renderingMode: .alwaysOriginal) ?? UIImage()

  /// The makers' marks in the label's ink, which the menu keeps: a menu tints an item's image with
  /// the app's accent unless the image carries its own color.
  private static let appleMark: UIImage =
    UIImage(systemName: "apple.logo")?.withTintColor(.label, renderingMode: .alwaysOriginal) ?? UIImage()

  /// Google's mark at the height of the Apple symbol beside it, since the menu draws an image from
  /// the catalog at its own size and stood it a size larger; in the label's ink, as Apple's is.
  private static let googleMark: UIImage = {
    guard let mark = UIImage(named: "Google") else { return UIImage() }
    let side = UIFont.preferredFont(forTextStyle: .body).capHeight * 1.5
    let size = CGSize(width: side, height: side)
    return UIGraphicsImageRenderer(size: size)
      .image { _ in mark.draw(in: CGRect(origin: .zero, size: size)) }
      .withRenderingMode(.alwaysTemplate)
      .withTintColor(.label, renderingMode: .alwaysOriginal)
  }()
}

#Preview { NavigationStack { CommunityPage(id: "tucson") }.previewEnvironment() }

/// A section's detail hung from its title by the connector, as the site's community page draws it
/// (`Branches`): a trunk down the leading edge past every detail but the last, a tick into each
/// detail's glyph level with its first line, and a rounded turn into the last, where the trunk
/// ends. The detail is indented by the connector's width, and the next one follows a section's
/// step beneath it.
struct Branch: ViewModifier {
  let last: Bool
  /// Rows of body text a short step apart, as the prayer times are, rather than details a section
  /// apart.
  var compact = false
  /// The role of the line the tick meets, where it is not the detail's own (a gathering's name).
  var role: WSTokens.TextRole? = nil

  func body(content: Content) -> some View {
    content
      .padding(.leading, WSTokens.Space.lg)
      .padding(.bottom, last ? 0 : compact ? WSTokens.Space.xs : WSTokens.Space.md)
      .background(alignment: .topLeading) {
        BranchLine(last: last, role: role ?? (compact ? WSTokens.Role.body : WSTokens.Role.lead))
      }
  }
}

/// The connector beside one detail. Its first part is a line of the detail's first line's height
/// (the lead's for `block`, the body's for a prayer's row), so the tick meets the glyph on it;
/// below, the trunk runs on.
private struct BranchLine: View {
  let last: Bool
  /// The role of the row's first line, whose height the tick meets in its middle.
  var role = WSTokens.Role.body

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(verbatim: "\u{200B}").role(role).hidden()
        .frame(width: WSTokens.Space.lg, alignment: .leading)
        .overlay { Turn(last: last).stroke(WSTokens.Color.ink3, lineWidth: WSTokens.hairline) }
      if !last {
        Rectangle().fill(WSTokens.Color.ink3).frame(width: WSTokens.hairline).frame(maxHeight: .infinity)
      }
    }
    .frame(maxHeight: .infinity, alignment: .top)
    .flipsForRightToLeftLayoutDirection(true)
    .accessibilityHidden(true)
  }
}

/// The trunk through the first line and the branch off it: straight across for a detail with more
/// beneath, a rounded turn for the last. The branch stops just short of the glyph.
private struct Turn: Shape {
  let last: Bool

  func path(in rect: CGRect) -> Path {
    var path = Path()
    let x = WSTokens.hairline / 2
    let middle = rect.midY
    let end = rect.maxX - WSTokens.Space.xs
    if last {
      let radius = min(WSTokens.Radius.control, middle)
      path.move(to: CGPoint(x: x, y: 0))
      path.addLine(to: CGPoint(x: x, y: middle - radius))
      path.addQuadCurve(to: CGPoint(x: x + radius, y: middle), control: CGPoint(x: x, y: middle))
      path.addLine(to: CGPoint(x: end, y: middle))
    } else {
      path.move(to: CGPoint(x: x, y: 0))
      path.addLine(to: CGPoint(x: x, y: rect.maxY))
      path.move(to: CGPoint(x: x, y: middle))
      path.addLine(to: CGPoint(x: end, y: middle))
    }
    return path
  }
}

/// The day's prayer times where a community gathers, as the site's page sets them
/// (`CommunityPrayers`): the prayers hung from the section's title on the page's tree (`Branch`,
/// compact), a row each, its name leading in the first ink and its time to the minute at the row's
/// end in the second, so the times stand in a column; the one whose time it is in the accent with
/// Now beside its name. Beneath, as a footnote, the place again by its city and its state's code,
/// and its time now on its own clock with the clock's short name, "Los Angeles, CA · 12:21 PM PST",
/// read again each minute. Its clock is the one kept for it, else the one the system gives for its
/// place; nothing until one is known.
private struct CommunityPrayers: View {
  /// The place as the footnote names it: "Los Angeles, CA".
  let place: String
  let latitude: Double
  let longitude: Double
  let zone: String?
  @State private var clock: TimeZone?

  var body: some View {
    TimelineView(.everyMinute) { context in
      if let clock,
         let day = PrayerDay(place: PracticePlace(label: "", latitude: latitude, longitude: longitude, timeZone: clock.identifier), now: context.date) {
        let prayers = PrayerSchedule.Event.prayers
        VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
          VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(prayers.enumerated()), id: \.element) { index, event in
              row(event.label, day.times[event], in: clock, live: day.current?.event == event)
                .modifier(Branch(last: index == prayers.count - 1, compact: true))
            }
          }
          Text(verbatim: "\(place) · \(Self.exact(context.date, in: clock)) \(Clock.zoneShort(clock, at: context.date))")
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink2)
        }
      }
    }
    .task(id: zone) {
      if let zone, !zone.isEmpty, let kept = TimeZone(identifier: zone) {
        clock = kept
        return
      }
      let place = CLLocation(latitude: latitude, longitude: longitude)
      clock = try? await CLGeocoder().reverseGeocodeLocation(place).first?.timeZone
    }
  }

  /// A time on the clock to the minute, "5:00 AM": the minutes always said, for precision.
  private static func exact(_ date: Date, in zone: TimeZone) -> String {
    date.formatted(Date.FormatStyle(date: .omitted, time: .shortened, timeZone: zone))
  }

  private func row(_ name: String, _ date: Date?, in zone: TimeZone, live: Bool) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.xs) {
      Text(name).role(WSTokens.Role.body, weight: .medium)
        .foregroundStyle(live ? WSTokens.Color.accent : WSTokens.Color.ink1)
      if live {
        Text("Now")
          .role(WSTokens.Role.caption, weight: .medium)
          .foregroundStyle(WSTokens.Color.accent)
          .padding(.horizontal, WSTokens.Space.xs)
          .background(WSTokens.Color.accentWash, in: Capsule())
      }
      Spacer(minLength: WSTokens.Space.md)
      Text(date.map { Self.exact($0, in: zone) } ?? String(localized: "Unavailable"))
        .role(WSTokens.Role.body)
        .foregroundStyle(live ? WSTokens.Color.accent : WSTokens.Color.ink2)
        .monospacedDigit()
    }
    .lineLimit(1)
    .accessibilityElement(children: .combine)
  }
}
