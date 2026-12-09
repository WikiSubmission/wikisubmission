import CoreLocation
import SwiftUI
import WSTokens

/// After a person gives Submitter: their physical community, if they have one, as the
/// Communities list rows them (`Community.byNearness`): each under its region, the nearest region
/// first, each a row of its city with its state and country beneath. Where the phone knows its
/// city, those within a drive lead their region, nearest first, each with the Nearby pill. A
/// field over the rows finds one by a city, a state, a country or a name. It is optional: Skip
/// leaves none.
struct CommunityStep: View {
  let done: () -> Void
  /// On the way in it is a stage; from Settings, Practices and a community's page it is a sheet,
  /// named inline in its bar with Close at the leading end, as every sheet is.
  var greets = true
  @Environment(Session.self) private var session
  @State private var communities: Loadable<[Community]> = .idle
  @State private var choice: Community?
  @State private var query = ""
  @FocusState private var searching: Bool
  @State private var confirmsRemoval = false
  @State private var saving = false
  @State private var failed = false
  @State private var appeared = false
  /// The place the words typed name, where they name one and no community matches: "Paris".
  @State private var named: String?

  /// While the field has the keyboard the step makes room for the rows: the title at the heading's
  /// size with no line under it, and no buttons, which the keyboard would otherwise push up over
  /// the rows and squeeze the words above into one cut line each.
  private var compact: Bool { searching || !greets }

  /// Whether the parts stand. On the way in they enter one after another; as a sheet they stand
  /// from the first frame and rise with the sheet, since a list and its buttons that faded in
  /// after the sheet had settled read as the sheet arriving twice.
  private var staged: Bool { appeared || !greets }

  var body: some View {
    if greets {
      page
    } else {
      NavigationStack {
        page
          .pageBackground()
          .navigationTitle("Community")
          .navigationBarTitleDisplayMode(.inline)
          .toolbar {
            ToolbarItem(placement: .topBarLeading) {
              Button("Close", systemImage: "xmark", action: done)
            }
          }
      }
    }
  }

