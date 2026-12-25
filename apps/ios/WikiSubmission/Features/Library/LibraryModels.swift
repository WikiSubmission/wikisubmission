import Foundation
import os
import Supabase
import SwiftUI
import WSTokens

/// `library_shelves`: a section (no parent) or a series within one, each sorting its works its
/// own way (`sort`: title, date_desc, date_asc).
struct LibraryShelf: Decodable, Identifiable, Hashable {
  let id: String
  let parentId: String?
  let slug: String
  let title: String
  let description: String
  let position: Int
  let sort: String
  /// Where the shelf is shown (`library_shelves.visibility`): the Library and the pages that lead
  /// to it, the Library's own pages alone, or neither (the Quran's, which has its own reader).
  let visibility: Visibility
  /// What the shelf's cards say under a title (`library_shelves.card_line`, set on the shelf's
  /// sheet on the dashboard): `auto`, `author`, `date`, `publisher`, `kind` or `none`. A series
  /// on `auto` takes its section's (`LibrarySection.cardLine`).
  let cardLine: String

  enum Visibility: String, Sendable {
    case visible, reduced, hidden
  }

  /// Whether the Library's own pages show the shelf.
  var listed: Bool { visibility != .hidden }
  /// Whether the pages that lead to the Library show it too, Explore among them.
  var onFront: Bool { visibility == .visible }

  enum CodingKeys: String, CodingKey {
    case id, slug, title, description, position, sort, listed, visibility
    case parentId = "parent_id"
    case cardLine = "card_line"
  }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    id = try c.decode(String.self, forKey: .id)
    parentId = try c.decodeIfPresent(String.self, forKey: .parentId)
    slug = try c.decode(String.self, forKey: .slug)
    title = try c.decode(String.self, forKey: .title)
    description = try c.decode(String.self, forKey: .description)
    position = try c.decode(Int.self, forKey: .position)
    sort = try c.decode(String.self, forKey: .sort)
    // A pack made before the shelves carried their visibility has whether they were listed, and
    // one made before that lists every shelf, as the site did.
    if let named = try c.decodeIfPresent(String.self, forKey: .visibility), let known = Visibility(rawValue: named) {
      visibility = known
    } else {
      visibility = try c.decodeIfPresent(Bool.self, forKey: .listed) == false ? .hidden : .visible
    }
    // A pack made before the shelves carried the choice leaves it to the card.
    cardLine = try c.decodeIfPresent(String.self, forKey: .cardLine) ?? "auto"
  }
}

/// A section with its series beneath it, as `libraryShelves` in `packages/db/src/library.ts`.
struct LibrarySection: Identifiable, Hashable {
  let shelf: LibraryShelf
  let series: [LibraryShelf]
  var id: String { shelf.id }
  /// The shelves works sit on: the series, or the section itself where it has none.
  var leaves: [LibraryShelf] { series.isEmpty ? [shelf] : series }

  /// The choice that applies to a shelf's cards: its own, or on `auto` its section's, as the
  /// site's catalog resolves it (`library_catalog.card_line`).
  func cardLine(for leaf: LibraryShelf) -> String {
    leaf.cardLine == "auto" ? shelf.cardLine : leaf.cardLine
  }

  /// The tone of a section's cards, as the site gives each (`librarySectionTone`).
  var tone: Color { LibrarySection.tone(for: shelf.slug) }

  static func tone(for slug: String) -> Color {
    switch slug {
    case "scripture": return WSTokens.Color.tileRose
    case "books": return WSTokens.Color.tileIndigo
    case "archives": return WSTokens.Color.tileTeal
    case "community": return WSTokens.Color.tileAmber
    default:
      let order = [WSTokens.Color.tileIndigo, WSTokens.Color.tileTeal, WSTokens.Color.tileSage, WSTokens.Color.tileAmber, WSTokens.Color.tileRose, WSTokens.Color.tilePlum]
      var h: UInt32 = 0
      for byte in slug.utf16 { h = h &* 31 &+ UInt32(byte) }
      return order[Int(h % UInt32(order.count))]
    }
  }
}

/// A row of the `library_catalog` view: a work as a list or a tile shows it.
struct Work: Decodable, Identifiable, Hashable {
  let id: String
  let slug: String
  let title: String
  let format: String?
  let description: String?
  let author: String?
  let publisher: String?
  let publishedOn: String?
  let shelfId: String?
  let shelfSlug: String?
  let shelfTitle: String?
  let sectionSlug: String?
  let sectionTitle: String?
  let aiAllowed: Bool?
  /// The kinds of file the Library keeps for it: a recording's `video` or `audio`, a `pdf`.
  let hosted: [String]?

  enum CodingKeys: String, CodingKey {
    case id, slug, title, format, description, author, publisher, hosted
    case publishedOn = "published_on"
    case shelfId = "shelf_id"
    case shelfSlug = "shelf_slug"
    case shelfTitle = "shelf_title"
    case sectionSlug = "section_slug"
    case sectionTitle = "section_title"
    case aiAllowed = "ai_allowed"
  }

  /// Who made it, else who published it (`libraryCredit`).
  var credit: String { author ?? publisher ?? String(localized: "Author not yet confirmed") }

