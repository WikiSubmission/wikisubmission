import SwiftUI
import WSTokens

/// History (docs/Features/history.md): what the person has read, listened to, searched and, signed
/// in, asked SubmissionAI (a chat's questions on a day as one row, resuming the chat), as one list
/// gathered by when (Today, Yesterday, Previous 7 days, Previous 30 days, then each month), each
/// period's name pinned while its rows pass, the latest first, narrowed by the filters at the
/// list's head (All, Reading, Listening, Searches, Questions) and found within by the field. A
/// visit's row names the thing, when, for how long and how far, and opens where the reader left it;
/// a search's row runs it again. A row is forgotten by a swipe (a question's deletes its chat,
/// asked first); the bar's menu forgets the last hour, today or everything (asked first) and pauses
/// history or takes it up again. A screen pushed on the room's stack (`Route.history`), so the way
/// back is the room's own and the places it opens follow on that stack.
struct ReadingHistoryView: View {
  /// What the list holds: everything, the visits, the visits listened to, the searches, or the
  /// questions asked of SubmissionAI.
  enum Part: CaseIterable, Hashable {
    case all, reading, listening, searches, questions

    var label: String {
      switch self {
      case .all: String(localized: "All")
      case .reading: String(localized: "Reading")
      case .listening: String(localized: "Listening")
      case .searches: String(localized: "Searches")
      case .questions: String(localized: "Questions")
      }
    }
  }

  /// A row of the list: a visit, a search, or a chat's questions on a day, by when it was last made.
  private enum Entry: Identifiable {
    case visit(Visit)
    case search(SearchEntry)
    case questions(Conversations.Questions)

    var id: String {
      switch self {
      case .visit(let visit): visit.id.uuidString
      case .search(let search): search.id.uuidString
      case .questions(let asked): asked.id
      }
    }

    var at: Date {
      switch self {
      case .visit(let visit): visit.lastAt
      case .search(let search): search.searchedAt
      case .questions(let asked): asked.at
      }
    }
  }

  @Environment(Router.self) private var router
  @State private var part: Part
  @State private var query = ""
  /// The periods folded away by their headers' chevrons.
  @State private var folded: Set<HistoryPeriod> = []
  @State private var texts: [String: String] = [:]
  @State private var works: [String: String] = [:]
  /// Whether the works' titles have been read once, until which a work's row holds a placeholder.
  @State private var named = false
  @State private var managing = false
  /// The forgetting asked about, confirmed before it is done.
  @State private var forgetting: Span?
  /// The chat a question's row was swiped to delete, confirmed before it is.
  @State private var deleting: Conversations.Questions?
  @State private var signingIn = false
  /// A signed-in reader's questions to SubmissionAI, beside the searches: what they asked, each
  /// resuming its chat (`Conversations.questions`).
  @State private var questions: [Conversations.Questions] = []
  /// When what was read from the account (history, the questions) landed after the list was
  /// drawn, so its rows come in rather than appear; typing in the field or a filter marks nothing.
  @State private var arrival: Arrival?
  private let history = History.shared
  private let catalog = Catalog.shared
  private let settings = ReaderSettings.shared

  /// How much the menu forgets.
  private enum Span: String, Identifiable {
    case hour, today, everything
    var id: String { rawValue }

    var since: Date? {
      switch self {
      case .hour: .now.addingTimeInterval(-3600)
      case .today: Calendar.current.startOfDay(for: .now)
      case .everything: nil
      }
    }

    var label: LocalizedStringKey {
      switch self {
      case .hour: "Forget the Last Hour"
      case .today: "Forget Today"
      case .everything: "Forget Everything"
      }
    }
  }

  /// Opens on the searches where the way here was Search's, else on everything.
  init(searches: Bool = false) {
    _part = State(initialValue: searches ? .searches : .all)
  }

  private var words: [String] { query.split(whereSeparator: \.isWhitespace).map(String.init) }

  /// The visits the filter keeps whose name, text or place holds every word typed.
  private var shownVisits: [Visit] {
    let kept = part == .listening ? history.visits.filter(\.listened) : history.visits
    guard !words.isEmpty else { return kept }
    return kept.filter { visit in
      let text = [title(visit), subtitle(visit) ?? "", texts[visit.ref] ?? ""].joined(separator: " ")
      return words.allSatisfy { text.localizedStandardContains($0) }
    }
  }

  private var shownSearches: [SearchEntry] {
    guard !words.isEmpty else { return history.searches }
    return history.searches.filter { search in words.allSatisfy { search.query.localizedStandardContains($0) } }
  }

