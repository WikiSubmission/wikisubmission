import Foundation
import Supabase

/// What the daily run wrote for the front (`quran_days`, `quran_suggestions`): today's verse and
/// its theme, and the questions the chat opens on. Read once a launch and again each time Explore
/// or the Quran tab comes into view (`engaged`), and shared; the last copy read is kept on the
/// phone (`Kept`) and shown when there is no connection, the day it was for standing in for today.
@MainActor @Observable
final class Suggestions {
  static let shared = Suggestions()

  struct Today: Decodable, Hashable, Sendable {
    let theme: String
    let verseId: String
    var key: VerseKey? { VerseKey(verseId) }

    enum CodingKeys: String, CodingKey {
      case theme
      case verseId = "verse_id"
    }
  }

  struct Card: Decodable, Hashable, Sendable {
    let section: String
    let kind: String
    let title: String
    let note: String
    /// The search a theme or a figure runs ("mercy", "Abraham"), where the card is one.
    let query: String?
    /// The topic a theme's or a figure's card opens, as the run linked it (`library_topics`).
    var library_topics: Linked? = nil

    struct Linked: Decodable, Hashable, Sendable { let slug: String }

    /// The topic's page the card opens: the one the run linked, else its name as the topic's
    /// address, as the site's shelves stood before the run wrote any.
    var topic: String { library_topics?.slug ?? TopicAPI.slug(title) }
  }

  private(set) var today: Today?
  /// The questions, in the daily run's order; shown shuffled.
  private(set) var questions: [String] = []
  /// Themes to look for (Mercy, Patience), each a search, in the run's order.
  private(set) var themes: [Card] = []
  /// Figures to look for (Abraham, Moses), each a search, in the run's order.
  private(set) var figures: [Card] = []
  private var loaded = false
  /// Whether the launch's own read has landed, after which `engaged` reads again.
  private var landed = false
  /// Whether a read again is under way, so two never run at once.
  private var readingAgain = false

  /// The site's shelves until the run has written any (`fallback-suggestions.ts`), each with its
  /// note and the passages it opens.
  static let fallbackThemes = [
    ("Mercy", "God's mercy, named on almost every page", "1:1, 2:218, 6:12, 7:156, 39:53"),
    ("Prayer", "The Contact Prayers and how to keep them", "2:3, 2:45, 4:103, 11:114, 17:78"),
    ("Gratitude", "Being appreciative, and what follows from it", "2:152, 14:7, 16:18, 27:40, 31:12"),
    ("Patience", "Steadfastness through hardship", "2:153, 2:155-157, 3:200, 16:127, 103:1-3"),
    ("Creation", "The heavens, the earth, and the signs in them", "2:164, 3:190-191, 21:30, 41:53, 51:47-49"),
    ("Family", "Parents, children, and kindness at home", "17:23-24, 31:14, 46:15, 4:36, 66:6"),
  ].map { Card(section: "themes", kind: "search", title: $0.0, note: $0.1, query: $0.2) }
  static let fallbackFigures = [
    ("Abraham", "The friend of God who founded the practices", "2:124-132, 6:74-83, 21:51-73, 37:83-113"),
    ("Moses", "Egypt, the sea, and the mountain", "20:9-98, 26:10-68, 28:3-46"),
    ("Jesus", "His birth, his message, and his return to God", "3:45-59, 19:16-36, 5:110-120"),
    ("Joseph", "The whole story in one sura", "12:4-101"),
    ("Noah", "The flood and the ark", "11:25-49, 71:1-28"),
    ("Muhammad", "The final prophet and the scripture he delivered", "33:40, 48:29, 3:144, 7:157-158"),
  ].map { Card(section: "figures", kind: "search", title: $0.0, note: $0.1, query: $0.2) }

  /// The site's openings until the run has written any (`CHAT_EXAMPLES`).
  static let fallbackQuestions = [
    "Why was the Quran revealed in Arabic?",
    "What does the Quran say about intercession?",
    "How should the Contact Prayers be observed?",
  ]

  /// What the phone kept from the last read, at once and without the network, so the questions,
  /// themes and figures stand while `load` asks for today's: nothing changes where they are held.
  func seed() {
    guard questions.isEmpty, let all = Kept.held([Card].self, "quran-suggestions") else { return }
    apply(all)
    if today == nil { today = Kept.held([Today].self, "quran-day")?.first }
  }

  /// What the run wrote read again as the reader turns to a page that shows it, once the launch's
  /// own read has landed: a phone left open past the run comes to the new day's verse and
  /// questions without a restart. It has no interval to wait out, as the packs' checks have.
  func engaged() async {
    guard landed, !readingAgain else { return }
    readingAgain = true
    defer { readingAgain = false }
    await load(again: true)
  }

  func load(again: Bool = false) async {
    if loaded, !again { return }
    loaded = true
    defer { landed = true }
    let date = Self.todayUTC()
    async let day = Kept.read([Today].self, "quran-day") {
      try await Backend.client.from("quran_days").select("theme, verse_id").eq("date", value: date).limit(1).execute().data
    }
    async let cards = Kept.read([Card].self, "quran-suggestions") {
      try await Backend.client.from("quran_suggestions").select("section, kind, title, note, query, library_topics(slug)").order("position").execute().data
    }
    today = try? await day.first
    apply((try? await cards) ?? [])
  }

  /// The run's cards as the front reads them: its questions, themes and figures, each the site's
  /// own where the run wrote none.
  private func apply(_ all: [Card]) {
    let asked = all.filter { $0.section == "questions" && $0.kind == "question" }.map(\.title)
    questions = asked.isEmpty ? Self.fallbackQuestions : asked
    let themed = all.filter { $0.section == "themes" && $0.kind == "search" }
    let named = all.filter { $0.section == "figures" && $0.kind == "search" }
    themes = themed.isEmpty ? Self.fallbackThemes : themed
    figures = named.isEmpty ? Self.fallbackFigures : named
  }

  /// "2026-10-15", the day the run wrote for, in UTC as the site reads it.
  static func todayUTC(_ now: Date = .now) -> String {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .iso8601)
    f.timeZone = TimeZone(identifier: "UTC")
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: now)
  }

  /// A verse drawn from the whole book, each as likely as any (`random-verse.tsx`). With a
  /// `day`, the draw is that day's and the same all day.
  static func random(from chapters: [Chapter], day: Date? = nil) -> VerseKey? {
    let total = chapters.reduce(0) { $0 + $1.verseCount }
    guard total > 0 else { return nil }
    var at = Int.random(in: 0..<total)
    if let day {
      // Days since the epoch in UTC, as the run dates them, stepped by a prime across the book.
      let days = Int(day.timeIntervalSince1970 / 86_400)
      at = (days * 7_919) % total
    }
    for chapter in chapters {
      if at < chapter.verseCount { return VerseKey(chapter: chapter.chapterNumber, verse: at + 1) }
      at -= chapter.verseCount
    }
    return nil
  }
}
