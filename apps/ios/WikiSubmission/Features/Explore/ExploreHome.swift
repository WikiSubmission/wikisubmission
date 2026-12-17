import SwiftUI
import WSTokens

/// The front of the app, as the site's home is the front of the site: an opening over the turning
/// meridians that knows who is here, then its sections, one after another, each a heading
/// (`SectionHeader`, the title itself the way to more) over a row of tiles or cards (`Shelf`).
///
/// The flow, which every section added keeps: the globe forms at its calm turn and holds the eye;
/// the greeting is typed out, letter by letter, and the globe quickens while it is, gliding back to
/// calm on the last letter; every section fades in together as the typing begins, once, plainly,
/// so the page is never held for the greeting. Nothing else
/// enters on its own beat, so the page reads as one, however long it grows. It plays once a launch:
/// after that the page is simply there, so coming back to it never waits. A section is a case of
/// `Section`, in the order the page shows them, and its view in `content(for:)`; a section with
/// nothing to show leaves no gap.
struct ExploreHome: View {
  @Environment(Session.self) private var session
  @Environment(Router.self) private var router
  @Environment(\.pageMargin) private var margin
  private let catalog = Catalog.shared
  private let history = History.shared
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  /// False while the onboarding stands over the rooms: the globe forms and the greeting is typed
  /// only once the page can be seen.
  @Environment(\.roomsShown) private var roomsShown
  private let suggestions = Suggestions.shared
  private let subjects = FrontSubjects.shared
  @AppStorage(Preferences.Key.suraOrder) private var suraOrder: SuraOrder = .standard
  /// The Library's shelves with a row of works each, read as the page opens.
  @State private var library: LibraryCatalog?
  @State private var communities: [Community] = []
  @State private var groupsOnline: [OnlineCommunity] = []
  /// Which communities the section shows: the places by region, or the groups online.
  @State private var gathering: CommunitiesHome.Kind = .physical
  /// The regions the reader turned from where they start, open or folded, by id.
  @State private var turnedAreas: Set<String> = []
  @State private var appeared = Self.entered
  @State private var greeting: Greeting.Line?
  /// Which of the book the row holds: the suras, the introduction and the appendices, or the topics.
  @State private var bookShelf: BookShelf = .chapters
  /// The reader's languages raised from the book's row, as the Quran tab raises them.
  @State private var choosingLanguages = false
  /// Whether the communities' search stands over the page, and the community chosen in it, which
  /// opens once the sheet is down so it lands in Explore's own stack.
  @State private var searchingCommunities = false
  @State private var foundCommunity: String?
  /// The region whose every community stands in the See all sheet, with them.
  @State private var seeingAll: CommunitiesHome.Directory?
  /// The Library's search, from the search glyph at its heading, and the work chosen in it.
  @State private var searchingLibrary = false
  @State private var foundWork: String?
  /// When a row's chip last changed, so its new cards rise in, each a beat after the last.
  @State private var switched: [Section: Arrival] = [:]
  /// How much of the greeting is typed.
  @State private var typed = 0
  /// Whether the page has made its entrance this launch.
  private static var entered = false
  /// While the greeting is being typed, which the globe quickens for.
  @State private var typing = false
  /// When the page opened, so its words come in on the globe's cue however long the suras took.
  @State private var opened = Date.now

  /// The page's sections, in order.
  enum Section: CaseIterable {
    /// The Final Testament: every sura, or the introduction and the appendices, chosen as the
    /// Quran tab chooses them, then the rest of the book with no heading of its own, then
    /// SubmissionAI folded in: its card, the account's chats and the questions of the day; then
    /// the day's row, and Recent last.
    case book
    /// Communities: the person's own area with its cards, the rest by name, or the groups online;
    /// short since the other areas stand as their names, so it comes before the Library again.
    case world
    /// Topics: the directory's first four dozen, or a draw from all of it by the shuffle.
    case topics
    /// The Library: each shelf's works in a row of its own, but scripture, which the
    /// book's row holds.
    case library
    /// The foot: the mark, and the ways to stand with the work as a line of words (`AboutSection`).
    case about