  private var page: some View {
    VStack(alignment: .leading, spacing: 0) {
      // As a sheet the bar names it.
      if greets {
        VStack(alignment: .leading, spacing: WSTokens.Space.md) {
          Text("Your community")
            .role(compact ? WSTokens.Role.heading : WSTokens.Role.display)
            .fixedSize(horizontal: false, vertical: true)
            .foregroundStyle(WSTokens.Color.ink1)
          if !compact {
            Text("Submitters who gather near you. Choose yours if you belong to one.")
              .role(WSTokens.Role.lead)
              .fixedSize(horizontal: false, vertical: true)
              .foregroundStyle(WSTokens.Color.ink2)
          }
        }
        .entering(staged, after: 0.3)
        .padding(.top, compact ? WSTokens.Space.lg : WSTokens.Space.xl)
        .padding(.bottom, WSTokens.Space.lg)
        .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: compact)
      }

      LoadState(state: communities, retry: load) { all in
        let near = Set((LocalStore.shared.contents.place.map { Community.near(all, to: $0) } ?? []).map(\.id))
        let found = sections(all)
        // One column: LoadState sets its content in a ZStack, which laid the field over the rows.
        VStack(alignment: .leading, spacing: 0) {
          InlineSearchField(text: $query, prompt: Text("City, state or country"), focused: $searching)
            .padding(.bottom, WSTokens.Space.md)
          ScrollView {
            VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
              if found.isEmpty {
                // Nothing matches: a place the words name is not listed yet, said so with the way
                // to add one; otherwise the words did not name a place the directory knows.
                if let named {
                  EmptyState("No community in \(named) is listed yet. The directory grows as submitters add theirs.") {
                    Link("Write to us to add one", destination: URL(string: "mailto:\(AppConfig.contactEmail)")!)
                      .role(WSTokens.Role.subhead)
                      .foregroundStyle(WSTokens.Color.accent)
                  }
                } else {
                  EmptyState("Nothing matches \u{201C}\(query)\u{201D}. Try a city, a state or a country.")
                }
              }
              ForEach(found, id: \.title) { section in
                VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
                  Text(section.title)
                    .role(WSTokens.Role.labelSm)
                    .foregroundStyle(WSTokens.Color.ink3)
                    .padding(.leading, WSTokens.Space.md)
                  ChoiceRows(items: section.items, selection: $choice, disabled: saving) { item in
                    VStack(alignment: .leading, spacing: 0) {
                      // Named as the dashboard's table names it: "Los Angeles, CA" over its state
                      // in full with its vicinity, "California (Greater Los Angeles)".
                      HStack(spacing: WSTokens.Space.xs) {
                        Text(item.titled)
                        if near.contains(item.id) { NearYouPill() }
                      }
                      let place = item.listedPlace
                      if !place.isEmpty {
                        Text(place).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
                      }
                    }
                  }
                }
              }
            }
            .padding(.bottom, WSTokens.Space.md)
          }
          .scrollIndicators(.hidden)
          .scrollDismissesKeyboard(.immediately)
          // Room either side for what draws past its frame (a switch's glass, a card's edge), so the
          // scroll's bounds at the page's margin never trim it; the content keeps its place.
          .contentMargins(.horizontal, WSTokens.Space.sm, for: .scrollContent)
        .bareScrollEdges()
          .padding(.horizontal, -WSTokens.Space.sm)
        }
        // A choice made with the keyboard up puts it away, so Continue comes back into view.
        .onChange(of: choice) { _, chosen in if chosen != nil { searching = false } }
        // What the words name, looked up once they have settled and only while nothing matches.
        .task(id: "\(query)|\(found.isEmpty)") {
          named = nil
          guard found.isEmpty, query.count >= 3 else { return }
          try? await Task.sleep(for: .milliseconds(600))
          guard !Task.isCancelled else { return }
          let marks = (try? await CLGeocoder().geocodeAddressString(query)) ?? []
          named = marks.first.flatMap { $0.locality ?? $0.administrativeArea ?? $0.country }
        }
      }
      .padding(.top, greets ? 0 : WSTokens.Space.md)
      .entering(staged, after: 0.7)

      if !searching {
      VStack(spacing: WSTokens.Space.sm) {
        if failed {
          Text("Not saved. Try again.").role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.danger)
        }
        Button {
          Task { await save() }
        } label: {
          BusyLabel(title: "Continue", busy: saving)
        }
        .primaryAction()
        .disabled(choice == nil || saving)
        // As a sheet, with a community chosen, Remove is the second button; otherwise the sheet's
        // way out is Close in its bar.
        if !greets, session.profile?.communityID != nil {
          Button(role: .destructive) { confirmsRemoval = true } label: {
            Text("Remove").frame(maxWidth: .infinity)
          }
          .glassAction(destructive: true)
          .disabled(saving)
          .confirmationDialog("Leave your community?", isPresented: $confirmsRemoval, titleVisibility: .visible) {
            Button("Leave", role: .destructive) { Task { await remove() } }
          }
        } else if greets {
          Button(action: done) { Text("Skip").frame(maxWidth: .infinity) }
            .glassAction()
            .disabled(saving)
        }
      }
      .padding(.vertical, WSTokens.Space.md)
      .entering(staged, after: 0.9)
      .transition(.opacity)
      }
    }
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: searching)
    .pageGutter(WSTokens.Space.xl)
    .frame(maxWidth: WSTokens.Screen.sheet, maxHeight: .infinity, alignment: .topLeading)
    .frame(maxWidth: .infinity)
    .onAppear { appeared = true }
    .task { if communities.value == nil { await load() } }
  }

  /// Communities by their state (the line beneath each), then within it by city, a vicinity's
  /// places kept together under the first of their cities, so Los Angeles and Orange County stand
  /// side by side as the one wider place they are; as the site's chooser orders them.
  static func byState(_ rows: [Community]) -> [Community] {
    func before(_ a: String, _ b: String) -> ComparisonResult { a.localizedStandardCompare(b) }
    var anchor: [String: String] = [:]
    for c in rows {
      guard let v = c.vicinity, !v.isEmpty else { continue }
      if let was = anchor[v], before(c.city, was) != .orderedAscending { continue }
      anchor[v] = c.city
    }
    func filed(_ c: Community) -> String { c.vicinity.flatMap { anchor[$0] } ?? c.city }
    return rows.sorted { a, b in
      let state = before(a.state, b.state)
      if state != .orderedSame { return state == .orderedAscending }
      let place = before(filed(a), filed(b))
      if place != .orderedSame { return place == .orderedAscending }
      return before(a.city, b.city) == .orderedAscending
    }
  }

  /// The regions as the Communities list orders them, the nearest first; within each, those within
  /// a drive first, nearest first, then the rest by state and city (`byState`), which a reader can
  /// scan, rather than by a distance they cannot see, as the site's chooser has them. Kept to the communities
  /// holding every word typed.
  private func sections(_ all: [Community]) -> [(title: String, items: [Community])] {
    let words = query.split(whereSeparator: \.isWhitespace).map(String.init)
    let place = LocalStore.shared.contents.place
    return Community.byNearness(
      all, to: place, own: session.profile?.communityID,
      country: Locale.current.region?.identifier
    ).compactMap { area in
      let near = place.map { Community.near(area.items, to: $0) } ?? []
      let nearIDs = Set(near.map(\.id))
      let rest = Self.byState(area.items.filter { !nearIDs.contains($0.id) })
      let ordered = near + rest
      let items = words.isEmpty ? ordered : ordered.filter { $0.matches(words, area: area.title) }
      return items.isEmpty ? nil : (area.title, items)
    }
  }

  private func load() async {
    communities = .loading
    do {
      let rows = try await Community.published()
      communities = .loaded(rows)
      if let mine = session.profile?.communityID { choice = rows.first { $0.id == mine } }
    } catch {
      communities = .failed(error.loadMessage)
    }
  }

  /// Leaves the community, through `set_member` with none.
  private func remove() async {
    saving = true
    failed = false
    do {
      try await session.setCommunity(nil)
      done()
    } catch {
      failed = true
    }
    saving = false
  }

  private func save() async {
    guard let choice else { return }
    saving = true
    failed = false
    do {
      try await session.setCommunity(choice.id)
      done()
    } catch {
      failed = true
    }
    saving = false
  }
}