  private var shownQuestions: [Conversations.Questions] {
    guard !words.isEmpty else { return questions }
    return questions.filter { asked in words.allSatisfy { asked.latest.localizedStandardContains($0) } }
  }

  /// The rows the filter and the field keep, the latest first.
  private var shown: [Entry] {
    switch part {
    case .reading, .listening: shownVisits.map(Entry.visit)
    case .searches: shownSearches.map(Entry.search)
    case .questions: shownQuestions.map(Entry.questions)
    case .all:
      (shownVisits.map(Entry.visit) + shownSearches.map(Entry.search) + shownQuestions.map(Entry.questions))
        .sorted { $0.at > $1.at }
    }
  }

  private var isEmpty: Bool {
    switch part {
    case .all: history.visits.isEmpty && history.searches.isEmpty && questions.isEmpty
    case .reading: history.visits.isEmpty
    case .listening: !history.visits.contains(where: \.listened)
    case .searches: history.searches.isEmpty
    case .questions: questions.isEmpty
    }
  }

  private var foundNothing: Bool { shown.isEmpty }

  /// What an empty list says, by its filter.
  private var emptyState: (title: LocalizedStringKey, glyph: String, note: LocalizedStringKey) {
    switch part {
    case .all: ("Nothing Here Yet", "clock", "What you read, listen to and search is kept here.")
    case .reading: ("Nothing Read Yet", "book", "What you read for a while is kept here.")
    case .listening: ("Nothing Listened To Yet", "headphones", "What you listen to is kept here.")
    case .searches: ("No Searches Yet", "magnifyingglass", "What you search is kept here.")
    case .questions: ("No Questions Yet", "sparkles", "The questions you ask SubmissionAI are kept here, each opening its chat.")
    }
  }