  /// A card's words, the same two on every look: its title, then one line (the site's
  /// `workWords`). The shelf chooses the line on the dashboard (`choice`, `LibraryShelf.cardLine`):
  /// who made the work, its date, its publisher, its kind, or `none`, the title alone. On `auto`,
  /// and where the record lacks what the shelf chose, the line is who made the work; where that
  /// only repeats the shelf's name (a blog's posts, each credited to the blog), the next most
  /// useful thing the record holds: its date, its publisher, its shelf, its kind. On `auto` an
  /// issue of a newsletter is its issue as the title and its masthead as the line (`issueParts`),
  /// and a recording, video or audio, is its title alone.
  func words(_ choice: String = "auto") -> (line: String, title: String) {
    // A recording says its title alone unless its shelf chose a line.
    if choice == "none" || (choice == "auto" && format == "recording") { return ("", title) }
    if choice == "auto", format == "newsletter" {
      let parts = issueParts
      if !parts.masthead.isEmpty { return (parts.masthead, parts.issue) }
    }
    let chosen: String
    switch choice {
    case "author": chosen = author ?? publisher ?? ""
    case "date": chosen = date
    case "publisher": chosen = publisher ?? ""
    case "kind": chosen = kind
    default: chosen = ""
    }
    let shelf = shelfTitle ?? ""
    // A credit that says more than the shelf's own name; empty otherwise.
    func said(_ credit: String?) -> String {
      guard let credit, credit != shelf else { return "" }
      return credit
    }
    let held: [String] = [chosen, said(author), date, said(publisher), shelf]
    return (held.first { !$0.isEmpty } ?? kind, title)
  }

  /// What a card leaves unsaid, for its long press (the site's `workMore`): the work's kind, who
  /// made it and when; an issue's date is left out, since it is in its title.
  var facts: [String] {
    let issue = format == "newsletter" && !issueParts.masthead.isEmpty
    let credit = [author ?? "", publisher ?? ""].first { !$0.isEmpty } ?? ""
    let held: [String] = [kind, credit, issue ? "" : date]
    return held.filter { !$0.isEmpty }
  }

  var year: String? { publishedOn.map { String($0.prefix(4)) } }

  /// What the work is, as the site names its kinds (`LIBRARY_KINDS`).
  var kind: String { Work.name(ofKind: format) }

  /// A kind's name, as the site names it (`LIBRARY_KINDS`); plural where more than one is meant.
  static func name(ofKind format: String?, plural: Bool = false) -> String {
    switch format {
    case "book": plural ? String(localized: "Books") : String(localized: "Book")
    case "recording": plural ? String(localized: "Recordings") : String(localized: "Recording")
    case "newsletter": plural ? String(localized: "Newsletters") : String(localized: "Newsletter")
    case "article": plural ? String(localized: "Articles") : String(localized: "Article")
    case "document": plural ? String(localized: "Documents") : String(localized: "Document")
    case "scripture": String(localized: "Scripture")
    default: plural ? String(localized: "Works") : String(localized: "Work")
    }
  }

  /// An issue's title as its masthead over its issue, as the newsletters are named ("Submitters
  /// Perspective, March 1990"): the name before the first comma, the issue after it; a title
  /// with no comma is the issue alone (the site's `issueParts`).
  var issueParts: (masthead: String, issue: String) {
    guard let at = title.range(of: ", ") else { return ("", title) }
    return (String(title[..<at.lowerBound]), String(title[at.upperBound...]))
  }

  /// The date no finer than the record knows it, as the site's `libraryDate` writes it: a month's
  /// first day is the month ("October 1989"), a year's first day the year ("1982"), and an
  /// article's date always its day. An issue or a recording is dated by its month, so its January
  /// 1 is the month too ("January 1990").
  var date: String {
    guard let publishedOn else { return "" }
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .iso8601)
    f.timeZone = TimeZone(identifier: "UTC")
    f.dateFormat = "yyyy-MM-dd"
    let text = String(publishedOn.prefix(10))
    guard let day = f.date(from: text) else { return String(publishedOn.prefix(4)) }
    let style = Date.FormatStyle(timeZone: TimeZone(identifier: "UTC")!).locale(Locale(identifier: "en_US"))
    if format != "article" && text.hasSuffix("-01") {
      let byMonth = format == "newsletter" || format == "recording"
      if !byMonth, text.dropFirst(5).hasPrefix("01-") { return String(text.prefix(4)) }
      return day.formatted(style.year().month(.wide))
    }
    return day.formatted(style.year().month(.wide).day())
  }
}

/// `library_resources`: a file hosted here, or a link to where the work also lives.
struct WorkResource: Decodable, Identifiable, Hashable {
  let id: String
  let kind: String
  let label: String
  let mediaType: String?
  let storagePath: String?
  let url: String?
  let sizeBytes: Int?
  /// The kept file's SHA-256, which a backup or a correction names it by.
  let fileHash: String?
  /// An unlisted work's id, which the site's file route asks to be told (`LibraryAPI.unlisted`).
  var unlistedWork: String? = nil

  enum CodingKeys: String, CodingKey {
    case id, kind, label, url
    case mediaType = "media_type"
    case storagePath = "storage_path"
    case sizeBytes = "size_bytes"
    case fileHash = "file_hash"
  }

  /// The file's type as a reader names it: PDF, MP3, or the bare subtype when it is not common
  /// (`libraryMedia`).
  var mediaName: String {
    guard let mediaType, !mediaType.isEmpty else { return "" }
    let names = [
      "application/pdf": "PDF", "application/epub+zip": "EPUB", "audio/mpeg": "MP3",
      "audio/mp4": "M4A", "video/mp4": "MP4",
    ]
    return names[mediaType] ?? (mediaType.split(separator: "/").last.map { $0.uppercased() } ?? "")
  }

  /// The file's size in the units a reader knows, in steps of 1,024 as the site counts them
  /// (`librarySize`).
  var size: String {
    guard let sizeBytes, sizeBytes > 0 else { return "" }
    let units = ["B", "KB", "MB", "GB"]
    var value = Double(sizeBytes)
    var at = 0
    while value >= 1024, at < units.count - 1 {
      value /= 1024
      at += 1
    }
    let number = value >= 10 || at == 0 ? String(Int(value.rounded())) : String(format: "%.1f", value)
    return "\(number) \(units[at])"
  }

