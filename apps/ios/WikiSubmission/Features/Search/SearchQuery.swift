import Foundation

/// What a query asks for, read as the site reads it (`apps/web/lib/search/`, `packages/quran`):
/// a verse or a range, several of them, a sura by number, an appendix, or words.
enum SearchQuery {
  /// The examples offered before anything is typed (`EXAMPLES`).
  static let examples = ["2:255", "mercy", "36", "1:1-7", "contact prayers"]

  /// Queries worth trying in a scope (`scopeExamples`): the Quran's own in Scripture, each other
  /// section's where the site has them, Everything's elsewhere.
  static func examples(for scope: String) -> [String] {
    switch scope {
    case "scripture": examples
    case "books": ["gematrical value", "initials", "Sura 74"]
    case "archives": ["the code 19", "messenger of the covenant", "Ramadan", "zakat"]
    case "community": ["dowry", "prayer times", "hijab"]
    default: ["What happens after death?", "mercy", "2:255", "the number 19", "contact prayers"]
    }
  }

  /// Where a scope's results are, as the status says it (`sectionPlace`): "in the Quran".
  @MainActor
  static func place(of scope: String) -> String {
    switch scope {
    case "everything": String(localized: "in everything")
    case "scripture": String(localized: "in the Quran")
    case "books": String(localized: "in the books")
    case "archives": String(localized: "in the archives")
    case "community": String(localized: "in the community")
    default: "in \(Scopes.shared.scope(scope).label.lowercased())"
    }
  }

  /// How a query is read, said while it is searched (`readQuery`): a question is answered by
  /// meaning, a quoted phrase is looked for whole, a quoted word stands whole, and a word after a
  /// minus is left out.
  static func readAs(_ raw: String) -> String {
    let q = raw.trimmingCharacters(in: .whitespaces)
    let leaving = q.contains(/(^|\s)-\S/) ? ", leaving out what follows a minus" : ""
    if asksQuestion(q) { return "Read as a question\(leaving)" }
    if q.contains(/"[^"]*\s[^"]*"/) { return "Read as a phrase\(leaving)" }
    if q.contains(/"[^"\s]+"/) { return "Read as a whole word\(leaving)" }
    return "Read as \(q.split(whereSeparator: \.isWhitespace).count > 1 ? "words" : "a word")\(leaving)"
  }

  /// The marks around the words a search matched in a place's text, as the database sets them.
  static let markOpen: Character = "⟦"
  static let markClose: Character = "⟧"