    var drawing: BackdropDrawing? {
      switch self {
      case .world: .town
      case .library: .shelves
      case .book, .topics, .about: nil
      }
    }
  }

  /// When the typing begins, in seconds after the page opens: once the globe has begun to form, so
  /// the eye rests on it first.
  private static let wordsCue = 0.3
  /// The globe's pace while the greeting is typed, as a multiple of its calm turn: a little
  /// quicker, as the onboarding's backdrop quickens, never a spin.
  private static let typingPace = 2.5

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 0) {
        hero
        // The sections shown alternate between the page and the band, as the site's home does.
        let shown = Section.allCases.filter(shows)
        ForEach(Array(shown.enumerated()), id: \.element) { index, section in
          content(for: section)
            // The foot stands on the page whatever its turn (`AboutSection`), so the page never
            // ends on a band's hard edge.
            .pageSection(band: section != .about && index % 2 == 1, drawing: section.drawing)
            .entering(appeared, after: 0, rise: false)
        }
      }
      .padding(.bottom, WSTokens.Space.xl)
    }
    .scrollIndicators(.hidden)
    .background(WSTokens.Color.page.ignoresSafeArea())
    // No title: the greeting is the page's heading.
    .navigationTitle("")
    // The rooms the page leads to, read as it opens, each its own wait and each shown as it
    // lands: one read held for another kept the communities, read from the phone, waiting on the
    // Library's requests over the network. Each waits first for the suras, which the page shows
    // nothing without: the phone's packs answer one read at a time, and the suras' went in line
    // behind the communities' heavier read.
    .task {
      await catalog.load()
      await suggestions.load()
    }
    .task {
      await catalog.load()
      await subjects.load()
    }
    .task {
      await catalog.load()
      library = try? await LibraryCatalog.load()
    }
    .task {
      await catalog.load()
      communities = (try? await Community.published()) ?? []
    }
    .task {
      await catalog.load()
      groupsOnline = (try? await OnlineCommunity.published()) ?? []
      // Ready before the book's row turns to them.
      await catalog.loadDocuments()
    }
    // The packs are checked each time the page comes into view, and as a row of theirs is worked
    // (`Packs.engaged`): the app may stand in front on this page long past the last check.
    // A newer Library pack: its rows read again as it lands.
    .readsPacks(["library"]) {
      library = (try? await LibraryCatalog.load()) ?? library
      await subjects.refresh()
    }
    // A newer communities pack, or a regrouping of the areas, read again as it lands, so an edit
    // on the site shows in the row.
    .readsPacks(["communities", "community-reference"]) {
      communities = (try? await Community.published()) ?? communities
      groupsOnline = (try? await OnlineCommunity.published()) ?? groupsOnline
    }
    // The page waits for the suras, so nothing loads in after the rest, then its words come in on
    // the globe's cue: at once if the suras took longer. Behind the onboarding the suras load and
    // the page waits; it plays once the gate has lifted.
    .task(id: roomsShown) {
      let line = greeting ?? Greeting.draw()
      greeting = line
      guard roomsShown || Self.entered else {
        await catalog.load()
        return
      }
      opened = .now
      if Self.entered {
        // Back again: drawn whole, at once, the sections already in.
        typed = line.text.count
        appeared = true
        await catalog.load()
        return
      }
      await catalog.load()
      let wait = Self.wordsCue - Date.now.timeIntervalSince(opened)
      if wait > 0, !reduceMotion { try? await Task.sleep(for: .seconds(wait)) }
      // The sections come in as the typing begins, never held back for its last letter.
      typing = true
      appeared = true
      await TypedText.type(line.text, into: $typed, instantly: reduceMotion)
      typing = false
      Self.entered = true
    }
    .sheet(isPresented: $choosingLanguages) { LanguagesSheet() }
    .sheet(isPresented: $searchingLibrary, onDismiss: {
      guard let slug = foundWork else { return }
      foundWork = nil
      router.show(.work(slug))
    }) {
      LibrarySearch { slug in
        foundWork = slug
        searchingLibrary = false
      }
    }
    .sheet(isPresented: $searchingCommunities, onDismiss: {
      guard let id = foundCommunity else { return }
      foundCommunity = nil
      router.show(.community(id))
    }) {
      CommunitySearch(communities: communities) { id in
        foundCommunity = id
        searchingCommunities = false
      }
    }
    // Every community as a list, on the region asked for, the one picked opened here once it
    // has lowered.
    .sheet(item: $seeingAll, onDismiss: {
      guard let id = foundCommunity else { return }
      foundCommunity = nil
      router.show(.community(id))
    }) { all in
      CommunitySearch(communities: communities, focus: all.focus, own: session.profile?.communityID) { id in
        foundCommunity = id
        seeingAll = nil
      }
    }
  }

  // MARK: The opening

  /// A greeting drawn for the hour (`Greeting`): a statement in the first ink and its turn in the
  /// second, addressed to no one by name.
  private var hero: some View {
    let line = greeting ?? Greeting.Line(lead: "", rest: "")
    return TypedText(text: line.text, shown: typed, lead: line.lead.count)
      .role(WSTokens.Role.title)
      .foregroundStyle(WSTokens.Color.ink1)
      .lineLimit(3)
      .minimumScaleFactor(0.7)
      .frame(maxWidth: .infinity, alignment: .leading)
      .pageMargins()
      // The words stand at the top, just under the bar, and the opening is as tall as they are
      // and a section's gap: a short line leaves the globe a little room of its own, a long one
      // grows the opening with it, never cut and never a fixed block of empty page.
      .padding(.top, WSTokens.Space.sm)
      .padding(.bottom, WSTokens.Space.xl)
      .frame(minHeight: WSTokens.Figure.card * 1.5, alignment: .top)
      .background(alignment: .top) {
        // The globe stays behind as the page scrolls, moving at half its speed and fading as the
        // opening leaves, so the page has depth without dragging the drawing along.
        // Taller than the opening, so its fade runs on past the greeting and never ends on an edge,
        // and reaching up under the bar and the status bar, so the globe runs off the top of the
        // screen rather than stopping at the opening's top. It keeps turning while the page scrolls.
        if roomsShown || Self.entered {
          GlobeBackdrop(pace: typing ? Self.typingPace : 1, prominence: 1.6, formed: Self.entered)
            .frame(height: WSTokens.Figure.hero * 2)
            .offset(y: -WSTokens.Figure.hero * 0.6)
            .visualEffect { content, proxy in
              let risen = max(0, -proxy.frame(in: .scrollView).minY)
              return content
                .offset(y: risen * 0.5)
                .opacity(1 - min(1, risen / 360))
            }
        }
      }
  }

  // MARK: The sections

  /// A section's heading and row, entering with the rest of the page.
  @ViewBuilder
  private func content(for section: Section) -> some View {
    switch section {
    case .book:
      if let all = catalog.chapters.value {
        row("The Final Testament", more: { router.open(.quran, front: true) }) {
          VStack(alignment: .leading, spacing: WSTokens.Space.md) {
            HStack(spacing: WSTokens.Space.sm) {
              RowChips(
                choices: [BookShelf.chapters, .documents, .subjects].map {
                  RowChoice(id: $0, title: $0.title, systemImage: $0.symbol)
                },
                chosen: bookShelf
              ) { shelf in choose(.book) { bookShelf = shelf } }
              // The suras' order at the chips' trailing end while the row shows them, as the
              // site's home sets it, glass as a heading's glyphs are.
              if bookShelf == .chapters {
                SuraOrderMenu(order: $suraOrder, glass: true)
                  .padding(.trailing, margin)
              }
            }
            switching(bookShelf, in: .book) {
              switch bookShelf {
              case .chapters:
                // In the order chosen on the Quran tab (`SuraOrderMenu`).
                ChapterGrid(chapters: suraOrder.ordered(all))
              case .documents:
                LoadState(state: catalog.documents, retry: catalog.loadDocuments) { documents in
                  DocumentCards(documents: documents)
                }
                .task { await catalog.loadDocuments() }
              case .subjects:
                // The subjects as the row's own, a step closer under the book's choice.
                TopicShelves()
                  .padding(.top, -WSTokens.Space.xs)
              }
            }
            // The languages, the bookmarks and a verse at random, one row (`BookRow`), in the Quran
            // tab's order, as the site sets it, a step closer under the row it follows; what was
            // read lately closes the section (`RecentShelf`).
            BookRow {
              Button(ReaderSettings.shared.languagesMark, systemImage: "globe") { choosingLanguages = true }
                .glassAction(size: .small)
                .accessibilityLabel("Languages, \(ReaderSettings.shared.languagesLabel)")
              Button("Bookmarks", systemImage: "bookmark") { router.show(.bookmarks) }
                .glassAction(size: .small)
              Button("Random", systemImage: "dice") {
                if let key = Suggestions.random(from: all) { router.show(.sura(key.chapter, verse: key.verse)) }
              }
              .glassAction(size: .small)
              .accessibilityLabel("Random verse")
            }
            .padding(.top, -WSTokens.Space.xs)
            // SubmissionAI within the book's section rather than a section of its own, its card
            // saying what it is: the way in, the chats, the day's questions.
            AskSection()
              .padding(.top, WSTokens.Space.sm)
            // The day's row under it (`TodayRow`): the Quran tab's own cards, a little lower.
            TodayRow(compact: true)
            // What was looked at, searched and asked lately, as Search and the Quran tab hold it,
            // closing the section; nothing while History is empty, so no gap stands for it.
            if !RecentShelf.latest(history).isEmpty {
              RecentShelf(search: { router.show(.search($0)) }, more: { router.show(.history()) })
                .padding(.top, WSTokens.Space.sm)
            }
          }
        }
      }
    case .world:
      if !communities.isEmpty {
        // Communities, its chevron to all of them; beneath, the places or the groups online as
        // chips, with the search of the places at the row's end; then, for the places, every
        // region a row of its own, the person's own first and then by nearness, each named with a
        // chevron to the communities narrowed to it, as the Library's shelves lead to theirs.
        row(
          "Communities", lede: "Submitters gather in cities around the world and in groups online.",
          more: { router.show(.communities) },
          // A step more room than chips take under a heading, as the site's home gives it: the
          // switch is a control, and close under the line it read as part of the title.
          gap: WSTokens.Space.md
        ) {
          VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
            HStack(spacing: WSTokens.Space.sm) {
              if !groupsOnline.isEmpty {
                // As the site's home chooses them (`Segmented`).
                Segmented(
                  choices: [
                    RowChoice(id: CommunitiesHome.Kind.physical, title: String(localized: "Physical")),
                    RowChoice(id: CommunitiesHome.Kind.online, title: String(localized: "Online")),
                  ],
                  chosen: gathering
                ) { next in
                  Packs.engaged()
                  choose(.world) { gathering = next }
                }
              }
              Spacer(minLength: 0)
              Button("Search communities", systemImage: "magnifyingglass") {
                Packs.engaged()
                searchingCommunities = true
              }
                .labelStyle(.iconOnly)
                .glassAction(size: .regular)
                .buttonBorderShape(.circle)
            }
            .pageMargins()
            switching(gathering, in: .world) {
              if gathering == .online, !groupsOnline.isEmpty {
                VStack(spacing: 0) {
                  ForEach(groupsOnline) { group in
                    Button { router.show(.onlineGroup(group)) } label: { OnlineRow(group: group) }
                      .buttonStyle(.plain)
                      .arrives()
                    if group.id != groupsOnline.last?.id { Divider() }
                  }
                }
                .pageMargins()
              } else {
                // The person's own area open with its cards and every other folded under its name,
                // each opening and folding in place under the chevron at its title's end, as
                // the site's home page folds its areas, so the row is about where they are. Where
                // nothing places them, the first area alone starts open; Communities opens every one.
                let home = homeArea ?? nearAreas.first.map { Community.areaID(of: $0.items) }
                // Those within a drive of the kept city carry Nearby, as on Communities.
                let near = Set(LocalStore.shared.contents.place.map { Community.near(communities, to: $0) }?.map(\.id) ?? [])
                VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
                  ForEach(nearAreas, id: \.title) { region in
                    let id = Community.areaID(of: region.items)
                    let starts = home == id
                    let open = turnedAreas.contains(id) ? !starts : starts
                    // In a region of many countries a card says its country where it would say
                    // its state, as Communities' own rows have it.
                    let named = !Community.isCountryArea(of: region.items)
                    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
                      // The name, and close beneath it the region in one plain line, as
                      // Communities' own regions carry it, open or folded.
                      VStack(alignment: .leading, spacing: 0) {
                      Button {
                        Packs.engaged()
                        withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) {
                          if turnedAreas.contains(id) { turnedAreas.remove(id) } else { turnedAreas.insert(id) }
                        }
                      } label: {
                        HStack {
                          RegionTitle(title: region.title, role: WSTokens.Role.heading)
                          Spacer(minLength: WSTokens.Space.sm)
                          Image(systemName: "chevron.down")
                            .role(WSTokens.Role.heading, weight: .semibold)
                            .imageScale(.small)
                            .foregroundStyle(WSTokens.Color.accent)
                            .rotationEffect(.degrees(open ? 0 : -90))
                        }
                        .contentShape(Rectangle())
                      }
                      .buttonStyle(.plain)
                      .pageMargins()
                      .accessibilityAddTraits(.isHeader)
                      .accessibilityLabel(region.title)
                      .accessibilityValue(open ? String(localized: "Expanded") : String(localized: "Collapsed"))
                      // Outside the heading's button, so "9 more" is a link of its own: it raises
                      // the region's full list (`CommunitySearch`).
                      if let summary = RegionTitle.summary(of: region.items) {
                        Text(CommunitiesHome.sentence(summary))
                          .role(WSTokens.Role.body, weight: .light)
                          .foregroundStyle(WSTokens.Color.ink2)
                          .environment(\.openURL, OpenURLAction { _ in
                            Packs.engaged()
                            seeingAll = CommunitiesHome.Directory(focus: id)
                            return .handled
                          })
                          .pageMargins()
                      }
                      }
                      if open {
                        // Communities that share a vicinity are one card, as the site's shelves
                        // set them (`listedPlaces`), opening the vicinity, or its one place.
                        // Every card measured, so the row keeps its height as regions open.
                        Shelf(size: .cards, even: true) {
                          ForEach(Community.listed(region.items)) { listed in
                            switch listed {
                            case .community(let community):
                              Button { router.show(.community(community.id)) } label: {
                                CommunityCard(
                                  community: community, near: near.contains(community.id),
                                  yours: community.id == session.profile?.communityID, named: named
                                )
                              }
                              .cardLink()
                              .shelfItem(.cards)
                            case .vicinity(let vicinity, let members):
                              Button { router.show(.community(members.count == 1 ? members[0].id : vicinity.id)) } label: {
                                CommunityCard(
                                  vicinity: vicinity, members: members,
                                  near: members.contains { near.contains($0.id) },
                                  yours: members.contains { $0.id == session.profile?.communityID }
                                )
                              }
                              .cardLink()
                              .shelfItem(.cards)
                            }
                          }
                        }
                      }
                    }
                  }
                  // Under the last region, the way the list grows, as the site's home closes it.
                  growing
                }
              }
            }
          }
        }
      }
    case .topics:
      if !subjects.topics.isEmpty {
        // The heading opens the directory; the shuffle draws from all of it, the new tiles coming
        // in at the row's start as a chip's row does.
        row(
          "Topics", more: { router.show(.topics) },
          shuffle: (subjects.directory?.count ?? 0) > 1 ? { choose(.topics) { subjects.shuffle() } } : nil,
          gap: WSTokens.Space.md
        ) {
          switching(subjects.draws, in: .topics) { SubjectWall(subjects: subjects.topics) }
        }
      }
    case .library:
      if !libraryShelves.isEmpty {
        row(
          "Library", lede: "Books, archives and community writing, with their original sources and their text.",
          more: { router.show(.library()) },
          search: {
            Packs.engaged()
            searchingLibrary = true
          },
          // The first shelf's name stands as far under the line as each shelf stands under the
          // one before, so Books reads as one of the shelves rather than part of the heading.
          gap: WSTokens.Space.lg
        ) {
          // Each shelf a row of its own, named by the shelf (Books, Research, Quran Talk Blog,
          // Sermons), its works drawn by what they are, as the Library's own front sets them.
          VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
            ForEach(libraryShelves, id: \.shelf.id) { section, shelf, works in
              VStack(alignment: .leading, spacing: WSTokens.Space.md) {
                ShelfHeader(title: shelf.title) {
                  router.show(.library(section: section.shelf.slug, series: shelf.id == section.shelf.id ? nil : shelf.slug))
                }
                WorkShelf(works: works, extras: library?.extras ?? WorkExtras())
              }
            }
          }
        }
      }
    case .about:
      AboutSection()
    }
  }


  /// The Library's shelves Explore shows: every visible one with works but scripture's, which the
  /// book's row above already holds; a reduced one stands in the Library alone.
  private var libraryShelves: [(section: LibrarySection, shelf: LibraryShelf, works: [Work])] {
    library?.shelves(leaving: ["scripture"], front: true) ?? []
  }

  /// The areas with communities, the person's own first (`Community.byNearness`): the area of
  /// their community, else nearest the kept city, else holding the phone's region.
  /// The area that is the person's own, by id: the one holding their community, else the one
  /// their phone's country falls in (by the area's countries, or a community there); nil where
  /// nothing places them.
  private var homeArea: String? {
    let areas = nearAreas
    if let own = session.profile?.communityID,
      let mine = areas.first(where: { $0.items.contains { $0.id == own } }) {
      return Community.areaID(of: mine.items)
    }
    guard let region = Locale.current.region?.identifier.uppercased() else { return nil }
    let held = Set(areas.map { Community.areaID(of: $0.items) })
    if let area = Community.areas.first(where: { ($0.countries ?? []).contains(region) }), held.contains(area.id) {
      return area.id
    }
    return areas.first { $0.items.contains { $0.country.uppercased() == region } }.map { Community.areaID(of: $0.items) }
  }

  private var nearAreas: [(title: String, items: [Community])] {
    Community.byNearness(
      communities, to: LocalStore.shared.contents.place, own: session.profile?.communityID,
      country: Locale.current.region?.identifier
    )
  }

  /// What a row's chip changes to, its new cards marked to rise in and the chip's glass moving
  /// with it.
  private func choose(_ section: Section, _ change: () -> Void) {
    switched[section] = Arrival()
    withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast), change)
  }

  /// A row's shelf for the choice made (`SwitchedRow`): the one before leaves at once and the new
  /// one comes in at its start, its cards rising in one after another.
  private func switching<ID: Hashable, Content: View>(
    _ choice: ID, in section: Section, @ViewBuilder content: () -> Content
  ) -> some View {
    SwitchedRow(choice: choice, arrival: switched[section], content: content)
  }

  /// Whether a section has anything to show, so the bands alternate over those that do.
  private func shows(_ section: Section) -> Bool {
    switch section {
    case .book: catalog.chapters.value != nil
    case .world: !communities.isEmpty
    case .topics: !subjects.topics.isEmpty
    case .library: !libraryShelves.isEmpty
    case .about: true
    }
  }

  /// A section: its heading, and close beneath it what it holds, its chips first where it has
  /// them, so the two read as one.
  /// A section: its heading, with a line beneath it where the site's home gives one (`lede`), in
  /// the heading's size at the light weight and the second ink, then its row, close beneath where it opens on chips;
  /// `gap` sets it further down where it opens on a control (Communities' switch) or a heading of
  /// its own (the Library's shelves).
  private func row<Content: View>(
    _ title: LocalizedStringKey, lede: LocalizedStringKey? = nil, more: (() -> Void)? = nil,
    search: (() -> Void)? = nil, shuffle: (() -> Void)? = nil, gap: CGFloat = WSTokens.Space.sm, @ViewBuilder content: () -> Content
  ) -> some View {
    VStack(alignment: .leading, spacing: gap) {
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        SectionHeader(title: title, more: more, search: search, shuffle: shuffle)
        if let lede {
          Text(lede)
            .role(WSTokens.Role.heading, weight: .light)
            .foregroundStyle(WSTokens.Color.ink2)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .pageMargins()
        }
      }
      content()
    }
  }

  /// The foot of the communities, under the last region, as the site's home closes them
  /// (`COMMUNITIES_GROWING`): the list grows, and the address to write to add one, as the link;
  /// then View the full list, its arrow a character of the link (`COMMUNITIES_FULL_LIST`), which opens Communities
  /// here, on Explore's stack, rather than the site.
  private var growing: some View {
    var write = AttributedString(localized: "Write to us")
    write.link = URL(string: "mailto:\(AppConfig.contactEmail)")
    var full = AttributedString(localized: "View the full list →")
    full.link = Self.fullList
    let words = AttributedString(localized: "The list grows as more communities join, and more for gathering together is on the way. ")
      + write + AttributedString(localized: " to add yours. ") + full
    return Text(words)
      .role(WSTokens.Role.caption)
      .foregroundStyle(WSTokens.Color.ink2)
      .linkInk()
      .environment(\.openURL, OpenURLAction { url in
        guard url == Self.fullList else { return .systemAction }
        router.show(.communities)
        return .handled
      })
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      .pageMargins()
  }

  /// The full list's link in the foot, caught before it leaves the app.
  private static let fullList = URL(string: "wikisubmission-communities:all")!
}