  var body: some View {
    List {
      // The filters as the list's first row, not a bar pinned over it. Five chips run past a
      // phone's width, so the row is a sideways scroll, and a sideways scroll that stands in a
      // bar from the screen's first layout drew as an empty band: it comes before the list among
      // the screen's scrolls, and the navigation bar, which follows the first scroll it finds for
      // its field's drawer, took the chips for the page. Search's filters, pinned the same way,
      // only arrive with results, after the bar has found its list, and always drew. Inside the
      // list there is one scroll for the bar to find.
      Section {
        RowChips(choices: Part.allCases.map { RowChoice(id: $0, title: $0.label) }, chosen: part, choose: choose)
          .padding(.vertical, WSTokens.Space.xs)
          .listRowInsets(EdgeInsets())
          .listRowSeparator(.hidden)
          .listRowBackground(WSTokens.Color.page)
      }
      if history.paused {
        Section {
          Label("History is paused. Your activity won’t count toward daily totals until you resume.", systemImage: "pause.circle")
            .role(WSTokens.Role.subhead)
            .foregroundStyle(WSTokens.Color.ink2)
        }
      }
      entries
      // Shown with rows alone: under a search that finds nothing, the empty state takes the screen.
      if history.isGuest, !shown.isEmpty {
        Section {
          VStack(alignment: .center, spacing: WSTokens.Space.sm) {
            Text("Kept on this phone. Sign in to keep your history with your account.")
              .role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3).multilineTextAlignment(.center)
            Button("Sign in") { signingIn = true }.tintedAction(size: .small)
          }
          .frame(maxWidth: .infinity)
          .listRowBackground(Color.clear)
          .listRowSeparator(.hidden)
        }
      }
    }
    // Plain, so each day's name stays pinned under the field while its rows pass beneath, as
    // Music's library and Safari's history hold theirs; a grouped list lets them scroll away.
    .listStyle(.plain)
    .pageBackground()
    .arrival(arrival)
    .navigationTitle("History")
    .navigationBarTitleDisplayMode(.inline)
    .appSearchable(
      text: $query, placement: .navigationBarDrawer(displayMode: .always),
      prompt: part == .searches ? "Searches" : part == .questions ? "Questions" : (part == .all ? "History" : "Suras, verses and works")
    )
    .overlay {
      if isEmpty {
        let empty = emptyState
        ContentUnavailableView(empty.title, systemImage: empty.glyph, description: Text(empty.note))
      } else if !query.isEmpty, foundNothing {
        ContentUnavailableView.search(text: query)
      }
    }
    .toolbar {
      ToolbarItem(placement: .topBarTrailing) {
        // A button and a dialog, since a menu in the bar takes no button style on iOS 26.
        Button("Manage History", systemImage: "ellipsis") { managing = true }
      }
    }
    .confirmationDialog("History", isPresented: $managing, titleVisibility: .hidden) {
      Button(history.paused ? "Resume History" : "Pause History") { history.setPaused(!history.paused) }
      ForEach([Span.hour, .today, .everything]) { span in
        Button(span.label, role: .destructive) { forgetting = span }
      }
    }
    .confirmationDialog(
      forgettingTitle, isPresented: Binding(get: { forgetting != nil }, set: { if !$0 { forgetting = nil } }),
      titleVisibility: .visible, presenting: forgetting
    ) { span in
      Button(span.label, role: .destructive) {
        history.forget(.all, since: span.since)
        forgetting = nil
      }
    } message: { _ in
      Text(history.isGuest ? "Your reading and searches are forgotten on this phone." : "Your reading and searches are forgotten on every device. Your chats are kept.")
    }
    .confirmationDialog(
      "Delete this chat?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }),
      titleVisibility: .visible, presenting: deleting
    ) { asked in
      Button("Delete Chat", role: .destructive) { delete(asked.conversation) }
    } message: { _ in
      Text("Its questions and answers are deleted on every device.")
    }
    .navigationDestination(isPresented: $signingIn) { SettingsView() }
    .task {
      // The names of what is kept already first, before the slower reads, so no row waits on them.
      await loadNames()
      await loadQuestions()
      let had = history.visits.count + history.searches.count
      await history.refresh()
      if had == 0, history.visits.count + history.searches.count > 0 { arrival = Arrival() }
      await catalog.load()
      await catalog.loadDocuments()
      await loadNames()
    }
    .refreshable {
      await history.refresh()
      await loadQuestions()
    }
    .onChange(of: history.visits.count) { Task { await loadNames() } }
  }

  private var forgettingTitle: String {
    switch forgetting {
    case .hour?: String(localized: "Forget the last hour?")
    case .today?: String(localized: "Forget today?")
    default: String(localized: "Forget everything?")
    }
  }

  /// The questions, for an account; a guest's chats are kept nowhere to read back.
  private func loadQuestions() async {
    guard !history.isGuest, let found = try? await Conversations.questions() else { return }
    if questions.isEmpty, !found.isEmpty { arrival = Arrival() }
    questions = found
  }

  /// The chat gone from the list at once, every day of it, and from the account; the list read
  /// again where that fails, so it shows what is kept.
  private func delete(_ conversation: UUID) {
    deleting = nil
    withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) {
      questions.removeAll { $0.conversation == conversation }
    }
    Task {
      do { try await Conversations.remove(conversation) } catch { await loadQuestions() }
    }
  }

  private func choose(_ next: Part) {
    guard next != part else { return }
    withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { part = next }
  }

  // MARK: The list

  @ViewBuilder private var entries: some View {
    ForEach(HistoryPeriod.gather(shown, by: \.at)) { group in
      Section {
        if !folded.contains(group.period) {
          ForEach(group.items) { entry in
            Group {
              switch entry {
              case .visit(let visit): visitRow(visit, time: group.period.showsTime)
              case .search(let search): searchRow(search, time: group.period.showsTime)
              case .questions(let asked): questionsRow(asked, time: group.period.showsTime)
              }
            }
            .arrives()
          }
          .onDelete { offsets in
            for offset in offsets {
              switch group.items[offset] {
              case .visit(let visit): history.forget(visit)
              case .search(let search): history.forget(search)
              // A chat's questions are its own, so they go only with the chat and its answers,
              // asked first.
              case .questions(let asked): deleting = asked
              }
            }
          }
        }
      } header: {
        periodHeader(group.period)
      }
    }
  }

  /// A period's name with the chevron at its end, the header's own size, that folds its
  /// rows away and opens them again.
  private func periodHeader(_ period: HistoryPeriod) -> some View {
    let open = !folded.contains(period)
    return Button {
      withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) {
        if open { folded.insert(period) } else { folded.remove(period) }
      }
    } label: {
      HStack {
        // As the Communities list names its regions: the label, the first ink, as written.
        Text(period.title())
          .role(WSTokens.Role.label)
          .foregroundStyle(WSTokens.Color.ink1)
          .textCase(nil)
        Spacer(minLength: WSTokens.Space.sm)
        Image(systemName: "chevron.down")
          .foregroundStyle(WSTokens.Color.ink2)
          .rotationEffect(.degrees(open ? 0 : -90))
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel(period.title())
    .accessibilityValue(open ? String(localized: "Expanded") : String(localized: "Collapsed"))
    .accessibilityHint(open ? String(localized: "Folds this period away") : String(localized: "Shows this period"))
  }

  // MARK: Reading

  private func visitRow(_ visit: Visit, time: Bool) -> some View {
    Button { open(visit) } label: {
      HStack(alignment: .top, spacing: WSTokens.Space.md) {
        Image(systemName: visit.glyph)
          .foregroundStyle(WSTokens.Color.ink3)
          .frame(width: WSTokens.Icon.lg)
          .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 2) {
          Text(title(visit)).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1).lineLimit(2)
            .redacted(reason: visit.kind == .work && !named && works[visit.ref] == nil ? .placeholder : [])
          if let subtitle = subtitle(visit) {
            // A verse's words, which a reader comes back to find, are given room to be recognized.
            Text(subtitle).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
              .lineLimit(visit.kind == .verse ? 4 : 2)
          }
          let said = facts(visit)
          if !said.isEmpty || visit.listened {
            HStack(spacing: WSTokens.Space.xs) {
              if !said.isEmpty { Text(said) }
              if visit.listened {
                Image(systemName: "headphones").accessibilityLabel("Listened")
              }
            }
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink3)
          }
        }
        Spacer(minLength: WSTokens.Space.sm)
        Text(stamp(visit.lastAt, time: time))
          .role(WSTokens.Role.subhead).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
  }

  /// How long and how far: "12 min · To verse 120 of 286", or Finished. Time spent shows from a
  /// minute: most looks are a glance, and "Under a minute" on each said nothing.
  private func facts(_ visit: Visit) -> String {
    let minutes = Int((Double(visit.seconds) / 60).rounded())
    let long = visit.seconds < 60 ? nil : String(localized: "\(minutes) min")
    var far: String?
    if visit.isFinished(verses: visit.verses(catalog)) {
      far = String(localized: "Finished")
    } else if visit.kind == .chapter, visit.verseRange != nil {
      // The verses read already lead the row.
      far = nil
    } else if let reached = visit.reached, reached.hasPrefix("page:") {
      far = String(localized: "Page \(String(reached.dropFirst(5)))")
    } else if let progress = visit.progress, progress > 0 {
      far = progress.formatted(.percent.precision(.fractionLength(0)))
    }
    return [long, far].compactMap { $0 }.joined(separator: " · ")
  }

  /// When a row was last made, how long ago (`RelativeTime`), the same in every period.
  private func stamp(_ date: Date, time: Bool) -> String {
    RelativeTime.since(date)
  }

  private func title(_ visit: Visit) -> String { visit.title(catalog, works: works) }

  private func subtitle(_ visit: Visit) -> String? { visit.subtitle(catalog, texts: texts) }

  /// Opens the thing where the reader left it.
  private func open(_ visit: Visit) { router.show(visit.route(catalog)) }

  /// The verses' words in the primary language and the works' titles, for the rows and the field.
  private func loadNames() async {
    let keys = history.visits.filter { $0.kind == .verse && texts[$0.ref] == nil }.map(\.ref)
    if !keys.isEmpty { texts.merge(await QuranAPI.texts(Array(Set(keys)), in: settings.primary)) { _, new in new } }
    let slugs = history.visits.filter { $0.kind == .work && works[$0.ref] == nil }.map(\.ref)
    if !slugs.isEmpty { works.merge(await LibraryAPI.titles(Array(Set(slugs)))) { _, new in new } }
    named = true
  }

  // MARK: Searches

  /// A search's row: its words, where it ran, and when, running it again on a tap.
  private func searchRow(_ search: SearchEntry, time: Bool) -> some View {
    Button { router.search(search.query) } label: {
      HStack(spacing: WSTokens.Space.md) {
        Image(systemName: "magnifyingglass").foregroundStyle(WSTokens.Color.ink3).frame(width: WSTokens.Icon.lg)
          .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 2) {
          Text(search.query).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1).lineLimit(2)
          if !search.scope.isEmpty {
            Text(Scopes.shared.label(kept: search.scope)).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
          }
        }
        Spacer(minLength: WSTokens.Space.sm)
        Text(stamp(search.searchedAt, time: time))
          .role(WSTokens.Role.subhead).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
  }

  // MARK: Questions

  /// A chat's questions on a day: the latest, and how many were asked, resuming the chat.
  private func questionsRow(_ asked: Conversations.Questions, time: Bool) -> some View {
    Button { router.show(.chat(conversation: asked.conversation)) } label: {
      HStack(alignment: .top, spacing: WSTokens.Space.md) {
        Image(systemName: "sparkles").foregroundStyle(WSTokens.Color.ink3).frame(width: WSTokens.Icon.lg)
          .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 2) {
          Text(asked.latest).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1).lineLimit(2)
          Text(asked.count > 1 ? String(localized: "SubmissionAI, \(asked.count) questions") : String(localized: "SubmissionAI"))
            .role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
        }
        Spacer(minLength: WSTokens.Space.sm)
        Text(stamp(asked.at, time: time))
          .role(WSTokens.Role.subhead).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityHint("Resumes the chat")
  }
}