  var isKept: Bool { storagePath != nil }
  var link: URL? { url.flatMap { $0.hasPrefix("https://") ? URL(string: $0) : nil } }

  /// The hosts a work's backups live on, as a reader knows them (`libraryLinkHost`).
  var host: String {
    guard let link, var host = link.host() else { return "" }
    if host.hasPrefix("www.") { host.removeFirst(4) }
    switch host {
    case "youtube.com", "youtu.be": return "YouTube"
    case "masjidtucson.org": return "Masjid Tucson"
    case "qurantalkblog.com": return "Quran Talk Blog"
    case "cdn.wikisubmission.org": return String(localized: "Alternative link")
    default: return host
    }
  }

  /// What a link is called: its own name where an editor gave one, else its host (`libraryLinkLabel`).
  var linkLabel: String {
    let generic = ["original source", "video", "audio", "pdf", "youtube"].contains(label.lowercased())
    if !generic, !label.isEmpty { return label }
    return host.isEmpty ? label : host
  }

  /// A kept file's address on the site, named for the work (`fileHref`): the route reads the id.
  func fileURL(title: String) -> URL {
    let ext = Self.extensions[mediaType ?? ""] ?? (storagePath.flatMap { $0.split(separator: ".").last.map(String.init) } ?? "")
    var base = title.isEmpty ? (label.isEmpty ? "file" : label) : title
    base = String(base.map { $0 < " " || "\"\\/".contains($0) ? "_" : $0 })
    let name = ext.isEmpty || base.lowercased().hasSuffix(".\(ext)") ? base : "\(base).\(ext)"
    let address = AppConfig.siteURL.appending(path: "library/file/\(id)/\(name)")
    guard let unlistedWork else { return address }
    return address.appending(queryItems: [URLQueryItem(name: "link", value: unlistedWork)])
  }

  private static let extensions = [
    "application/pdf": "pdf", "audio/mpeg": "mp3", "audio/mp4": "m4a", "video/mp4": "mp4",
    "text/plain": "txt", "text/vtt": "vtt", "audio/ogg": "ogg", "video/webm": "webm",
  ]
}

/// A work's text as the Library keeps it, a part a page, paragraph or moment. A part of prose
/// says in its meta what it was on its page (`htmlBlocks`): a heading with its level, a
/// quotation, a list's item, numbered or not; nothing for a paragraph.
struct WorkTextPart: Decodable, Identifiable, Hashable {
  let id: String
  let position: Int
  let body: String
  let locationKind: String
  let meta: [String: AnyJSON]?

  enum CodingKeys: String, CodingKey {
    case id, position, body, meta
    case locationKind = "location_kind"
  }

  /// What a part was on its page; `continued` is an issue's "Cont'd on page 2" line, `table` a
  /// table whole, its cells in `rows`.
  enum Shape: String { case paragraph, heading, quote, item, continued, table }

  var shape: Shape { meta?["shape"]?.stringValue.flatMap(Shape.init) ?? .paragraph }

  /// The words as they read. Text imported before inline marks were taken out cleanly keeps a
  /// gap where one stood ("the contempt ."): it is closed before punctuation and before a dash
  /// run into the next word, as the site's `tidy` closes it. A page's lines are joined first.
  var text: String {
    (locationKind == "page" ? Self.joined(body) : body)
      .replacing(/[ \t]+([.,;:!?)\]”’])/) { String($0.output.1) }
      .replacing(/[ \t]+\u{2014}(?=\S)/, with: "\u{2014}")
  }
  /// A page's hard-wrapped lines as one paragraph, as the site joins them; a blank line stays a
  /// break between paragraphs.
  private static func joined(_ body: String) -> String {
    body.split(separator: "\n\n")
      .map { block in
        block.split(separator: "\n")
          .map { $0.trimmingPrefix(while: \.isWhitespace) }
          .map { String($0.reversed().drop(while: \.isWhitespace).reversed()) }
          .filter { !$0.isEmpty }
          .joined(separator: " ")
      }
      .filter { !$0.isEmpty }
      .joined(separator: "\n\n")
  }
  var level: Int { meta?["level"]?.intValue ?? 2 }
  var ordered: Bool { meta?["ordered"]?.boolValue ?? false }
  /// A table's rows of cells, the first `head` of them naming its columns.
  var rows: [[String]] {
    meta?["rows"]?.arrayValue?.map { row in row.arrayValue?.map { $0.stringValue ?? "" } ?? [] } ?? []
  }
  var head: Int { meta?["head"]?.intValue ?? 0 }

  /// The part in stretches of one script each: a verse quoted in Arabic beside its English, in
  /// one part or on lines of their own, comes apart so each is set in its own direction. A
  /// stretch is Arabic when most of its letters are; an Arabic word or two in an English sentence
  /// stays in the sentence.
  var stretches: [(text: String, arabic: Bool)] {
    var result: [(text: String, arabic: Bool)] = []
    for line in text.split(separator: "\n", omittingEmptySubsequences: false) {
      var words: [(word: Substring, arabic: Bool?)] = line.split(separator: " ").map { ($0, Self.script($0)) }
      // A word with no letters (a figure, a bracket) goes with the stretch it stands in, or at the
      // line's start with the stretch it opens.
      var last: Bool?
      for i in words.indices {
        if let arabic = words[i].arabic { last = arabic } else { words[i].arabic = last }
      }
      let opens = words.first { $0.arabic != nil }?.arabic
      for i in words.indices where words[i].arabic == nil { words[i].arabic = opens }
      var groups: [(words: [Substring], arabic: Bool)] = []
      for (word, arabic) in words {
        let arabic = arabic ?? false
        if let tail = groups.last, tail.arabic == arabic { groups[groups.count - 1].words.append(word) }
        else { groups.append(([word], arabic)) }
      }
      // A short Arabic stretch inside English is a word the sentence names, not a verse.
      for i in groups.indices where groups[i].arabic && groups[i].words.count < 3 && groups.count > 1 {
        groups[i].arabic = false
      }
      var merged: [(text: String, arabic: Bool)] = []
      for group in groups {
        let words = group.words.joined(separator: " ")
        if let tail = merged.last, tail.arabic == group.arabic { merged[merged.count - 1].text += " " + words }
        else { merged.append((words, group.arabic)) }
      }
      if merged.isEmpty { merged = [("", false)] }
      for stretch in merged {
        if let tail = result.last, tail.arabic == stretch.arabic { result[result.count - 1].text += "\n" + stretch.text }
        else { result.append(stretch) }
      }
    }
    return result
      .map { (text: $0.text.trimmingCharacters(in: .whitespacesAndNewlines), arabic: $0.arabic) }
      .filter { !$0.text.isEmpty }
  }

  /// Whether the part holds Arabic set apart from its English, so it is drawn in stretches.
  var hasArabic: Bool { stretches.contains(where: \.arabic) }

  /// A word's script: Arabic when most of its letters are, none when it has no letters.
  private static func script(_ word: Substring) -> Bool? {
    var arabic = 0
    var letters = 0
    for scalar in word.unicodeScalars where scalar.properties.isAlphabetic {
      letters += 1
      switch scalar.value {
      case 0x0600...0x06FF, 0x0750...0x077F, 0x08A0...0x08FF, 0xFB50...0xFDFF, 0xFE70...0xFEFF: arabic += 1
      default: break
      }
    }
    return letters == 0 ? nil : arabic * 2 > letters
  }
}

