import SwiftUI
import WSTokens

/// Search, its own room as Apple Music keeps it (docs/Rules/ios.md): the field is the system's,
/// what is found is the system's list, and a row opens on a tap. It is the site's one search
/// (`docs/Features/search.md`): one field over every body of material the site holds, Everything
/// or one of the Library's sections (the scope, a menu in the bar), ranked by meaning as well as
/// by words through the ai service, with SubmissionAI's overview above where it judges one
/// useful. A scope is entered from the results (More in Books) and left from the filter row or
/// the empty page; there is no menu for it. Beneath the query, one line says what the search is
/// doing, and the results arrive whole: Best matches with its count (the Library's works the
/// query names by title or credit, as shelf cards, outside Scripture; the suras the query names;
/// then under Everything the top match and each body of material with its best few, or in a scope
/// the closest thirty), each body as a filter of its own, searched whole when chosen, and in
/// Scripture the complete word search beneath (Verses, Subtitles, Footnotes, Appendices, which hold
/// the introduction too), each a filter of its own with no count. A verse or a sura named outright
/// opens at once; several references set out as passages.
/// Before a search, the recent searches and a few to try in the scope, with the way to ask
/// (`BeforeSearch`); the book's themes, figures and topics are the Quran's front's.
/// Opening the tab never raises the keyboard; the field waits to be touched. Select, in the bar's More or
/// a verse's long press, chooses verses among the results, from any set, as the reader's Select
/// does, and acts on them from the bar at the foot: copy, share, read as text, ask.
struct SearchHome: View {
  @Environment(\.pageMargin) private var margin
  @Environment(\.openURL) private var openURL
  @Environment(Router.self) private var router
  @Environment(Player.self) private var player
  @Environment(Session.self) private var session
  @State private var query = ""
  /// Whether the field is active, set from the search glyph in Explore's and the Quran's bars.
  @State private var searching = false
  @AppStorage(AIConsent.key) private var aiPermission = ""
  @State private var showsAIConsent = false
  @State private var searched: String?
  @State private var scope = Scope.everything.id
  /// The ranked search over the library in the scope.
  @State private var ranked: Loadable<[RankedHit]> = .idle
  /// Each section of everything's results searched whole, once its filter is chosen: the filter
  /// shows all of the section, not the few Best matches drew from it.
  @State private var whole: [String: Loadable<[RankedHit]>] = [:]
  /// Under Everything, each section's whole count as the search gave it, for its filter.
  /// The Quran's complete word search, in Scripture.
  @State private var own: Loadable<SearchResults> = .idle
  /// The Library's works the query names by title or credit, under Everything or a Library section
  /// (`works` on the site): a work the index does not read, a Quran edition or a file with no
  /// text, is found by its name.
  @State private var works: Loadable<[Work]> = .idle
  /// The topics, themes and figures, read once, for a search to name a few (`topicsNamed`).
  @State private var subjects: [LibraryAPI.Topic] = []
  /// Whether the word search runs outside Scripture, in place of a ranked search that could not
  /// be made (no connection) while the phone holds the Quran.
  @State private var wordsInstead = false
  @State private var passages: [(ref: SearchQuery.Reference, verses: [Verse])] = []
  /// When the results or the passages came, so their cards rise in one after another then, and
  /// only then (`Arrival`).
  @State private var arrival: Arrival?
  @State private var overview: Overview?
  @State private var overviewSettled = false
  /// The search arrives whole: nothing is shown until it is in and, for a moment more, the
  /// overview has had its chance.
  @State private var revealed = false
  @State private var reading = false
  @State private var slow = false
  @State private var filter: String?
  @State private var order: Order = .relevance
  @State private var rows = 100
  @State private var about: VerseKey?
  /// Whether results are being chosen, and those chosen with the words Copy takes for each, held
  /// as they were found, in the order chosen, since the set they came from may be left for another.
  @State private var selecting = false
  @State private var chosen: [ChosenResult] = []
  @State private var copiedChosen = false
  /// Words shown as plain text, a verse's or the chosen verses'.
  @State private var shown: ShownText?
  /// The search under way, so a new one ends it.
  @State private var current = UUID()
  /// The requests of the run in hand, cancelled when another run begins, so a search passed over
  /// stops asking the service (its overview spends the allowance) rather than only being ignored.
  /// The run's own task is left to end on its token: it reads the shared catalog, which a
  /// cancelled read would mark as failed.
  @State private var running: [Task<Void, Never>] = []
  @State private var started = Date.now
  private let catalog = Catalog.shared
  private let settings = ReaderSettings.shared
  private let scopes = Scopes.shared

  /// How a set of word matches is ordered: the closest first, or as they stand in the Quran.
  enum Order: String, CaseIterable {
    case relevance, verses
    var label: String { self == .relevance ? "Relevance" : "Verse order" }
  }

  /// The order, at the filters' trailing end while a set it orders is chosen, as the site's row
  /// sets it: the closest first, or as they stand in the Quran.
  private var orderMenu: some View {
    Menu {
      Picker("Order", selection: $order) {
        ForEach(Order.allCases, id: \.self) { Text($0.label).tag($0) }
      }
    } label: {
      HStack(spacing: WSTokens.Space.xs) {
        Image(systemName: "arrow.up.arrow.down").imageScale(.small).accessibilityHidden(true)
        Text(order.label)
      }
    }
    .chip(selected: false)
    .accessibilityLabel("Order: \(order.label)")
  }

  /// What stands pinned under the field: the filters once the results show, and while the search
  /// runs, the places it looks in, where its filters will stand. Its own property, so the list's
  /// long run of modifiers stays one the compiler reads in time.
  @ViewBuilder private var pinned: some View {
    if let searched, passages.isEmpty {
      if revealed {
        filtersIfAny(results(searched))
      } else {
        SearchingPlaces(places: places(searched), landed: done)
          .padding(.top, -WSTokens.Space.sm)
      }
    }
  }

  @ViewBuilder private func filtersIfAny(_ outcome: Results) -> some View {
    if !outcome.nothing, showsFilters(outcome) { filters(outcome) }
  }

  /// The places a search runs in, as its filters will name them: once it is in, the filters
  /// themselves, settled; before, Best matches and, under Everything, every body of material.
  private func places(_ searched: String) -> [SearchingPlaces.Place] {
    if done {
      return results(searched).options.map { SearchingPlaces.Place(id: $0.id, label: $0.label, count: $0.count, opens: $0.opens) }
    }
    let bodies = everything
      ? scopes.all.filter { $0.id != Scope.everything.id }.map { SearchingPlaces.Place(id: $0.id, label: $0.label, opens: true) }
      : []
    return [SearchingPlaces.Place(id: Self.best, label: String(localized: "Best matches"))] + bodies
  }

  /// Whether Select stands in the bar beside SubmissionAI (`Router.searchSelect`): results that
  /// hold something to choose, while nothing is being chosen.
  private var selectable: Bool { searched != nil && hasChoices && !selecting }