/// SubmissionAI's section, on Explore and at the foot of the Quran tab: the way in, Search's card
/// for it (`WayCard`), which says what the section is, so no heading stands over it; then the
/// day's questions close beneath it as the site's home sets them, one row of chips that drifts,
/// faded at both ends, a question waiting in the field for the reader to send or change. The
/// account's chats stand in Recent (`RecentShelf`), and the way to them all on Search (`ChatsPill`).
struct AskSection: View {
  @Environment(\.colorScheme) private var scheme
  @Environment(Router.self) private var router
  /// The day's questions, dealt once in a new order for this showing of the section.
  @State private var questions: [String] = []
  /// When the questions landed after a wait, so they come in rather than appear.
  @State private var arrival: Arrival?

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      lead
      if !questions.isEmpty {
        // Outlined, things to try, under the way in on the glass.
        // One row that loops rather than a wall of three, so the section stays light.
        Bricks(items: questions, rows: 1, weight: \.count, pick: { router.show(.chat(draft: $0)) }, chip: { question in
          // The sparkle before each, as the way in has it: a question for SubmissionAI.
          HStack(spacing: WSTokens.Space.xs) {
            Image(systemName: "sparkles").imageScale(.small)
            Text(question)
          }
        }, outlined: true)
        .accessibilityLabel("Questions to ask")
        .arrives()
      }
    }
    .arrival(arrival)
    // Read again each time the section comes back into view (`Suggestions.engaged`): a new day's
    // questions are dealt in place of the ones standing, and the same ones keep their order.
    .onAppear {
      Task {
        await Suggestions.shared.engaged()
        let read = Suggestions.shared.questions
        if !questions.isEmpty, !read.isEmpty, Set(read) != Set(questions) { questions = read.shuffled() }
      }
    }
    .task {
      // The questions the phone kept from the last read stand at once; only the first read on an
      // install waits on the network, and those come in rather than appear.
      Suggestions.shared.seed()
      if questions.isEmpty, !Suggestions.shared.questions.isEmpty {
        questions = Suggestions.shared.questions.shuffled()
      }
      let waited = questions.isEmpty
      await Suggestions.shared.load()
      if questions.isEmpty {
        if waited { arrival = Arrival() }
        questions = Suggestions.shared.questions.shuffled()
      }
    }
  }

  /// The way into the chat, Search's card for it (`WayCard`): the sparkle and the name on the
  /// backdrop, compact, saying what the section is with no heading over it. A press opens the chat
  /// on its invitation, the day's questions in view and the keyboard down until the field is
  /// tapped: a new chat with nothing to go on reads its questions first.
  private var lead: some View {
    Button { router.show(.chat()) } label: {
      WayCard(symbol: "sparkles", title: String(localized: "Ask SubmissionAI")) {
        Backdrop(prominence: scheme == .light ? 3 : 2.5, fade: false)
      }
    }
    .cardLink()
    .accessibilityLabel("Ask SubmissionAI")
    .pageMargins()
  }
}

#Preview { NavigationStack { ExploreHome() }.previewEnvironment() }