/// One entry of a long work's contents: a heading its import marked as a chapter (depth 1) or a
/// section of one (depth 2), as a GitBook's pages are (`libraryOutline`).
struct WorkOutlineEntry: Identifiable, Hashable, Sendable {
  let position: Int
  let title: String
  let depth: Int
  var id: Int { position }
}

/// The Library's reads, the site's (`packages/db/src/library.ts`), through the public rows: from
/// the phone's copy of the `library` pack where it is held (a work's text from `library-text`),
/// else the network (docs/Features/offline.md). The pack holds what a stranger may read, so for a
/// signed-in reader, who may see a private source, the network answers first and the store
/// stands in when it cannot.
enum LibraryAPI {
  private static var db: SupabaseClient { Backend.client }

  /// The unlisted works a link has opened since launch. The database gives one only to a request
  /// that names it (`x-ws-link`), and no pack holds it, so every read of one says so and goes to
  /// the network.
  private static let opened = OSAllocatedUnfairLock(initialState: Set<String>())
  private static func unlisted(_ work: String) -> Bool { opened.withLock { $0.contains(work) } }

  /// A table as one work is read from it: an unlisted work's by the public's own reader, naming it.
  private static func source(_ table: String, work: String) -> PostgrestQueryBuilder {
    unlisted(work) ? Backend.reader.from(table).setHeader(name: "x-ws-link", value: work) : db.from(table)
  }

  private static func read<T: Sendable>(
    of work: String, _ pack: String = "library",
    store: @Sendable (ContentDatabase) async throws -> T, network: @escaping @Sendable () async throws -> T
  ) async throws -> T {
    if unlisted(work) { return try await network() }
    return try await read(pack, store: store, network: network)
  }

  private static func read<T: Sendable>(
    _ pack: String = "library", store: @Sendable (ContentDatabase) async throws -> T, network: @escaping @Sendable () async throws -> T
  ) async throws -> T {
    try await ContentDatabase.read(pack, networkFirst: Backend.client.auth.currentSession != nil, store: store, network: network)
  }

  /// The Library's sections with their series. `listed` keeps to the sections and series its
  /// browsing surfaces show (`listedLibrary` on the site), those not hidden, leaving out a section
  /// whose series are all set off; a section's own page reads them all, since one set off stays
  /// reachable by link. Explore keeps to the visible alone (`LibraryCatalog.shelves(front:)`).
  static func sections(listed: Bool = true) async throws -> [LibrarySection] {
    let all: [LibraryShelf] = try await read {
      // Every column the pack holds, so a pack from before `visibility` still reads.
      try await $0.decode(LibraryShelf.self, table: "library_shelves",
        "select * from library_shelves order by position, title limit 500")
    } network: {
      try await db.from("library_shelves")
        .select("id, parent_id, slug, title, description, position, sort, listed, visibility, card_line")
        .order("position").order("title").limit(500)
        .execute().value
    }
    return all.filter { $0.parentId == nil && ($0.listed || !listed) }.compactMap { section in
      let series = all.filter { $0.parentId == section.id }
      guard listed else { return LibrarySection(shelf: section, series: series) }
      let shown = series.filter(\.listed)
      return !series.isEmpty && shown.isEmpty ? nil : LibrarySection(shelf: section, series: shown)
    }
  }

  /// How many works each shelf holds, as the viewer may see them.
  static func counts() async throws -> [String: Int] {
    struct Count: Decodable, Sendable {
      let shelfId: String
      let total: Int
      enum CodingKeys: String, CodingKey {
        case shelfId = "shelf_id"
        case total
      }
    }
    let rows: [Count] = try await read {
      try await $0.decode(Count.self, table: "library_counts", "select shelf_id, total from library_counts")
    } network: {
      try await db.rpc("library_counts", params: ["p_query": AnyJSON.string("")]).execute().value
    }
    return Dictionary(rows.map { ($0.shelfId, $0.total) }, uniquingKeysWith: { a, _ in a })
  }