/// A visit as History names and opens it, shared by its rows, the Quran tab's Continue card and
/// Explore's Recently read, so the three say and do the same.
extension Visit {
  /// A sura's verse count, where the visit is a sura's and the catalog has it.
  @MainActor func verses(_ catalog: Catalog) -> Int? {
    kind == .chapter ? catalog.chapter(Int(ref) ?? 0)?.verseCount : nil
  }

  /// As the site names a row: a sura by the verses read ("2:12-40"), where its name alone said
  /// little of where in its verses the reader was, else by its name; a verse by its key; an
  /// appendix and a work by their titles.
  @MainActor func title(_ catalog: Catalog, works: [String: String] = [:]) -> String {
    switch kind {
    case .chapter: verseRange ?? suraName(catalog)
    case .verse: ref
    case .appendix:
      catalog.appendices.first { "\($0.appendixNumber ?? 0)" == ref }?.title ?? String(localized: "Appendix \(ref)")
    case .introduction:
      catalog.documents.value?.first { $0.key == "introduction" }?.title ?? String(localized: "Introduction")
    case .work: works[ref] ?? Self.readable(ref)
    }
  }

  /// A work's slug as words, for a row whose title has not been read: its trailing id dropped, its
  /// hyphens spaces, its first letter a capital ("the-computer-speaks-e23e…" is "The computer
  /// speaks"), so a row never shows an address.
  static func readable(_ slug: String) -> String {
    let words = slug.replacing(/-[0-9a-f]{8,}$/, with: "").replacingOccurrences(of: "-", with: " ")
    return words.prefix(1).uppercased() + words.dropFirst()
  }