  /// The filter for the closest matches and the suras a query names, ahead of every other set.
  private static let best = "best"
  /// The top of the results, under the filters and the overview.
  private static let top = "results"
  /// How far the filters' row fades at its trailing edge.
  private static let fade = WSTokens.Space.lg
  /// How long the reading of a query stands before the search is shown under way.
  private static let readingFor = 0.35
  /// How long a search runs before the status says it is still searching.
  private static let slowAfter = 3.0
  /// How long a search runs before what has not come in counts as failed: on a connection that
  /// trickles a read never errors, and the results' shapes would stand for good.
  private static let giveUpAfter = 15.0
  /// The least the stages stand, so the results never flash in over them.
  private static let stagedFor = 0.9
  /// How long the results wait, from the start, for the overview, so it usually arrives with them.
  private static let overviewGrace = 2.8
  /// How many of everything's results Best matches shows, the closest first.
  private static let bestCount = 10
  /// How many of each body Best matches shows under Everything, past the top match.
  private static let bodyPreview = 2
  /// How many of the word search's verses Best matches shows when they stand in for the ranked results.
  private static let closestVerses = 5
  /// How many documents a search in Scripture asks for, as the site's results page does.
  private static let scriptureCount = 10
  /// How many works by name Best matches shows, as the site's results page does.
  private static let worksCount = 6

  /// Under the title, always: the automatic placement let the field scroll away with the results,
  /// leaving a long list with no way back to the words but scrolling to its top.
  private static var fieldPlacement: SearchFieldPlacement { .navigationBarDrawer(displayMode: .always) }

  private var scripture: Bool { scope == "scripture" }
  /// Whether the word search's sets are shown: in Scripture, or in place of the ranked search.
  private var wordSearch: Bool { scripture || wordsInstead }
  private var everything: Bool { scope == Scope.everything.id }

  var body: some View {
    ScrollViewReader { reader in
      list
        // A new set lands under the filters, where its results begin, rather than wherever the
        // last set was scrolled to; at once, since a scroll animated over rows being replaced
        // stutters.
        .onChange(of: filter) {
          // The set chosen comes in as a search's results do, card after card.
          arrival = Arrival()
          DispatchQueue.main.async { reader.scrollTo(Self.top, anchor: .top) }
        }
    }
  }

  /// The list with what answers the field and the routes into Search, apart from the list's own
  /// look (`listed`): one run of modifiers this long took the compiler past its time.
  private var list: some View {
    listed
      .onSubmit(of: AppSearch.usesInlineField ? .text : .search) { run(query) }
      // An emptied field starts afresh: the search goes, and with it a narrowing to one place,
      // which held on unseen under the empty field.
      .onChange(of: query) { _, text in
        guard text.isEmpty else { return }
        searched = nil
        scope = Scope.everything.id
      }
      // A new scope searches again where a search is made.
      .onChange(of: scope) {
        if let searched { run(searched) }
      }
      // The search glyph in another room's bar: the field takes the keyboard once the room shows.
      .onChange(of: router.searchFocus, initial: true) { _, asked in
        guard asked else { return }
        router.searchFocus = false
        Task { await AppSearch.activate($searching) }
      }
      .onChange(of: router.pendingSearch, initial: true) { _, pending in
        guard let pending else { return }
        router.pendingSearch = nil
        query = pending
        run(pending)
      }
      .sheet(isPresented: $showsAIConsent) { AIConsentSheet() }
      .onChange(of: aiPermission) {
        if let searched { run(searched, opens: false) }
      }
      .sheet(item: $about) { key in
        NavigationStack { VerseSheet(key: key) }
          .environment(player).environment(router).environment(session)
          .presentationDetents([.medium, .large])
      }
      .textSheet($shown)
      // A new search, or none, ends the choosing: the results it was made among are gone.
      .onChange(of: searched) { endSelecting() }
      .onChange(of: chosen) { copiedChosen = false }
      .task {
        await scopes.load()
        await catalog.load()
        await catalog.loadDocuments()
        await Music.shared.load()
        subjects = await LibraryAPI.subjects()
      }
  }

  /// The list, its look, its bar and its field.
  private var listed: some View {
    List {
      if AppSearch.usesInlineField, !query.isEmpty, query != searched { suggestionRows }
      if let searched { found(searched) } else { before }
    }
    .arrival(arrival)
    .listStyle(.plain)
    // Every row sits on the page: a row left to the system's own ground showed as a band that
    // alternated with the rows that had cleared theirs.
    .listRowBackground(WSTokens.Color.page)
    .environment(\.defaultMinListHeaderHeight, 0)
    // So the zero-height anchor a new set lands on (`top`) takes no room.
    .environment(\.defaultMinListRowHeight, 0)
    .pageBackground()
    .scrollDismissesKeyboard(.immediately)
    .navigationTitle("Search")
    .toolbar {
      if selecting { selectionBar }
    }
    // Select stands in the bar the room draws, beside SubmissionAI, so the person's avatar keeps
    // the trailing end.
    .onChange(of: selectable, initial: true) { _, can in offerSelect(can) }
    .onDisappear { router.searchSelect = nil }
    // The tab bar steps aside while choosing, as the reader's does, or it covered the selection's
    // actions at the foot.
    .toolbar(selecting ? .hidden : .automatic, for: .tabBar)
    // The filters stay under the field as the results scroll, so another set is never a scroll
    // back to the top away.
    .pinnedBar(opaque: AppSearch.usesInlineField) { pinned }
    // The field stands under the title and stays there as the results scroll.
    .appSearchable(
      text: $query, isPresented: $searching, placement: Self.fieldPlacement,
      prompt: Text("Words, a phrase, 2:255, or a sura")
    )
    .appSearchEdges()
    .listSectionSpacing(.compact)
    .appSearchSuggestions {
      if query != searched { suggestionRows }
    }
  }

  /// What the words typed may mean, each a row that takes it; the keyboard goes down as one is
  /// chosen, or Return sent the search a second time.
  private var suggestionRows: some View {
    ForEach(Suggestion.list(for: query, scope: scope)) { suggestion in
      SuggestionRow(suggestion: suggestion, scopeLabel: scopeLabel) { chooseSuggestion(suggestion) }
    }
  }

  private func chooseSuggestion(_ suggestion: Suggestion) {
    AppSearch.lowerKeyboard()
    take(suggestion)
  }

  /// Select in the room's bar while the results hold a verse to choose (`selectable`), else none.
  private func offerSelect(_ can: Bool) {
    if can {
      router.searchSelect = { selecting = true }
    } else {
      router.searchSelect = nil
    }
  }

  /// Where a search runs, as the field's rows say it.
  private var scopeLabel: String {
    return everything ? String(localized: "Everything") : String(localized: "In \(scopes.scope(scope).label)")
  }