  static let columns = "id, slug, title, format, description, author, publisher, published_on, shelf_id, shelf_slug, shelf_title, section_slug, section_title, ai_allowed, hosted"

  /// The pictures behind works' tiles, by work id: a recording's YouTube thumbnail, from the
  /// `youtube_id` its import kept in the work's meta. The 640 by 480 frame is the largest every
  /// video has; the 16:9 picture sits letterboxed in it.
  /// What a shelf draws works with beyond their rows, in one read of their meta (the site's
  /// `libraryExtras`): a recording's YouTube thumbnail, from the `youtube_id` its import kept,
  /// and the first articles an issue lists, by title. Only recordings and newsletters are asked.
  static func extras(works: [String]) async throws -> WorkExtras {
    guard !works.isEmpty, await Connection.isOnline else { return WorkExtras() }
    struct Row: Decodable {
      let id: String
      let youtube: String?
      let contents: AnyJSON?
    }
    let rows: [Row] = try await source("library_works", work: works.count == 1 ? works[0] : "")
      .select("id, youtube:meta->>youtube_id, contents:meta->contents").in("id", values: works)
      .execute().value
    var extras = WorkExtras()
    for row in rows {
      if let youtube = row.youtube, let url = URL(string: "https://i.ytimg.com/vi/\(youtube)/sddefault.jpg") {
        extras.covers[row.id] = url
      }
      if case .array(let items)? = row.contents {
        let titles = items.prefix(WorkExtras.contentsShown).compactMap { item -> String? in
          guard case .object(let article) = item, case .string(let title)? = article["title"] else { return nil }
          let trimmed = title.trimmingCharacters(in: .whitespaces)
          return trimmed.isEmpty ? nil : trimmed
        }
        if !titles.isEmpty { extras.contents[row.id] = Array(titles) }
      }
    }
    return extras
  }

  /// What a work's page says of it beyond its catalog row, from its record (`libraryWork` on the
  /// site): its standing, its editor and the articles an issue lists, kept in its meta, and
  /// whether its credits are all its authors'. The pack keeps none of them: a work opened before
  /// has them kept and shows them with no connection (`Kept`), a signed-in reader's apart.
  static func details(work: String) async throws -> WorkDetails {
    struct Row: Decodable {
      let authority: String?
      let editor: String?
      let contents: AnyJSON?
    }
    struct Credit: Decodable {
      let role: String?
    }
    let account = Backend.client.auth.currentSession != nil
    let rows = try await Kept.read([Row].self, "work-record-\(work)", account: account) {
      try await source("library_works", work: work)
        .select("authority, editor:meta->>editor, contents:meta->contents").eq("id", value: work).limit(1)
        .execute().data
    }
    let credits = (try? await Kept.read([Credit].self, "work-credits-\(work)", account: account) {
      try await source("library_work_authors", work: work)
        .select("role").eq("work_id", value: work).limit(100)
        .execute().data
    }) ?? []
    var details = WorkDetails()
    guard let row = rows.first else { return details }
    details.authority = row.authority
    details.editor = row.editor.flatMap { $0.isEmpty ? nil : $0 }
    details.authorsOnly = credits.allSatisfy { ($0.role ?? "author") == "author" }
    if case .array(let items)? = row.contents {
      details.articles = items.compactMap { item in
        guard case .object(let article) = item, let title = article["title"]?.stringValue, !title.isEmpty,
              let page = article["page"]?.intValue ?? article["page"]?.doubleValue.map(Int.init) else { return nil }
        return WorkDetails.Article(title: title, author: article["author"]?.stringValue ?? "", page: page)
      }
    }
    return details
  }

  /// A search's words as the catalog takes them (`libraryWords`): letters, digits, spaces and
  /// hyphens, a hundred at most; nothing else can reach the query.
  static func words(_ query: String) -> String {
    String(query.prefix(100)).map { $0.isLetter || $0.isNumber || $0 == " " || $0 == "-" ? $0 : " " }
      .reduce(into: "") { $0.append($1) }
      .trimmingCharacters(in: .whitespaces)
  }

  /// A page of a shelf's works in the shelf's own order, or the one the reader chose (`sort`:
  /// date_desc, date_asc or title), found by title or credit where `query` names words, of one
  /// `kind` or one `year` alone where set (the site's `?kind=` and `?year=`); one more than
  /// asked says there are more.
  static func entries(shelf: LibraryShelf, sort: String? = nil, query: String = "", kind: String? = nil, year: Int? = nil, page: Int = 1, limit: Int = 50) async throws -> (rows: [Work], more: Bool) {
    let sorting = sort ?? shelf.sort
    let needle = words(query)
    let rows: [Work] = try await read { store in
      var order: [String] = switch sorting {
      case "date_desc": ["published_on desc nulls last"]
      case "date_asc": ["published_on asc nulls last"]
      default: []
      }
      if sorting != "title" { order.append("position asc nulls last") }
      order += ["title collate nocase", "id"]
      var found = needle.isEmpty ? "" : " and (title like ? or author like ?)"
      var values: [ContentDatabase.Value] = [.text(shelf.id)]
      if !needle.isEmpty { values += [.text("%\(needle)%"), .text("%\(needle)%")] }
      if let kind { found += " and format = ?"; values.append(.text(kind)) }
      if let year {
        found += " and published_on >= ? and published_on <= ?"
        values += [.text("\(year)-01-01"), .text("\(year)-12-31")]
      }
      values += [.integer(Int64(limit + 1)), .integer(Int64((page - 1) * limit))]
      return try await store.decode(Work.self, table: "library_catalog",
        "select \(columns) from library_catalog where shelf_id = ?\(found) order by \(order.joined(separator: ", ")) limit ? offset ?",
        values)
    } network: {
      var filtered = db.from("library_catalog").select(columns).eq("shelf_id", value: shelf.id)
      if !needle.isEmpty { filtered = filtered.or("title.ilike.%\(needle)%,author.ilike.%\(needle)%") }
      if let kind { filtered = filtered.eq("format", value: kind) }
      if let year { filtered = filtered.gte("published_on", value: "\(year)-01-01").lte("published_on", value: "\(year)-12-31") }
      var query: PostgrestTransformBuilder = switch sorting {
      case "date_desc": filtered.order("published_on", ascending: false, nullsFirst: false)
      case "date_asc": filtered.order("published_on", ascending: true, nullsFirst: false)
      default: filtered
      }
      if sorting != "title" { query = query.order("position", ascending: true, nullsFirst: false) }
      return try await query.order("title").order("id")
        .range(from: (page - 1) * limit, to: page * limit)
        .execute().value
    }
    return (Array(rows.prefix(limit)), rows.count > limit)
  }