  /// What stands under the name: a sura's name under its verses, a verse's words, "Appendix 19".
  @MainActor func subtitle(_ catalog: Catalog, texts: [String: String] = [:]) -> String? {
    switch kind {
    case .chapter: verseRange == nil ? String(localized: "Sura \(ref)") : suraName(catalog)
    case .verse: texts[ref]
    case .appendix: String(localized: "Appendix \(ref)")
    case .introduction, .work: nil
    }
  }

  @MainActor func suraName(_ catalog: Catalog) -> String {
    catalog.chapter(Int(ref) ?? 0)?.title ?? String(localized: "Sura \(ref)")
  }

  /// Where the reader left it, as the site's row opens it (`packages/site/src/resume-places.json`,
  /// which both clients test): a sura at the verse reached (at its start once read through), a
  /// verse in its sura, a document at the block it was left in (at its top once read through), a
  /// work at its page, its moment, or its part of a text read by its contents. A page of a text
  /// read in pages (`text:`) has no place here, so the work opens at its start.
  @MainActor func route(_ catalog: Catalog) -> Route {
    switch kind {
    case .chapter:
      let n = Int(ref) ?? 1
      return .sura(n, verse: isFinished(verses: verses(catalog)) ? nil : reached.flatMap(Int.init))
    case .verse:
      let key = VerseKey(ref) ?? VerseKey(chapter: 1, verse: 1)
      return .sura(key.chapter, verse: key.verse)
    case .appendix:
      return .appendix(Int(ref) ?? 1, block: blockLeft)
    case .introduction:
      return .introduction(block: blockLeft)
    case .work:
      return .work(ref, page: place("page"), at: place("t"), part: place("part") ?? place("at"))
    }
  }

  /// The block a document was left in (`block:12`), where it was not read through.
  private var blockLeft: Int? {
    isFinished(verses: nil) ? nil : place("block")
  }

  /// The number in `reached` under a name (`page:34` is 34 under page), else nil.
  private func place(_ name: String) -> Int? {
    guard let reached, reached.hasPrefix("\(name):") else { return nil }
    return Int(reached.dropFirst(name.count + 1))
  }

  var glyph: String {
    switch kind {
    case .chapter: "book"
    case .verse: "text.quote"
    case .appendix, .introduction: "doc.text"
    case .work: "books.vertical"
    }
  }
}