  // MARK: Before typing

  /// What stands under an idle field, and what the field offers once it is active (`BeforeSearch`).
  private var before: some View {
    BeforeSearch(
      scope: $scope, scopeLabel: scopeLabel,
      run: { example in
        query = example
        run(example)
      },
      // A new chat in the scope, on its invitation, the keyboard down until the field is tapped.
      ask: { router.show(.chat(scope: scope)) },
      moreRecents: { router.show(.history()) }
    )
  }

  // MARK: Results

  /// What a search shows: the passages it named; else the status line, then, once the search is
  /// in, the overview, the filters and the set chosen. A verse or a sura named outright never
  /// reaches here: submitting it opens it (`SearchQuery.destination`).
  @ViewBuilder
  private func found(_ searched: String) -> some View {
    if !passages.isEmpty {
      ForEach(passages, id: \.ref) { passage in passageSection(passage.ref, passage.verses) }
    } else {
      let outcome = results(searched)
      let (hits, suras, sets, failed, bodies, nothing, chosen) = (
        outcome.hits, outcome.suras, outcome.sets, outcome.failed, outcome.bodies, outcome.nothing, outcome.chosen
      )
      let phase = stage(nothing: nothing, failed: failed)
      Section {
        // The line stands only while there is work to show, and goes once the search is in:
        // results say what was searched, and an empty search is a state of its own.
        if phase == .failed {
          StatusRow(stage: phase, words: statusWords(searched, nothing: nothing, failed: failed))
            .padding(.top, WSTokens.Space.xs)
        } else if phase != .done, phase != .nothing {
          // Under way, the results' shapes; the stage is said to VoiceOver alone, the places
          // searched showing it to the eye (`SearchingPlaces`).
          ResultShapes()
            .padding(.top, WSTokens.Space.sm)
            .accessibilityElement()
            .accessibilityLabel(statusWords(searched, nothing: nothing, failed: failed))
            .accessibilityAddTraits(.updatesFrequently)
        }
        if nothing {
          WaysOn(
            query: searched, scope: scope, aiAllowed: AIConsent.allowed(),
            everything: { scope = Scope.everything.id }, ask: { ask(searched) },
            turnOnAI: { showsAIConsent = true }
          ) { run($0) }
        }
      }
      .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: phase)
      .listSectionSpacing(0)
      .listRowSeparator(.hidden)
      .listRowInsets(EdgeInsets(top: WSTokens.Space.sm, leading: margin, bottom: WSTokens.Space.sm, trailing: margin))
      if revealed, !nothing {
        if let overview {
          OverviewSection(overview: overview, open: { about = $0 }, openDocument: { open($0) }, followUp: { router.show(.chat(scope: scope, typing: true, opening: overview.opening(searched))) })
        }
        // Where a new set lands (`body`): the results' top, past the overview, which a hairline
        // parts from them with room on either side.
        Section {
          Group {
            if overview != nil {
              // A drawn hairline: a row lays its content out in a row, where a Divider stands
              // upright.
              Rectangle().fill(WSTokens.Color.hairline1)
                .frame(maxWidth: .infinity)
                .frame(height: WSTokens.hairline)
                .padding(.vertical, WSTokens.Space.md)
            } else {
              Color.clear.frame(height: 0)
            }
          }
          .id(Self.top)
          .listRowInsets(EdgeInsets(top: 0, leading: margin, bottom: 0, trailing: margin))
          .listRowSeparator(.hidden)
          .listRowBackground(WSTokens.Color.page)
        }
        .listSectionSpacing(0)
        if chosen == Self.best {
          best(searched, hits: hits, closest: outcome.closest, failed: failed, works: outcome.works, suras: suras, topics: outcome.topics, bodies: bodies, sets: sets)
        } else if let body = bodies.first(where: { $0.body == chosen }) {
          let all = whole[body.body]?.value
          Section {
            // Its few from Best matches until the whole section is in.
            ForEach(all ?? body.hits) { card($0) }
            if let all, all.count >= 30 {
              Text("The closest 30. Add a word to narrow the search.")
                .role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
                .listRowSeparator(.hidden)
            }
            moreIn(body.body, shownWhole: all != nil)
          }
          .task(id: "\(current) \(body.body)") { await searchWhole(body.body) }
        } else if let set = sets.first(where: { $0.rawValue == chosen }), let results = own.value {
          Section {
            wordHits(results, set)
            more(results, set)
          }
        }
      }
    }
  }

  /// What a search found, as both the list and the filters above it read it.
  private struct Results {
    let hits: [RankedHit]
    let works: [Work]
    let suras: [Chapter]
    let topics: [LibraryAPI.Topic]
    let sets: [Segment]
    /// The word search's closest verses, in Best matches where no ranked results stand.
    let closest: [Hit]
    let failed: Bool
    let bodies: [(body: String, hits: [RankedHit])]
    let nothing: Bool
    let options: [FilterOption]
    let chosen: String
  }

  private func results(_ searched: String) -> Results {
    let hits = ranked.value ?? []
    let works = self.works.value ?? []
    let suras = scripture || everything ? (own.value?.suras ?? named(searched)) : []
    // The topics the words name, a few, under Everything, as the site's search names them.
    let topics = everything ? SearchQuery.topicsNamed(subjects, searched) : []
    let sets = wordSearch ? Segment.allCases.filter { $0 != .best && (own.value?.count($0) ?? 0) > 0 } : []
    // A ranking by meaning that could not be made (no connection) says nothing while the word
    // matches stand: the sets show at once, the first of them chosen.
    let failed = sets.isEmpty && { if case .failed = ranked { true } else { false } }()
    let bodies = everything ? RankedHit.byBody(hits) : []
    // With AI off, or the ranking out of reach, the word search's closest verses stand in Best
    // matches for the ranked results, so a search answers before a set is chosen.
    let closest = hits.isEmpty && sets.contains(.verses) ? Array((own.value?.verses ?? []).sorted { $0.score > $1.score }.prefix(Self.closestVerses)) : []
    let nothing = revealed && hits.isEmpty && !failed && works.isEmpty && suras.isEmpty && topics.isEmpty && sets.isEmpty
    let options = filterOptions(hits: hits, failed: failed, works: works, named: suras.count + topics.count + closest.count, bodies: bodies, sets: sets)
    let chosen = filter.flatMap { id in options.contains { $0.id == id } ? id : nil } ?? options.first?.id ?? Self.best
    return Results(hits: hits, works: works, suras: suras, topics: topics, sets: sets, closest: closest, failed: failed, bodies: bodies, nothing: nothing, options: options, chosen: chosen)
  }

  /// A row of one stands for its count alone: how much the search found. With AI off the row also
  /// carries the way to the overview, so it stands for that too.
  private func showsFilters(_ results: Results) -> Bool {
    results.options.count > 1 || results.options.first?.count != nil || !AIConsent.allowed()
  }

  /// The sets as one row of chips pinned under the field, sideways when they run past the screen:
  /// the scope a search is narrowed to first, with the way back to everything; Best matches, each
  /// body of material, each set of the word search with its count, the chosen one solid and kept
  /// in view.
  private func filters(_ results: Results) -> some View {
    let ordered = results.sets.contains { $0.rawValue == results.chosen }
    return ScrollViewReader { row in
      ScrollView(.horizontal) {
        HStack(spacing: WSTokens.Space.xs) {
          if !everything {
            Button { scope = Scope.everything.id } label: {
              Label(scopes.scope(scope).label, systemImage: "xmark")
                .labelStyle(TrailingIcon())
            }
            .chip(selected: false)
            .accessibilityLabel("Searching in \(scopes.scope(scope).label). Search everything")
          }
          ForEach(results.options) { option in
            let chosen = option.id == results.chosen
            Button { choose(option.id) } label: {
              HStack(spacing: WSTokens.Space.xs) {
                Text(option.label)
                if let count = option.count { Text("\(count)").monospacedDigit().opacity(0.7) }
                // A set searched on its own: a magnifier, turned to a filled check once chosen.
                if option.opens {
                  Image(systemName: chosen ? "checkmark.circle.fill" : "magnifyingglass")
                    .imageScale(.small)
                    .contentTransition(.symbolEffect(.replace))
                    .accessibilityHidden(true)
                }
              }
            }
            .chip(selected: chosen)
            .accessibilityAddTraits(chosen ? .isSelected : [])
            .id(option.id)
          }
          // With AI off, the overview it would write ends the row in the accent; choosing it asks
          // to turn AI on, and the search runs again once it is.
          if !AIConsent.allowed() {
            // Laid out as the other chips are: a bare Label here draws as its glyph alone,
            // stretched to the row's height.
            Button { showsAIConsent = true } label: {
              HStack(spacing: WSTokens.Space.xs) {
                Image(systemName: "sparkles")
                Text("AI overview")
              }
            }
            // The row's one way on rather than a choice among its sets, so the accent leads it.
            .primaryAction(size: .small)
            .accessibilityHint("Turns on AI features")
          }
          if ordered { orderMenu }
        }
        .padding(.leading, margin)
        // Past the fade, so the last chip comes clear of it at the row's end.
        .padding(.trailing, Self.fade)
        // Room for a pressed chip's swell, which the mask would cut.
        .padding(.vertical, WSTokens.Space.xs)
      }
      .scrollIndicators(.hidden)
      .bareScrollEdges()
      // The row fades out at the trailing edge rather than being cut there.
      .mask {
        HStack(spacing: 0) {
          Rectangle()
          LinearGradient(colors: [.black, .clear], startPoint: .leading, endPoint: .trailing)
            .frame(width: Self.fade)
        }
      }
      // Close under the field, as one bar with it: the bar's own margin under the field stands
      // above, so the row's room for a swell is taken back and a little more. After the mask,
      // which would cut what rises.
      .padding(.top, -WSTokens.Space.sm)
      // A set chosen from further down the page (All of) is brought into the row's view.
      .onChange(of: results.chosen) { _, chosen in
        withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { row.scrollTo(chosen, anchor: .center) }
      }
    }

  }

  struct FilterOption: Identifiable {
    let id: String
    let label: String
    var count: Int?
    /// A way into a set of its own, marked with a chevron that turns to a check once chosen.
    var opens = false
  }

  /// Best matches while it holds something, or says why it does not, with how many it holds;
  /// then each body of material that answered, then each set of the word search that found
  /// something, each a way in by its name and a chevron with no count: a section's count under
  /// Everything was the few Best matches drew from it, and grew once it was searched whole.
  private func filterOptions(hits: [RankedHit], failed: Bool, works: [Work], named: Int, bodies: [(body: String, hits: [RankedHit])], sets: [Segment]) -> [FilterOption] {
    var options: [FilterOption] = []
    if !works.isEmpty || named > 0 || !hits.isEmpty || failed || sets.isEmpty {
      let best = works.count + named + hits.count
      options.append(FilterOption(id: Self.best, label: String(localized: "Best matches"), count: best > 0 ? best : nil))
    }
    options += bodies.map { FilterOption(id: $0.body, label: RankedHit.title(of: $0.body), opens: true) }
    options += sets.map { FilterOption(id: $0.rawValue, label: $0.label, opens: true) }
    return options
  }

  /// Best matches: the works the query names, as a shelf of the Library's cards, and the suras it
  /// names, then a search that failed with Try again, then under Everything the closest result
  /// alone and each body with its best few and the way to all of it, or in a scope the closest
  /// results as one list.
  @ViewBuilder
  private func best(_ searched: String, hits: [RankedHit], closest: [Hit], failed: Bool, works: [Work], suras: [Chapter], topics: [LibraryAPI.Topic], bodies: [(body: String, hits: [RankedHit])], sets: [Segment]) -> some View {
    if !works.isEmpty {
      TitledSection {
        SectionTitle(text: String(localized: "Works"))
      } rows: {
        // The shelf reaches the screen's edges, its cards on the page's margin, as the Library's.
        WorkShelf(works: works, extras: WorkExtras())
          .listRowInsets(EdgeInsets(top: 0, leading: 0, bottom: WSTokens.Space.sm, trailing: 0))
          .listRowSeparator(.hidden)
          .listRowBackground(WSTokens.Color.page)
      }
    }
    if !suras.isEmpty {
      TitledSection {
        SectionTitle(text: String(localized: "Suras"))
      } rows: {
        ForEach(suras) { sura in
          Button { open(.sura(sura.chapterNumber)) } label: { SuraRow(chapter: sura) }.buttonStyle(.plain)
            .contextMenu { SuraMenu(chapter: sura) }
            .arrives()
        }
      }
    }
    if !topics.isEmpty {
      TitledSection {
        SectionTitle(text: String(localized: "Topics"))
      } rows: {
        // As the Quran tab's subjects stand: a row of plain tiles in the subjects' tones, set as
        // Works' shelf is here.
        Shelf(size: .tiles) {
          ForEach(Array(topics.enumerated()), id: \.element.id) { index, topic in
            Button { open(.topic(topic.slug)) } label: {
              TopicTile(title: topic.title, tone: SubjectTones.tone(index))
            }
            .cardLink()
            .shelfItem(.tiles)
            .arrives()
          }
        }
        .listRowInsets(EdgeInsets(top: 0, leading: 0, bottom: WSTokens.Space.sm, trailing: 0))
        .listRowSeparator(.hidden)
        .listRowBackground(WSTokens.Color.page)
      }
    }
    if !closest.isEmpty, let found = own.value {
      TitledSection {
        SectionTitle(text: String(localized: "Verses"))
      } rows: {
        ForEach(closest) { hit in
          HitRow(
            hit: hit, segment: .verses, words: found.words,
            chosen: selecting ? isChosen(.verse(hit.key, hit.body)) : nil,
            toggle: { pick(.verse(hit.key, hit.body)) },
            open: { open(.sura(hit.chapterNumber, verse: hit.verseNumber)) }
          )
          .arrives()
          .contextMenu { if !selecting { verseMenu(hit.key, hit.body) } }
          .modifier(CardRow(margin: margin))
        }
        if found.count(.verses) > closest.count {
          Button { choose(Segment.verses.rawValue) } label: {
            Label("All \(found.count(.verses)) verses", systemImage: "arrow.right")
              .labelStyle(TrailingIcon())
          }
          .glassAction(size: .small)
          .modifier(AfterCards(margin: margin))
        }
      }
    }
    if failed {
      Section {
        Button("Try again") { run(searched, keep: true) }.glassAction(size: .regular)
          .listRowSeparator(.hidden)
      }
    }
    if scripture, !hits.isEmpty, settings.primary != .english {
      Section {
        Text("The closest matches are from the English library.")
          .role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
          .listRowSeparator(.hidden)
      }
    }
    if !hits.isEmpty, everything, bodies.count > 1 {
      let top = hits.max { $0.score < $1.score }
      if let top {
        TitledSection { SectionTitle(text: String(localized: "Top match")) } rows: { card(top) }
      }
      ForEach(bodies, id: \.body) { body in
        let rest = body.hits.filter { $0 != top }.prefix(Self.bodyPreview)
        if !rest.isEmpty {
          TitledSection {
            SectionTitle(text: RankedHit.title(of: body.body))
          } rows: {
            ForEach(Array(rest)) { card($0) }
            if body.hits.count > rest.count + (top.map { body.hits.contains($0) } == true ? 1 : 0) || Self.holdsMore(body.hits) {
              Button { choose(body.body) } label: {
                Label("All of \(RankedHit.title(of: body.body))", systemImage: "arrow.right")
                  .labelStyle(TrailingIcon())
              }
              .glassAction(size: .small)
                .modifier(AfterCards(margin: margin))
            }
          }
        }
      }
    } else if !hits.isEmpty {
      Section {
        ForEach(everything ? Array(hits.sorted { $0.score > $1.score }.prefix(Self.bestCount)) : RankedHit.inScope(hits)) { card($0) }
        if !everything, hits.count >= 30 {
          Text("The closest 30. Add a word to narrow the search.")
            .role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
            .listRowSeparator(.hidden)
        }
      }
    }
  }

  /// A result as a card in the list, on the page's margin with no row of its own.
  private func card(_ hit: RankedHit) -> some View {
    let choice = Self.choice(hit)
    return ResultCard(
      hit: hit,
      chosen: selecting ? choice.map(isChosen) : nil,
      toggle: { if let choice { pick(choice) } },
      open: follow
    )
    .contextMenu { if !selecting { resultMenu(hit) } }
    .arrives()
    .listRowSeparator(.hidden)
    .listRowBackground(WSTokens.Color.page)
    // One gap between cards, the space beneath each, so a run of them reads as one column.
    .listRowInsets(EdgeInsets(top: 0, leading: margin, bottom: WSTokens.Space.sm, trailing: margin))
  }

  /// A filter chosen. Scripture under Everything is every result in the Quran, so choosing it
  /// searches the Quran itself, every verse, subtitle, footnote and appendix its words are in,
  /// rather than the few Everything drew from it with a way on beneath.
  private func choose(_ id: String) {
    if everything, id == "scripture" {
      scope = "scripture"
      return
    }
    withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { filter = id }
  }

  /// The way on from a body: the Quran to every match of its words in Scripture, the introduction
  /// and appendices to their search there, and a section not searched whole (or that could not
  /// be) to the search narrowed to it.
  private func moreIn(_ body: String, shownWhole: Bool) -> some View {
    let target = body == RankedHit.appendices ? "scripture" : body
    let label: LocalizedStringKey = body == "scripture" ? "Every result in the Quran"
      : body == RankedHit.appendices ? "More in the appendices"
      : "More in \(RankedHit.title(of: body))"
    return Group {
      if target != RankedHit.elsewhere, !(shownWhole && body != "scripture") {
        Button { scope = target } label: {
          Label(label, systemImage: "arrow.right").labelStyle(TrailingIcon())
        }
        .glassAction(size: .small)
          .modifier(AfterCards(margin: margin))
      }
    }
  }

  /// Whether a body holds more than everything's search brought of it: each source gives its best
  /// few, so a source that gave all it may has more behind it.
  private static func holdsMore(_ hits: [RankedHit]) -> Bool {
    Dictionary(grouping: hits, by: \.source).values.contains { $0.count >= 3 }
  }

  /// A section of everything's results searched whole, once, when its filter is chosen. A
  /// section's search reaches what everything shows apart (the Quran's appendices), so only the
  /// section's own are kept.
  private func searchWhole(_ body: String) async {
    guard everything, let searched, body != RankedHit.appendices, body != RankedHit.elsewhere, whole[body] == nil else { return }
    let token = current
    whole[body] = .loading
    let found = try? await SearchService.ranked(searched, in: body)
    guard current == token else { return }
    // The rest of the section comes in beneath the few already shown, as results do.
    arrival = Arrival()
    whole[body] = found.map { .loaded($0.filter { $0.body == body }) } ?? .failed(String(localized: "Search is unavailable right now"))
  }

  @ViewBuilder
  private func wordHits(_ results: SearchResults, _ set: Segment) -> some View {
    switch set {
    case .verses, .subtitles, .footnotes:
      ForEach(sorted(list(results, set))) { hit in
        let choice = Self.choice(hit, in: set)
        HitRow(
          hit: hit, segment: set, words: results.words,
          chosen: selecting ? isChosen(choice) : nil,
          toggle: { pick(choice) },
          open: { open(.sura(hit.chapterNumber, verse: hit.verseNumber)) }
        )
        .arrives()
        .contextMenu { if !selecting { verseMenu(hit.key, hit.body, choice: choice) } }
        .modifier(CardRow(margin: margin))
      }
    case .documents:
      ForEach(results.documents) { hit in
        let route: Route = hit.appendixNumber.map { .appendix($0, block: hit.block) } ?? .introduction(block: hit.block)
        let choice = Self.choice(hit)
        DocumentRow(
          hit: hit, words: results.words,
          chosen: selecting ? isChosen(choice) : nil,
          toggle: { pick(choice) }
        ) { open(route) }
        .contextMenu {
          if !selecting {
            Button("Open", systemImage: "arrow.up.forward") { open(route) }
            Button("Copy", systemImage: "doc.on.doc") { UIPasteboard.general.string = choice.text }
            Button("Select", systemImage: "checkmark.circle") { startSelecting(with: choice) }
          }
        }
        .arrives()
        .modifier(CardRow(margin: margin))
      }
    case .best:
      EmptyView()
    }
  }

  private func list(_ results: SearchResults, _ segment: Segment) -> [Hit] {
    switch segment {
    case .verses: results.verses
    case .subtitles: results.subtitles
    case .footnotes: results.footnotes
    default: []
    }
  }

  private func sorted(_ hits: [Hit]) -> [Hit] {
    order == .relevance ? hits : hits.sorted { ($0.chapterNumber, $0.verseNumber) < ($1.chapterNumber, $1.verseNumber) }
  }

  /// When a set holds more than is shown: how many, and the way to the rest, as the last row.
  @ViewBuilder
  private func more(_ results: SearchResults, _ segment: Segment) -> some View {
    let shown = results.shown(segment), all = results.count(segment)
    if all > shown, let searched {
      HStack(spacing: WSTokens.Space.md) {
        Text("\(shown) of \(all)").role(WSTokens.Role.subhead).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
        if rows < 500 {
          Button(all <= 500 ? "Show all" : "Show 500") {
            rows = 500
            run(searched, keep: true)
          }
          .chip(selected: false)
        }
      }
      .listRowSeparator(.hidden)
    }
  }

  /// A passage named outright, as a section: the sura and the range as its heading, which opens
  /// the sura there, then its verses.
  @ViewBuilder
  private func passageSection(_ ref: SearchQuery.Reference, _ verses: [Verse]) -> some View {
    let sura = catalog.chapter(ref.chapter)
    TitledSection {
      // The heading is the way into the sura, at the passage, its chevron saying so.
      Button { open(.sura(ref.chapter, verse: ref.first)) } label: {
        HStack(spacing: WSTokens.Space.sm) {
          SectionTitle(text: "\(sura?.title ?? "Sura \(ref.chapter)") \(ref.label)")
          Spacer(minLength: 0)
          OpensChevron()
        }
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .accessibilityHint("Opens the sura at \(ref.label)")
      .arrives()
    } rows: {
      // Each verse on the reader's own card of glass (`VerseRow`), on the list's ground: its key
      // and a tap open its sheet.
      ForEach(verses) { verse in
        let words = verse.text(settings.primary)
        VerseRow(
          verse: verse, footnotes: [], live: player.current?.id == verse.key.description,
          picked: selecting ? isChosen(.verse(verse.key, words)) : about == verse.key,
          about: { if selecting { pick(.verse(verse.key, words)) } else { about = verse.key } },
          tap: { if selecting { pick(.verse(verse.key, words)) } else { about = verse.key } },
          chosen: selecting ? isChosen(.verse(verse.key, words)) : nil
        )
        .contextMenu { if !selecting { verseMenu(verse.key, words) } }
        .arrives()
        .listRowInsets(EdgeInsets(top: WSTokens.Space.xs, leading: margin, bottom: WSTokens.Space.xs, trailing: margin))
        .listRowBackground(WSTokens.Color.page)
        .listRowSeparator(.hidden)
      }
    }
  }

  // MARK: The status

  /// The suras the query names by title, where the word search is not run.
  private func named(_ query: String) -> [Chapter] {
    let phrase = SearchQuery.words(query).joined(separator: " ")
    guard !phrase.isEmpty else { return [] }
    return (catalog.chapters.value ?? []).filter {
      $0.names.contains { $0.localizedStandardContains(phrase) }
    }
  }

  private var done: Bool {
    let rankedIn = { if case .loading = ranked { false } else if case .idle = ranked { false } else { true } }()
    let ownIn = !wordSearch || { if case .loaded = own { true } else if case .failed = own { true } else { false } }()
    let worksIn = { if case .loading = works { false } else { true } }()
    return rankedIn && ownIn && worksIn
  }

  private func stage(nothing: Bool, failed: Bool) -> StatusRow.Stage {
    if nothing { return .nothing }
    if revealed, failed { return .failed }
    if reading { return .reading }
    if !done { return slow ? .slow : .searching }
    if !overviewSettled { return .writing }
    return .done
  }

  private func statusWords(_ query: String, nothing: Bool, failed: Bool) -> String {
    switch stage(nothing: nothing, failed: failed) {
    case .reading: SearchQuery.readAs(query)
    case .searching: String(localized: "Searching")
    case .slow: String(localized: "Still searching")
    case .writing: String(localized: "Writing an overview")
    // Never shown: the line goes once the search is in (`found`).
    case .done, .nothing: ""
    case .failed: String(localized: "Search is unavailable right now")
    }
  }

  // MARK: Acting

  /// Opens a result, kept in history with the search it came from.
  /// What a named topic is, beside its name, as the site's search says it.
  private func open(_ route: Route) {
    if let path = route.sitePath { History.shared.opened(path, from: searched ?? query) }
    router.show(route)
  }

  private func take(_ suggestion: Suggestion) {
    switch suggestion {
    case .verse(let key): open(.sura(key.chapter, verse: key.verse))
    case .passage(let ref): run(ref.label, opens: false)
    case .sura(let n): open(.sura(n))
    case .appendix(let n): open(.appendix(n))
    case .introduction: open(.introduction())
    case .place(let place):
      switch place {
      case .bookmarks: router.show(.bookmarks)
      case .appendices: router.show(.appendices)
      case .practices: router.open(.practices, front: true)
      case .music: router.open(.music, front: true)
      case .favorites: router.show(.favorites)
      case .library: router.show(.library())
      case .communities: router.show(.communities)
      }
    case .artist(let slug): router.show(.artist(slug))
    case .track(let id):
      // A track found plays on through every track, the Tracks list it belongs to.
      if let track = Music.shared.track(id) { Music.play(track, in: Music.shared.tracks.value ?? [track], on: player) }
    case .search(let q), .recent(let q): run(q)
    case .word(let q): run("\"\(q)\"")
    case .searchIn(let q, let other):
      scope = other
      run(q)
    case .ask(let q): ask(q)
    }
  }

  /// The chat, as its own screen, the question in its field in the scope searched, for the reader
  /// to send.
  private func ask(_ question: String) {
    router.show(.chat(scope: scope, draft: question.isEmpty ? nil : question))
  }

  // MARK: A verse's long press

  /// A result's link followed: a screen of the app's own, or the site.
  private func follow(_ link: ResultLink) {
    switch link {
    case .route(let route): open(route)
    case .site(let url): openURL(url)
    }
  }

  /// A result's long press, as a verse's in the reader: a verse's own menu where the card is a
  /// verse; else Open, Copy (its title and its words) and, where it lives on the site, Share.
  @ViewBuilder
  private func resultMenu(_ hit: RankedHit) -> some View {
    if let place = hit.places.first {
      if hit.kind == .verse, let chapter = place.at.chapter, let verse = place.at.verse {
        verseMenu(VerseKey(chapter: chapter, verse: verse), Self.unmarked(SearchQuery.versePreview(place.text).text))
      } else {
        let link = ResultLink.of(place.at)
        if let link {
          Button("Open", systemImage: "arrow.up.forward") { follow(link) }
        }
        Button("Copy", systemImage: "doc.on.doc") {
          UIPasteboard.general.string = "\(hit.title)\n\n\(Self.unmarked(place.text))"
        }
        if case .site(let url)? = link {
          ShareLink(item: url) { Label("Share", systemImage: "square.and.arrow.up") }
        }
        if let choice = Self.choice(hit) {
          Button("Select", systemImage: "checkmark.circle") { startSelecting(with: choice) }
        }
      }
    }
  }

  /// A place's words without the marks the search set around its matches.
  private static func unmarked(_ text: String) -> String {
    text.filter { $0 != SearchQuery.markOpen && $0 != SearchQuery.markClose }
  }

  /// A verse's long press among the results (`VerseMenu`), acting on that verse alone, with
  /// Select, which starts the choosing with it, or with the subtitle or footnote pressed
  /// (`choice`).
  private func verseMenu(_ key: VerseKey, _ text: String, choice: ChosenResult? = nil) -> some View {
    VerseMenu(
      key: key, text: VerseCopy.text([(key, text)]),
      recite: catalog.reciters.isEmpty ? nil : { play(key) },
      show: { shown = $0 },
      ask: { router.show(.chat(scope: scope, verse: key)) },
      about: { about = key },
      select: { startSelecting(with: choice ?? .verse(key, text)) }
    )
  }

  // MARK: Choosing results

  /// Whether the results hold anything to choose: a passage, a verse, subtitle, footnote or
  /// document the words matched, or a ranked result of any kind.
  private var hasChoices: Bool {
    let words = own.value.map { !$0.verses.isEmpty || !$0.subtitles.isEmpty || !$0.footnotes.isEmpty || !$0.documents.isEmpty } ?? false
    return !passages.isEmpty || words || !(ranked.value ?? []).isEmpty
  }

  /// What choosing a ranked result takes: a verse or a footnote where it stands in the book, any
  /// other passage under its title with its first place's words, as its Copy takes them.
  private static func choice(_ hit: RankedHit) -> ChosenResult? {
    guard let place = hit.places.first else { return nil }
    switch hit.kind {
    case .verse:
      return place.at.verseKey.map { .verse($0, unmarked(SearchQuery.versePreview(place.text).text)) }
    case .footnote:
      return place.at.verseKey.map { .footnote($0, unmarked(SearchQuery.droppingKey(SearchQuery.versePreview(place.text).text))) }
    default:
      return .passage(id: hit.id, title: hit.title, words: unmarked(place.text))
    }
  }

  /// What choosing a verse, subtitle or footnote the word search found takes: a subtitle or a
  /// footnote as itself, not as the verse's words.
  private static func choice(_ hit: Hit, in set: Segment) -> ChosenResult {
    switch set {
    case .subtitles: .subtitle(hit.key, hit.body)
    case .footnotes: .footnote(hit.key, hit.body)
    default: .verse(hit.key, hit.body)
    }
  }

  /// A passage of the introduction or an appendix the word search found, under the document's
  /// name, as its card heads it.
  private static func choice(_ hit: DocumentHit) -> ChosenResult {
    let title = hit.appendixNumber.map { String(localized: "Appendix \($0), \(hit.title)") } ?? String(localized: "Introduction")
    return .passage(id: "document \(hit.appendixNumber ?? 0) \(hit.block)", title: title, words: unmarked(hit.body))
  }

  private func isChosen(_ choice: ChosenResult) -> Bool { chosen.contains { $0.id == choice.id } }

  /// A result chosen, or let go.
  private func pick(_ choice: ChosenResult) {
    if let at = chosen.firstIndex(where: { $0.id == choice.id }) { chosen.remove(at: at) } else { chosen.append(choice) }
  }

  private func startSelecting(with choice: ChosenResult) {
    selecting = true
    chosen = [choice]
  }

  private func endSelecting() {
    selecting = false
    chosen = []
  }

  /// The verses chosen, each a look of its own, as a verse acted on alone is.
  private func noteChosen() {
    for choice in chosen where choice.isVerse {
      if let key = choice.key { VisitTracker.shared.noteVerse(key) }
    }
  }

  /// While choosing, as the reader's selection bar: the count where the title stands, Done to
  /// leave, and at the foot what is done with the results chosen, the book's own in its order
  /// whatever set each came from and every other after them (`ChosenResult.text`): copy, share
  /// (the same words), read them as plain text, ask about them.
  @ToolbarContentBuilder
  private var selectionBar: some ToolbarContent {
    ToolbarItem(placement: .principal) {
      Text(chosen.isEmpty ? "Select Results" : "\(chosen.count) Selected")
        .role(WSTokens.Role.label)
        .monospacedDigit()
        .foregroundStyle(WSTokens.Color.ink1)
    }
    ToolbarItem(placement: .topBarTrailing) {
      Button("Done", action: endSelecting)
    }
    ToolbarItemGroup(placement: .bottomBar) {
      let words = ChosenResult.text(chosen)
      // At the trailing end, together, as the reader sets them after its Select All.
      Spacer()
      Group {
        Button("Copy", systemImage: copiedChosen ? "checkmark" : "doc.on.doc") {
          UIPasteboard.general.string = words
          copiedChosen = true
          noteChosen()
        }
        ShareLink(item: words) { Label("Share", systemImage: "square.and.arrow.up") }
          .simultaneousGesture(TapGesture().onEnded { noteChosen() })
        Button("Text", systemImage: "doc.plaintext") {
          let verses = chosen.compactMap { $0.isVerse ? $0.key : nil }
          shown = ShownText(
            title: verses.count == chosen.count ? VerseCopy.label(verses) : String(localized: "\(chosen.count) Selected"),
            text: words
          )
          noteChosen()
        }
        Button("Ask", systemImage: "sparkles") {
          noteChosen()
          // One verse is the chat's subject, its card and its questions; anything more, a question.
          if chosen.count == 1, let only = chosen.first, only.isVerse, let key = only.key {
            router.show(.chat(scope: scope, verse: key))
          } else {
            router.show(.chat(scope: scope, draft: ChosenResult.question(chosen)))
          }
          endSelecting()
        }
      }
      .disabled(chosen.isEmpty)
    }
  }

  private func play(_ key: VerseKey) {
    if player.current?.id == key.description { player.toggle() } else { Recitation.play(key.chapter, from: key.verse, on: player) }
  }

  /// Runs a search: passages read as passages; a verse or a sura named outright shown as such;
  /// everything else through the ranked search in the scope, the overview, and in Scripture the
  /// word search, the results waiting to arrive whole. `keep` holds the set and the rows chosen
  /// (a narrower word, more rows); `opens` lets a place named outright open at once, which a
  /// passage chosen from the rows does not, since it asked to be read here.
  private func run(_ text: String, keep: Bool = false, opens: Bool = true) {
    let q = text.trimmingCharacters(in: .whitespaces)
    guard !q.isEmpty else { return }
    // A verse, a sura or an appendix named outright opens at once, as the site's search does,
    // rather than waiting on a row to be chosen.
    if opens, !keep, let place = SearchQuery.destination(q) {
      History.shared.recordSearch(q, scope: scope)
      take(place)
      return
    }
    if !keep {
      rows = 100
      filter = nil
      History.shared.recordSearch(q, scope: scope)
    }
    query = q
    searched = q
    overview = nil
    overviewSettled = false
    passages = []
    ranked = .idle
    whole = [:]
    own = .idle
    works = .idle
    wordsInstead = false
    revealed = false
    slow = false
    reading = true
    let token = UUID()
    current = token
    started = .now
    for task in running { task.cancel() }
    let deadline = Task {
      try? await Task.sleep(for: .seconds(Self.giveUpAfter))
      guard current == token, !Task.isCancelled else { return }
      giveUp(token)
    }
    running = [deadline]
    Task {
      await catalog.load()
      guard current == token else { return }
      if let refs = SearchQuery.passages(q) {
        var found: [(SearchQuery.Reference, [Verse])] = []
        for ref in refs {
          found.append((ref, (try? await SearchService.passage(ref, in: settings.primary)) ?? []))
        }
        guard current == token else { return }
        // The status gives way and the cards rise in, one after another, rather than all at once.
        arrival = Arrival()
        withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) {
          passages = found.map { (ref: $0.0, verses: $0.1) }
        }
        return
      }
      // The works named, read beside the search, outside Scripture, whose works are its verses.
      if !scripture {
        works = .loading
        let section = everything ? nil : scope
        let finding = Task {
          // A section's are drawn from a wider read, since the read is not narrowed to one.
          let found = (try? await LibraryAPI.find(q, limit: section == nil ? Self.worksCount : 60)) ?? []
          guard current == token else { return }
          works = .loaded(Array(found.filter { section == nil || $0.sectionSlug == section }.prefix(Self.worksCount)))
          await reveal(token)
        }
        running.append(finding)
      }
      if !AIConsent.allowed() {
        wordsInstead = true
        ranked = .loaded([])
        own = .loading
        overviewSettled = true
        reading = false
        let matched = try? await SearchService.search(q, in: settings.primary, rows: rows)
        guard current == token else { return }
        own = matched.map { .loaded($0) } ?? .failed(String(localized: "Search is unavailable right now"))
        await reveal(token)
        return
      }
      ranked = .loading
      if scripture { own = .loading }
      let staged = Task {
        try? await Task.sleep(for: .seconds(Self.readingFor))
        if current == token { reading = false }
      }
      let slowed = Task {
        try? await Task.sleep(for: .seconds(Self.slowAfter))
        if current == token, !done { slow = true }
      }
      let summed = Task {
        let written = await SearchService.overview(q, in: scope)
        guard current == token else { return }
        overview = written
        overviewSettled = true
      }
      running += [staged, slowed, summed]
      let meant = Task {
        let found = try? await SearchService.ranked(q, in: scope, count: scripture ? Self.scriptureCount : nil)
        guard current == token else { return }
        // With no connection the ranking by meaning is out of reach; where the phone holds the
        // Quran, its words are matched there instead and shown as they are, the failure unsaid.
        if found == nil, !scripture, await ContentDatabase.holds("quran") {
          guard current == token else { return }
          wordsInstead = true
          own = .loading
          ranked = .failed(String(localized: "Search is unavailable right now"))
          let matched = try? await SearchService.search(q, in: settings.primary, rows: rows)
          guard current == token else { return }
          own = matched.map { .loaded($0) } ?? .failed(String(localized: "Search is unavailable right now"))
        } else {
          ranked = found.map { .loaded($0) } ?? .failed(String(localized: "Search is unavailable right now"))
        }
        await reveal(token)
      }
      running.append(meant)
      if scripture {
        let worded = Task {
          let found = try? await SearchService.search(q, in: settings.primary, rows: rows)
          guard current == token else { return }
          own = found.map { .loaded($0) } ?? .failed(String(localized: "Search is unavailable right now"))
          await reveal(token)
        }
        running.append(worded)
      }
    }
  }

  /// Ends a search that has not come in by its deadline: each read still out counts as failed, its
  /// request stops, and the results show what did come in, or that search is unavailable, with
  /// Try again. The run's token is retired, so nothing that arrives late undoes this; its own task
  /// is left to end on that token, as a new run leaves it.
  private func giveUp(_ token: UUID) {
    guard current == token, passages.isEmpty, !done else { return }
    let ended = UUID()
    current = ended
    let failure = Loadable<[RankedHit]>.failed(String(localized: "Search is unavailable right now"))
    switch ranked {
    case .idle, .loading: ranked = failure
    default: break
    }
    if wordSearch {
      switch own {
      case .idle, .loading: own = .failed(String(localized: "Search is unavailable right now"))
      default: break
      }
    }
    if case .loading = works { works = .failed(String(localized: "Search is unavailable right now")) }
    reading = false
    overviewSettled = true
    for task in running { task.cancel() }
    running = []
    Task { await reveal(ended) }
  }

  /// Shows the results once the search is in: after the stages have stood a moment, and, where
  /// the overview is still being written, after its grace, unless it settles first.
  private func reveal(_ token: UUID) async {
    guard current == token, done, !revealed else { return }
    var deadline = started.addingTimeInterval(overviewSettled ? Self.stagedFor : max(Self.stagedFor, Self.overviewGrace))
    while Date.now < deadline {
      try? await Task.sleep(for: .milliseconds(50))
      guard current == token else { return }
      if overviewSettled { deadline = min(deadline, max(started.addingTimeInterval(Self.stagedFor), .now)) }
    }
    guard current == token, !revealed else { return }
    arrival = Arrival()
    withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { revealed = true }
  }
}

/// A row that follows a run of cards, close under the last of them: no separator, no ground, and
/// the cards' own side margin.
/// A card in the list, as the ranked search's (`card`): on the page's margin with no row of its
/// own, one gap beneath it.
private struct CardRow: ViewModifier {
  let margin: CGFloat
  func body(content: Content) -> some View {
    content
      .listRowSeparator(.hidden)
      .listRowBackground(WSTokens.Color.page)
      .listRowInsets(EdgeInsets(top: 0, leading: margin, bottom: WSTokens.Space.sm, trailing: margin))
  }
}

private struct AfterCards: ViewModifier {
  let margin: CGFloat
  func body(content: Content) -> some View {
    content
      .listRowSeparator(.hidden)
      .listRowBackground(WSTokens.Color.page)
      .listRowInsets(EdgeInsets(top: 0, leading: margin, bottom: WSTokens.Space.sm, trailing: margin))
  }
}