  /// Works across every shelf whose title or credit holds each word typed, by title, a page of
  /// them, as Library search finds them (`LibrarySearch`): the published alone.
  static func find(_ query: String, limit: Int = 60) async throws -> [Work] {
    let terms = Self.words(query).split(separator: " ").map(String.init).filter { !$0.isEmpty }
    guard !terms.isEmpty else { return [] }
    return try await read { store in
      let found = terms.map { _ in " and (title like ? or author like ?)" }.joined()
      let values: [ContentDatabase.Value] = terms.flatMap { [.text("%\($0)%"), .text("%\($0)%")] } + [.integer(Int64(limit))]
      return try await store.decode(Work.self, table: "library_catalog",
        "select \(columns) from library_catalog where status = 'published'\(found) order by title collate nocase, id limit ?",
        values)
    } network: {
      var filtered = db.from("library_catalog").select(columns).eq("status", value: "published")
      // Each word an `or` of its own, which PostgREST joins with and.
      for word in terms { filtered = filtered.or("title.ilike.%\(word)%,author.ilike.%\(word)%") }
      return try await filtered.order("title").order("id").limit(limit).execute().value
    }
  }

  static func work(slug: String) async throws -> Work? {
    let rows: [Work] = try await read {
      try await $0.decode(Work.self, table: "library_catalog",
        "select \(columns) from library_catalog where slug = ? and status = 'published' limit 1", [.text(slug)])
    } network: {
      try await db.from("library_catalog").select(columns)
        .eq("slug", value: slug).eq("status", value: "published").limit(1)
        .execute().value
    }
    if let work = rows.first { return work }
    return try await byLink(slug: slug)
  }

  /// A work taken off the lists, which its address still opens.
  private static func byLink(slug: String) async throws -> Work? {
    guard await Connection.isOnline else { return nil }
    let rows: [Work] = try await Backend.reader.from("library_catalog")
      .setHeader(name: "x-ws-link", value: slug)
      .select(columns).eq("slug", value: slug).eq("status", value: "unlisted").limit(1)
      .execute().value
    guard let work = rows.first else { return nil }
    opened.withLock { _ = $0.insert(work.id) }
    return work
  }

  /// The titles of works by slug, as a bookmark names one.
  static func titles(_ slugs: [String]) async -> [String: String] {
    guard !slugs.isEmpty else { return [:] }
    let rows: [[String: AnyJSON]] = (try? await read {
      try await $0.decode([String: AnyJSON].self, table: "library_catalog",
        "select slug, title from library_catalog where slug in (\(ContentDatabase.marks(slugs.count)))", slugs.map { .text($0) })
    } network: {
      try await db.from("library_catalog").select("slug, title").in("slug", values: slugs).execute().value
    }) ?? []
    var titles: [String: String] = [:]
    for row in rows {
      if let slug = row["slug"]?.stringValue, let title = row["title"]?.stringValue { titles[slug] = title }
    }
    return titles
  }

  static func resources(work: String) async throws -> [WorkResource] {
    let resources: [WorkResource] = try await read(of: work) {
      try await $0.decode(WorkResource.self, table: "library_resources",
        "select id, kind, label, media_type, storage_path, url, size_bytes, file_hash from library_resources where work_id = ? order by created_at limit 100",
        [.text(work)])
    } network: {
      try await source("library_resources", work: work)
        .select("id, kind, label, media_type, storage_path, url, size_bytes, file_hash")
        .eq("work_id", value: work).order("created_at").limit(100)
        .execute().value
    }
    guard unlisted(work) else { return resources }
    return resources.map { var file = $0; file.unlistedWork = work; return file }
  }

  /// A topic of the Library, with how much stands on it: the positions SubmissionAI holds and
  /// the works that treat it.
  struct Topic: Decodable, Hashable, Identifiable {
    let slug: String
    let title: String
    /// A Library topic, or one of the Quran's themes or figures; absent from a pack made before
    /// topics had kinds.
    var kind: String? = nil
    let positions: Int
    let works: Int
    /// The passages a theme's or a figure's page opens with; absent from a pack made before topics
    /// counted them.
    var passages: Int? = nil
    var id: String { slug }
  }

  /// Every topic, theme and figure with anything on it, passages included, for a search to name
  /// (`SearchQuery.topicsNamed`): from the network, else the pack's topics.
  static func subjects() async -> [Topic] {
    if let rows: [Topic] = try? await db.rpc("library_topic_counts").execute().value {
      return rows.filter { $0.positions > 0 || $0.works > 0 || ($0.passages ?? 0) > 0 }
    }
    return (try? await topics()) ?? []
  }