  /// A word that ends a sentence (`contextSpan`), past any closing quote, bracket, mark or star;
  /// an abbreviation or an initial ends none.
  static func endsSentence(_ word: String) -> Bool {
    word.contains(/[.!?]["'”’)\]⟧*]*$/)
      && !word.contains(/^(?i:[A-Z]|e\.g|i\.e|cf|vs|dr|mr|mrs|ms|st|vol|ch|app|pp?)\.$/)
      && !word.hasSuffix("...") && !word.hasSuffix("\u{2026}")
  }

  /// Which words to show around the match (`contextSpan`): its sentence from the start and as
  /// many whole sentences as fit in `length` words, a sentence a little longer finished rather
  /// than cut, the room left near the end given to the sentences before. A match far into a long
  /// sentence opens on as many of its words before the match as fit, at least `before`; a list's
  /// number ("3.") ends no sentence. `edges` says whether the text's own first
  /// and last words are a sentence's, false where it was itself cut from something longer.
  static func span(_ words: [String], hit: Int, before: Int, length: Int, edges: (start: Bool, end: Bool) = (true, true)) -> Range<Int> {
    let n = words.count
    if n <= length { return 0..<n }
    var ends: [Int] = []
    for (i, w) in words.enumerated() {
      let listed = w.wholeMatch(of: /\(?\d{1,3}[.)]/) != nil && (i == 0 || ends.last == i)
      if (endsSentence(w) && !listed) || (i == n - 1 && edges.end) { ends.append(i + 1) }
    }
    let starts = (edges.start ? [0] : []) + ends.filter { $0 < n }
    let at = max(0, min(hit, n - 1))
    let own = starts.last { $0 <= at }
    let snapped = own.map { Double(at - $0) <= Double(length) / 2 } ?? false
    var start = (snapped ? own : nil) ?? max(0, min(at - before, n - length))
    let after = ends.filter { $0 > at }
    let end = after.last { $0 <= start + length }
      ?? after.first { $0 <= start + length + (length + 3) / 4 }
      ?? min(n, start + length)
    if snapped {
      for s in starts.filter({ $0 < start }).reversed() {
        if end - s > length { break }
        start = s
      }
    } else {
      start = min(start, max(own ?? 0, end - length))
    }
    return start..<end
  }

  /// A short window of a library passage around its first match (`matchWindow`): whole sentences
  /// where they fit, about three lines in all, an ellipsis where words were left out. A match the
  /// window cuts through stays marked, closed where the window ends. A verse is never windowed.
  static func window(_ text: String, before: Int = 6, length: Int = 32) -> String {
    var body = text
    let cutBefore = body.hasPrefix("... ")
    let cutAfter = body.hasSuffix(" ...")
    if cutBefore { body.removeFirst(4) }
    if cutAfter { body.removeLast(4) }
    let all = body.split(whereSeparator: \.isWhitespace).map(String.init)
    let hit = max(0, all.firstIndex { $0.contains(markOpen) } ?? 0)
    let shown = span(all, hit: hit, before: before, length: length, edges: (!cutBefore, !cutAfter))
    let start = shown.lowerBound, end = shown.upperBound
    func marksOpen(at upTo: Int) -> Bool {
      all.prefix(upTo).reduce(false) { inside, word in
        let o = word.lastIndex(of: markOpen), c = word.lastIndex(of: markClose)
        switch (o, c) {
        case (nil, nil): return inside
        case (let o?, let c?): return o > c
        case (.some, nil): return true
        case (nil, .some): return false
        }
      }
    }
    var words = Array(all[start..<end])
    if !words.isEmpty, marksOpen(at: start) { words[0] = String(markOpen) + words[0] }
    if !words.isEmpty, marksOpen(at: end) { words[words.count - 1] += String(markClose) }
    return (start > 0 || cutBefore ? "... " : "") + words.joined(separator: " ") + (end < all.count || cutAfter ? " ..." : "")
  }

  /// A verse and its notes have different authors, though the index keeps them together: a
  /// window whose match falls in a note is the note alone (`versePreview`).
  static func versePreview(_ text: String) -> (text: String, note: Bool) {
    let parts = text.split(separator: /(?:^|\s+)Footnotes?:\s*/, omittingEmptySubsequences: false).map(String.init)
    let verse = (parts.first ?? "").replacing(/\s+Footnotes?\s*(\.\.\.)?\s*$/, with: " ...").trimmingCharacters(in: .whitespaces)
    let notes = parts.dropFirst().map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    if let matched = notes.first(where: { $0.contains(markOpen) }), !verse.contains(markOpen) {
      return (matched, true)
    }
    return (verse, false)
  }

  /// A footnote's own opening key ("2:238 All five..."), which a result says once, starred.
  static func droppingKey(_ text: String) -> String {
    text.replacing(/^\*?\d{1,3}:\d{1,3}(-\d{1,3})?\s*/, with: "")
  }

  /// A verse or a range of verses, "2:255", "1:1-7", "2.255", "97 5" (`parseVerseKey`).
  struct Reference: Hashable {
    let chapter: Int
    let first: Int
    let last: Int
    var isRange: Bool { last != first }
    var label: String { isRange ? "\(chapter):\(first)-\(last)" : "\(chapter):\(first)" }

    /// The label after its sura's name, as a passage's heading says it. The label stands in a
    /// direction of its own (a left-to-right isolate), since digits that follow Arabic letters take
    /// their direction: after a name in Persian, Urdu or Arabic a range, whose hyphen parts it into
    /// two numbers, read from the right ("4-112:1" for 112:1-4).
    func heading(_ name: String) -> String { "\(name) \u{2066}\(label)\u{2069}" }
  }

  static func reference(_ text: String) -> Reference? {
    let trimmed = text.trimmingCharacters(in: .whitespaces)
    guard let match = trimmed.wholeMatch(of: /^(\d{1,3})(?:\s*[:.]\s*|\s+)(\d{1,3})(?:\s*-\s*(\d{1,3}))?$/),
      let chapter = Int(match.1), (1...114).contains(chapter), let first = Int(match.2), first >= 1
    else { return nil }
    let last = match.3.flatMap { Int($0) } ?? first
    guard last >= first else { return nil }
    return Reference(chapter: chapter, first: first, last: last)
  }

  /// Several references, "2:255, 3:18-19; 112:1" (`parseVerseRefs`): every part a reference, at
  /// most twenty. A passage set when there is more than one, or any range.
  static func passages(_ text: String) -> [Reference]? {
    let parts = text.split(whereSeparator: { $0 == "," || $0 == ";" }).map(String.init)
    guard !parts.isEmpty, parts.count <= 20 else { return nil }
    let refs = parts.compactMap(reference)
    guard refs.count == parts.count, refs.count > 1 || refs.contains(where: \.isRange) else { return nil }
    return refs
  }

  /// A bare number, 1 to 999; a sura where it is one.
  static func number(_ text: String) -> Int? {
    guard let n = Int(text.trimmingCharacters(in: .whitespaces)), (1...999).contains(n) else { return nil }
    return n
  }

  /// What a query names outright, which submitting it opens with no search, as the site's search
  /// page does: a verse key opens its verse ("5:3"), a range its first verse, a key past the sura's
  /// end the sura; a sura's number the sura; "appendix 19" the appendix. Nil for anything to search,
  /// a list of several references among them, which reads as passages.
  @MainActor
  static func destination(_ text: String) -> Suggestion? {
    let q = text.trimmingCharacters(in: .whitespaces)
    if let ref = reference(q) {
      let verses = VerseKey.count(in: ref.chapter)
      return ref.last <= verses ? .verse(VerseKey(chapter: ref.chapter, verse: ref.first)) : .sura(ref.chapter)
    }
    if let n = number(q), (1...VerseKey.counts.count).contains(n) { return .sura(n) }
    if let n = appendix(q) {
      let known = Catalog.shared.appendices
      if known.isEmpty || known.contains(where: { $0.appendixNumber == n }) { return .appendix(n) }
    }
    return nil
  }

  /// "appendix 19".
  static func appendix(_ text: String) -> Int? {
    guard let match = text.trimmingCharacters(in: .whitespaces).wholeMatch(of: /(?i)^appendix\s*(\d{1,2})$/) else { return nil }
    return Int(match.1)
  }

  /// Whether a query reads as a question for SubmissionAI rather than words to find
  /// (`asksQuestion`): it ends with a question mark, or opens with a question's word and runs to
  /// three words or more.
  static func asksQuestion(_ text: String) -> Bool {
    let trimmed = text.trimmingCharacters(in: .whitespaces)
    if trimmed.hasSuffix("?") { return true }
    let words = trimmed.lowercased().split(separator: " ")
    guard words.count >= 3, let first = words.first else { return false }
    return questionWords.contains(String(first))
  }

  private static let questionWords: Set<String> = [
    "who", "what", "why", "how", "when", "where", "which", "whom", "whose", "is", "are", "was", "were",
    "do", "does", "did", "can", "could", "should", "would", "will", "explain", "tell", "define",
    "describe", "compare",
  ]

  /// What SubmissionAI is asked where no topic goes by the words typed, as the site's `askTopic`:
  /// the words as they stand where they already ask something, else a question about them.
  static func askTopic(_ text: String) -> String {
    let words = text.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    return asksQuestion(words) ? words : "What does the Quran teach about \(words)?"
  }

  /// The words a text search looks for: folded as the database folds them (`fold`), at most
  /// twelve, none if together they are shorter than two letters. Never lowercased first: that
  /// makes a typed İ an i with a combining dot, which the database's fold leaves alone and no
  /// verse holds.
  static func words(_ text: String) -> [String] {
    let words = fold(text).split(whereSeparator: \.isWhitespace).map(String.init).prefix(12)
    return words.joined().count < 2 ? [] : Array(words)
  }

  /// The words as the results show them: without the quotes that ask for a whole word.
  static func shown(_ words: [String]) -> [String] {
    words.map { $0.trimmingCharacters(in: CharacterSet(charactersIn: "\"")) }.filter { !$0.isEmpty }
  }

  /// A window of a text around the first of `words`, as the site cuts its results (`excerpt`):
  /// `before` words ahead of it and `length` in all, an ellipsis where it is cut.
  static func excerpt(_ text: String, words: [String], before: Int = 6, length: Int = 32) -> String {
    let all = text.split(whereSeparator: \.isWhitespace).map(String.init)
    guard all.count > length else { return all.joined(separator: " ") }
    let wanted = words.map(fold)
    let hit = max(0, all.firstIndex { word in wanted.contains { fold(word).contains($0) } } ?? 0)
    let start = max(0, min(hit - before, all.count - length))
    let end = min(all.count, start + length)
    return (start > 0 ? "… " : "") + all[start..<end].joined(separator: " ") + (end < all.count ? " …" : "")
  }

  /// As the database folds text for search (`search_fold`): curly quotes made straight, İ and ı
  /// as a plain i, then lowercase, the same as `LocalSearch.fold`. Lowercasing first made İ an i
  /// with a combining dot, which matched nothing the database folded.
  static func fold(_ text: String) -> String { LocalSearch.fold(text) }

  /// Words that name nothing on their own, left out when a query and a title are compared.
  private static let quiet: Set<String> = ["the", "a", "an", "of", "and", "in", "on", "to", "for"]

  /// A title's or a query's words, folded: lowercase, no marks or possessives, a plural as one.
  static func topicWords(_ s: String) -> [String] {
    s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil)
      .lowercased()
      .replacing(/['\u{2019}]s\b/, with: "")
      .split(whereSeparator: { !($0.isLetter || $0.isNumber) })
      .map(String.init)
      .filter { !$0.isEmpty && !quiet.contains($0) }
      .map { $0.count > 3 && $0.hasSuffix("s") && !$0.hasSuffix("ss") ? String($0.dropLast()) : $0 }
  }

  /// The topics, themes and figures a query names, as the site's `topicsNamed`: where the query is
  /// one, holds one close, or names a weighty word of a short title; the exact name first, then
  /// the shorter title, then the most discussed; three at most.
  static func topicsNamed(_ topics: [LibraryAPI.Topic], _ query: String) -> [LibraryAPI.Topic] {
    let asked = topicWords(query)
    guard !asked.isEmpty, query.trimmingCharacters(in: .whitespaces).count >= 3 else { return [] }
    let ranked = topics.compactMap { t -> (topic: LibraryAPI.Topic, rank: Int, size: Int)? in
      let title = topicWords(t.title)
      guard !title.isEmpty else { return nil }
      let titleIn = title.allSatisfy { asked.contains($0) }
      let askedIn = asked.allSatisfy { title.contains($0) }
      let exact = titleIn && askedIn
      let named = askedIn && title.count <= 3 && asked.contains { $0.count >= 4 }
      let held = titleIn && asked.count <= title.count + 3
      guard exact || named || held else { return nil }
      return (t, exact ? 0 : held ? 1 : 2, title.count)
    }
    return ranked
      .sorted { ($0.rank, $0.size, -$0.topic.positions) < ($1.rank, $1.size, -$1.topic.positions) }
      .prefix(3)
      .map(\.topic)
  }
}

/// What the field offers as the person types, first what Return picks (`suggestionsFor`), and
/// then the app's own places, as the system's search reaches into every room: a verse or a
/// passage, a sura by number or name, the introduction and an appendix by number or title, a
/// room or a list (Bookmarks, Practices, the Library), an artist or a track by name.
enum Suggestion: Hashable, Identifiable {
  case verse(VerseKey)
  case passage(SearchQuery.Reference)
  case sura(Int)
  case appendix(Int)
  case introduction
  case place(Place)
  case artist(String)
  case track(String)
  case search(String)
  /// The one word searched whole, in quotes, so "read" finds no bread.
  case word(String)
  /// The same search aimed at another scope, by its id.
  case searchIn(String, String)
  /// A search made lately on this phone.
  case recent(String)
  case ask(String)

  var id: String {
    switch self {
    case .word(let q): "w\(q)"
    case .searchIn(let q, let scope): "in-\(scope)-\(q)"
    case .verse(let k): "v\(k)"
    case .passage(let r): "p\(r.label)"
    case .sura(let n): "s\(n)"
    case .appendix(let n): "a\(n)"
    case .introduction: "intro"
    case .place(let p): "place-\(p.rawValue)"
    case .artist(let slug): "artist-\(slug)"
    case .track(let id): "track-\(id)"
    case .search(let q): "q\(q)"
    case .recent(let q): "r\(q)"
    case .ask(let q): "ask\(q)"
    }
  }

  /// The app's places a word can reach, each by its name and the words people use for it.
  enum Place: String, CaseIterable {
    case bookmarks, appendices, practices, music, favorites, library, communities

    var title: String {
      switch self {
      case .bookmarks: "Bookmarks"
      case .appendices: "Appendices"
      case .practices: "Prayer times"
      case .music: "Music"
      case .favorites: "Favorite tracks"
      case .library: "Library"
      case .communities: "Communities"
      }
    }

    var symbol: String {
      switch self {
      case .bookmarks: "bookmark"
      case .appendices: "doc.text"
      case .practices: "sun.horizon"
      case .music: "music.note"
      case .favorites: "heart"
      case .library: "books.vertical"
      case .communities: "person.3"
      }
    }

    fileprivate var words: [String] {
      switch self {
      case .bookmarks: ["bookmarks", "saved"]
      case .appendices: ["appendices", "appendix"]
      case .practices: ["practices", "prayer times", "prayers", "fasting", "ramadan"]
      case .music: ["music", "tracks"]
      case .favorites: ["favorites"]
      case .library: ["library", "submission library", "books", "works"]
      case .communities: ["communities", "community", "gatherings", "mosques"]
      }
    }

    fileprivate func matches(_ needle: String) -> Bool {
      words.contains { $0.hasPrefix(needle) }
    }
  }

  /// A single word of three letters or more, with no quotes yet, which the Quran's search can
  /// take whole.
  static func isOneWord(_ q: String) -> Bool {
    q.count >= 3 && q.allSatisfy { $0.isLetter || $0 == "'" }
  }

  /// At most ten, as the site's dock offers them: what the words name outright, the search and
  /// Ask SubmissionAI (asking leads when the words read as a question), the same search in
  /// Scripture where another scope is searched, the word alone where it is one, what the words
  /// name by title, then the same search in each other scope (`scope`, none inside one sura).
  @MainActor
  static func list(for query: String, scope: String? = nil) -> [Suggestion] {
    let q = query.trimmingCharacters(in: .whitespaces)
    guard !q.isEmpty else { return [] }
    let catalog = Catalog.shared
    var result: [Suggestion] = []
    if let ref = SearchQuery.reference(q) {
      if ref.last <= VerseKey.count(in: ref.chapter) {
        result.append(ref.isRange ? .passage(ref) : .verse(VerseKey(chapter: ref.chapter, verse: ref.first)))
      }
      result.append(.sura(ref.chapter))
      return result
    }
    if let n = SearchQuery.number(q), (1...114).contains(n) {
      result.append(.sura(n))
    }
    if let n = SearchQuery.appendix(q), catalog.appendices.isEmpty || catalog.appendices.contains(where: { $0.appendixNumber == n }) {
      return [.appendix(n)]
    }
    result += SearchQuery.asksQuestion(q) ? [.ask(q), .search(q)] : [.search(q), .ask(q)]
    // Where a scope narrows the search, the way back out to everything comes right after the ways
    // to ask and search, then the Quran's own words, ahead of the other scopes.
    if let scope, scope != Scope.everything.id { result.append(.searchIn(q, Scope.everything.id)) }
    if let scope, scope != "scripture" { result.append(.searchIn(q, "scripture")) }
    if isOneWord(q), scope == nil || scope == Scope.everything.id || scope == "scripture" { result.append(.word(q)) }
    let named = (catalog.chapters.value ?? []).filter {
      $0.names.contains { $0.localizedStandardContains(q) }
    }
    result += named.prefix(5).map { .sura($0.chapterNumber) }
    let needle = q.lowercased()
    if needle.count >= 3 {
      if "introduction".hasPrefix(needle) { result.append(.introduction) }
      result += catalog.appendices.filter { $0.title.localizedStandardContains(q) }.prefix(3).compactMap { $0.appendixNumber.map(Suggestion.appendix) }
      result += Place.allCases.filter { $0.matches(needle) }.map(Suggestion.place)
      let music = Music.shared
      result += music.artists.filter { $0.name.localizedStandardContains(q) }.prefix(2).map { .artist($0.slug) }
      result += (music.tracks.value ?? []).filter { $0.title.localizedStandardContains(q) }.prefix(2).map { .track($0.id) }
    }
    if let scope {
      result += Scopes.shared.all
        .filter { $0.id != scope && $0.id != Scope.everything.id && $0.id != "scripture" }
        .map { .searchIn(q, $0.id) }
    }
    return Array(result.prefix(10))
  }
}