  /// Every topic with something on it, the most discussed first, as the site's /topics
  /// lists them (`library_topic_counts`): a theme or a figure with passages alone counts, as it
  /// does on the site and on Android.
  static func topics() async throws -> [Topic] {
    let rows: [Topic] = try await read {
      // Every column the pack holds, so a pack from before `passages` still reads.
      try await $0.decode(Topic.self, table: "library_topic_counts", "select * from library_topic_counts")
    } network: {
      try await db.rpc("library_topic_counts").execute().value
    }
    return rows.filter { $0.positions > 0 || $0.works > 0 || ($0.passages ?? 0) > 0 }
      .sorted { ($0.positions, $0.works, $1.title) > ($1.positions, $1.works, $0.title) }
  }

  /// Each subject's opening, by slug, for a list to show under its name (`library_topic_lines`):
  /// the start of its account, kept for a phone with no connection; none where it cannot be read.
  static func topicLines() async -> [String: String] {
    struct Row: Decodable, Sendable { let slug: String; let line: String }
    let rows = (try? await Kept.read([Row].self, "library-topic-lines") {
      try await db.rpc("library_topic_lines").execute().data
    }) ?? []
    return Dictionary(rows.map { ($0.slug, $0.line) }, uniquingKeysWith: { first, _ in first })
  }

  /// A topic a work is filed under, by its slug and its title: its page (`TopicView`).
  struct WorkTopic: Decodable, Hashable, Identifiable, Sendable {
    let slug: String
    let title: String
    var id: String { slug }
  }

  static func topics(work: String) async throws -> [WorkTopic] {
    struct Row: Decodable, Sendable {
      let topic: WorkTopic?
      enum CodingKeys: String, CodingKey { case topic = "library_topics" }
    }
    return try await read(of: work) {
      try await $0.decode(WorkTopic.self, table: "library_topics",
        "select t.slug, t.title from library_work_topics w join library_topics t on t.id = w.topic_id where w.work_id = ? limit 100",
        [.text(work)])
    } network: {
      let rows: [Row] = try await source("library_work_topics", work: work)
        .select("library_topics(slug, title)").eq("work_id", value: work).limit(100)
        .execute().value
      return rows.compactMap(\.topic)
    }
  }

  /// The topics a page of works is filed under, by work id, in one read.
  static func topics(works: [String]) async throws -> [String: [WorkTopic]] {
    guard !works.isEmpty else { return [:] }
    struct Filed: Decodable, Sendable {
      let work: String
      let slug: String
      let title: String
    }
    struct Row: Decodable, Sendable {
      let work: String
      let topic: WorkTopic?
      enum CodingKeys: String, CodingKey {
        case work = "work_id"
        case topic = "library_topics"
      }
    }
    let filed: [Filed] = try await read {
      try await $0.decode(Filed.self, table: "library_topics",
        "select w.work_id as work, t.slug, t.title from library_work_topics w join library_topics t on t.id = w.topic_id where w.work_id in (\(ContentDatabase.marks(works.count))) order by t.title",
        works.map { .text($0) })
    } network: {
      let rows: [Row] = try await db.from("library_work_topics")
        .select("work_id, library_topics(slug, title)").in("work_id", values: works)
        .execute().value
      return rows.compactMap { row in row.topic.map { Filed(work: row.work, slug: $0.slug, title: $0.title) } }
        .sorted { $0.title < $1.title }
    }
    return Dictionary(grouping: filed, by: \.work).mapValues { $0.map { WorkTopic(slug: $0.slug, title: $0.title) } }
  }

  /// What a shelf holds to choose by (`libraryFacets`): the kinds of work on it and the years its
  /// works were published, each with how many, most first for kinds and newest first for years.
  struct Facets {
    let kinds: [(kind: String, count: Int)]
    let years: [(year: Int, count: Int)]
  }

  static func facets(shelf: LibraryShelf) async throws -> Facets {
    struct Facet: Decodable, Sendable {
      let format: String?
      let publishedOn: String?
      enum CodingKeys: String, CodingKey {
        case format
        case publishedOn = "published_on"
      }
    }
    let rows: [Facet] = try await read { store in
      try await store.decode(Facet.self, table: "library_catalog",
        "select format, published_on from library_catalog where shelf_id = ? limit 5000", [.text(shelf.id)])
    } network: {
      try await db.from("library_catalog").select("format, published_on").eq("shelf_id", value: shelf.id).limit(5000)
        .execute().value
    }
    var kinds: [String: Int] = [:]
    var years: [Int: Int] = [:]
    for row in rows {
      if let format = row.format { kinds[format, default: 0] += 1 }
      if let year = row.publishedOn.flatMap({ Int($0.prefix(4)) }) { years[year, default: 0] += 1 }
    }
    return Facets(
      kinds: kinds.sorted { $0.value == $1.value ? $0.key < $1.key : $0.value > $1.value }.map { (kind: $0.key, count: $0.value) },
      years: years.sorted { $0.key > $1.key }.map { (year: $0.key, count: $0.value) })
  }

  /// Where a work of scripture is read: a chapter, the introduction (0) or an appendix.
  static func reader(work: String) async throws -> Route? {
    let rows: [[String: AnyJSON]] = try await read(of: work) {
      try await $0.decode([String: AnyJSON].self, table: "library_works", "select domain_ref from library_works where id = ? limit 1", [.text(work)])
    } network: {
      try await source("library_works", work: work).select("domain_ref").eq("id", value: work).limit(1).execute().value
    }
    guard case .object(let ref)? = rows.first?["domain_ref"] else { return nil }
    switch ref["kind"]?.stringValue {
    case "chapter": return ref["chapter"]?.intValue.map { .sura($0) }
    case "document": return ref["number"]?.intValue.map { $0 == 0 ? .introduction() : .appendix($0) }
    default: return nil
    }
  }

  /// A recording's transcript, every timed line in order with the second it starts, read a
  /// thousand at a time (PostgREST's most). Only from the network: the phone's pack keeps a
  /// part's words but not its time, and a recording streams anyway.
  static func transcript(work: String) async throws -> [TranscriptCue] {
    struct Row: Decodable {
      let position: Int
      let body: String
      let start: Double?
      enum CodingKeys: String, CodingKey {
        case position, body
        case start = "start_seconds"
      }
    }
    let page = 1000
    var rows: [Row] = []
    while true {
      let chunk: [Row] = try await source("library_text_parts", work: work)
        .select("position, body, start_seconds")
        .eq("work_id", value: work).eq("location_kind", value: "time")
        .order("position").range(from: rows.count, to: rows.count + page - 1)
        .execute().value
      rows += chunk
      if chunk.count < page { break }
    }
    return rows.compactMap { row in row.start.map { TranscriptCue(position: row.position, body: row.body, start: $0) } }
  }

  /// A run of a work's text in order, the parts after `after`: the first run as the work opens,
  /// then the next each time the reader nears the end of what is held.
  static func text(work: String, after: Int = -1, limit: Int = 200) async throws -> [WorkTextPart] {
    try await read(of: work, "library-text") {
      try await $0.decode(WorkTextPart.self, table: "library_text_parts",
        "select id, position, body, location_kind, meta from library_text_parts where work_id = ? and position > ? order by position limit ?",
        [.text(work), .integer(Int64(after)), .integer(Int64(limit))])
    } network: {
      try await source("library_text_parts", work: work)
        .select("id, position, body, location_kind, meta")
        .eq("work_id", value: work).gt("position", value: after)
        .order("position").limit(limit)
        .execute().value
    }
  }

  /// One page of a long work read by its contents (`librarySection`): the parts from an entry's
  /// heading up to the next entry's, or to the end for the last.
  static func section(work: String, from: Int, until: Int?) async throws -> [WorkTextPart] {
    var parts: [WorkTextPart] = []
    while true {
      let after = parts.last?.position ?? from - 1
      let end = until ?? Int(Int32.max)
      let chunk: [WorkTextPart] = try await read(of: work, "library-text") {
        try await $0.decode(WorkTextPart.self, table: "library_text_parts",
          "select id, position, body, location_kind, meta from library_text_parts where work_id = ? and position > ? and position < ? order by position limit 1000",
          [.text(work), .integer(Int64(after)), .integer(Int64(end))])
      } network: {
        try await source("library_text_parts", work: work)
          .select("id, position, body, location_kind, meta")
          .eq("work_id", value: work).gt("position", value: after).lt("position", value: end)
          .order("position").limit(1000)
          .execute().value
      }
      parts += chunk
      if chunk.count < 1000 { return parts }
    }
  }

  /// A long work's contents across all its text (`libraryOutline`): the headings its import
  /// marked with a depth. Empty for a work whose import marked none.
  static func outline(work: String) async throws -> [WorkOutlineEntry] {
    struct Row: Decodable, Sendable {
      let position: Int
      let body: String
      let meta: [String: AnyJSON]?
    }
    let rows: [Row] = try await read(of: work, "library-text") {
      try await $0.decode(Row.self, table: "library_text_parts",
        "select position, body, meta from library_text_parts where work_id = ? and instr(meta, '\"outline\"') > 0 order by position limit 2000",
        [.text(work)])
    } network: {
      try await source("library_text_parts", work: work)
        .select("position, body, meta")
        .eq("work_id", value: work).not("meta->outline", operator: .is, value: "null")
        .order("position").limit(2000)
        .execute().value
    }
    return rows.compactMap { row in
      guard let depth = row.meta?["outline"]?.intValue, depth == 1 || depth == 2 else { return nil }
      return WorkOutlineEntry(position: row.position, title: row.body, depth: depth)
    }
  }
}

/// What a work's page says of it beyond its catalog row (`LibraryAPI.details`).
struct WorkDetails: Sendable {
  /// An article an issue lists, with the page of the issue it starts on (`libraryContents`).
  struct Article: Hashable, Sendable {
    let title: String
    let author: String
    let page: Int
  }

  var authority: String?
  var editor: String?
  var articles: [Article] = []
  /// Whether every credit is an author's, which the credits' row is named for.
  var authorsOnly = true

  /// The standing as the site names it (`LIBRARY_AUTHORITY_LABELS`); nil where it is unresolved.
  var standing: String? {
    switch authority {
    case "scripture": String(localized: "Scripture")
    case "primary": String(localized: "The author's own work")
    case "secondary": String(localized: "Commentary or other writing")
    default: nil
    }
  }
}

/// What a shelf draws works with beyond their catalog rows (`LibraryAPI.extras`): by work id,
/// the picture behind a recording and the articles an issue lists, by title; by shelf id, what
/// the shelf chose for its cards.
struct WorkExtras {
  var covers: [String: URL] = [:]
  var contents: [String: [String]] = [:]
  /// The topics each work is filed under, by work id, for the line under its card (`WorkTopics`).
  var topics: [String: [LibraryAPI.WorkTopic]] = [:]
  /// What each shelf's cards say under a title, by shelf id (`LibrarySection.cardLine`); a shelf
  /// not named here leaves it to the card.
  var lines: [String: String] = [:]

  /// The choice for a work's card, by the shelf it sits on.
  func line(for work: Work) -> String { work.shelfId.flatMap { lines[$0] } ?? "auto" }

  /// How many of an issue's articles a card names.
  static let contentsShown = 3
}
