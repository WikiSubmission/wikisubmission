import Foundation
import Supabase

// The Daily reading: one day for everyone (`quran_days`, `20261123180000_today.sql`), its passage
// or topic, its cover, its study and its deck of cards (`20261124204958_daily_cards.sql`).
// `docs/Features/daily-reading.md` is the feature.

/// One element of a list that may fail alone, so a bad element leaves the rest.
private struct Each<T: Decodable>: Decodable {
  let value: T?
  init(from decoder: any Decoder) throws { value = try? T(from: decoder) }
}

/// What the Learn sheet shows (`quran_days.study`, checked by `day_study_ok`): a paragraph
/// placing the passage, a few paragraphs to read, up to three verses quoted, each set after the
/// paragraph `after` names, else at the end, and up to three readings to go on to. A study written
/// before the context and the readings has neither.
struct DailyStudy: Decodable, Hashable, Sendable {
  struct Quote: Decodable, Hashable, Sendable {
    let key: String
    let text: String
    /// The paragraph it follows, by index; none sets it at the end.
    let after: Int?
  }

  /// A reading elsewhere to go on to: one sura's verses in order, at most forty (`day_reading_ok`),
  /// and a line on why. One that does not hold that shape fails to decode and is left out.
  struct Reading: Decodable, Hashable, Sendable {
    let from: String
    let to: String
    let why: String

    enum CodingKeys: String, CodingKey { case from, to, why }

    init(from decoder: any Decoder) throws {
      let c = try decoder.container(keyedBy: CodingKeys.self)
      let first = try c.decode(String.self, forKey: .from)
      let last = try c.decode(String.self, forKey: .to)
      let why = try c.decode(String.self, forKey: .why).trimmingCharacters(in: .whitespacesAndNewlines)
      guard let a = VerseKey(first), let b = VerseKey(last), a.chapter == b.chapter,
        b.verse >= a.verse, b.verse - a.verse < 40, !why.isEmpty
      else {
        throw DecodingError.dataCorruptedError(forKey: .from, in: c, debugDescription: "Not one sura's verses in order")
      }
      self.from = first
      self.to = last
      self.why = why
    }
  }

  let context: String?
  let paragraphs: [String]
  let quotes: [Quote]
  let further: [Reading]

  enum CodingKeys: String, CodingKey { case context, paragraphs, quotes, further }

  init(from decoder: any Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    let context = (try? c.decodeIfPresent(String.self, forKey: .context))?
      .trimmingCharacters(in: .whitespacesAndNewlines)
    self.context = context?.isEmpty == false ? context : nil
    paragraphs = try c.decodeIfPresent([String].self, forKey: .paragraphs) ?? []
    quotes = try c.decodeIfPresent([Quote].self, forKey: .quotes) ?? []
    let further = (try? c.decodeIfPresent([Each<Reading>].self, forKey: .further)) ?? []
    self.further = Array(further.compactMap(\.value).prefix(3))
  }

  /// The quotes that follow a paragraph.
  func quoted(after paragraph: Int) -> [Quote] {
    let last = paragraphs.count - 1
    return quotes.filter { quote in
      guard let after = quote.after, (0...max(0, last)).contains(after) else { return paragraph == last }
      return after == paragraph
    }
  }
}

/// A card of the day's deck (`quran_days.cards`, checked by `day_card_ok`): a question or prompt on
/// its front, the answer on its back, the verses it rests on, and up to two deeper cards of the
/// same shape that go further into the Quran and hold none of their own. A card without a front or
/// a back fails to decode and is left out; a key that is not a verse is dropped.
struct DeckCard: Decodable, Hashable, Sendable {
  let front: String
  let back: String
  let verses: [VerseKey]
  let deeper: [DeckCard]

  enum CodingKeys: String, CodingKey { case front, back, verses, deeper }

  init(from decoder: any Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    let front = try c.decode(String.self, forKey: .front).trimmingCharacters(in: .whitespacesAndNewlines)
    let back = try c.decode(String.self, forKey: .back).trimmingCharacters(in: .whitespacesAndNewlines)
    guard !front.isEmpty, !back.isEmpty else {
      throw DecodingError.dataCorruptedError(forKey: .front, in: c, debugDescription: "A card needs a front and a back")
    }
    self.front = front
    self.back = back
    let keys = (try? c.decodeIfPresent([String].self, forKey: .verses)) ?? []
    verses = keys.compactMap(VerseKey.init)
    let deeper = (try? c.decodeIfPresent([Each<DeckCard>].self, forKey: .deeper)) ?? []
    self.deeper = Array(deeper.compactMap(\.value).prefix(2))
  }
}

/// A day as `quran_days` keeps it: its date, title, whether it reads one passage or takes a topic,
/// its cover, its passage, its study and its cards.
struct QuranDay: Decodable, Hashable, Identifiable, Sendable {
  enum Kind: String, Sendable {
    /// One passage chosen for its subject, read whole.
    case passage
    /// A subject across the Quran, from several passages.
    case topic
  }

  let date: String
  let theme: String
  let kind: Kind
  let coverChapter: Int?
  let passageFrom: String?
  let passageTo: String?
  /// None where the read left it out (the calendar's) or the day has none yet.
  let study: DailyStudy?
  /// The deck, in order; empty where the read left it out or the day was written before the cards.
  let cards: [DeckCard]

  var id: String { date }

  enum CodingKeys: String, CodingKey {
    case date, theme, kind, study, cards
    case coverChapter = "cover_chapter"
    case passageFrom = "passage_from"
    case passageTo = "passage_to"
  }

  init(from decoder: any Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    date = try c.decode(String.self, forKey: .date)
    theme = try c.decode(String.self, forKey: .theme)
    kind = Kind(rawValue: try c.decodeIfPresent(String.self, forKey: .kind) ?? "") ?? .topic
    coverChapter = try c.decodeIfPresent(Int.self, forKey: .coverChapter)
    passageFrom = try c.decodeIfPresent(String.self, forKey: .passageFrom)
    passageTo = try c.decodeIfPresent(String.self, forKey: .passageTo)
    // A study that does not read as one leaves the day without it, never the day unread.
    study = try? c.decodeIfPresent(DailyStudy.self, forKey: .study)
    // As the study: a deck that does not read leaves the day without one, a bad card only itself.
    let cards = (try? c.decodeIfPresent([Each<DeckCard>].self, forKey: .cards)) ?? []
    self.cards = cards.compactMap(\.value)
  }

  /// The passage's first and last verses, where the day has one.
  var passage: (from: VerseKey, to: VerseKey)? {
    guard let from = passageFrom.flatMap(VerseKey.init), let to = passageTo.flatMap(VerseKey.init) else { return nil }
    return (from, to)
  }

  /// The sura whose painting stands for the day: its cover's, else its passage's; none for a day
  /// written before days had either, which stands on a tile of its own instead (`DailyArt`).
  var chapter: Int? { coverChapter ?? passage?.from.chapter }

  /// The passage as a reader says it: "12:4 to 20", "12:100 to 13:3", or one verse, "12:4".
  var range: String? {
    guard let passage else { return nil }
    let (from, to) = passage
    if from == to { return from.description }
    if from.chapter == to.chapter { return String(localized: "\(from.description) to \(to.verse)") }
    return String(localized: "\(from.description) to \(to.description)")
  }

  /// Whether the day carries a study to open.
  var hasStudy: Bool { study.map { !$0.paragraphs.isEmpty } ?? false }

  /// Whether the day carries cards to go through.
  var hasCards: Bool { !cards.isEmpty }

  /// The Learn sheet's Read on row: the day's own passage first, from the row itself, so every day
  /// has a card, old days included; then the study's readings, any that falls on the day's own
  /// passage or another's left out. A passage across suras is drawn by its first sura's cover, and
  /// covers the rest of that sura.
  var readOn: [DailyReadOn] {
    guard let own = passage?.from.chapter ?? coverChapter else { return [] }
    var cards = [DailyReadOn(chapter: own, from: passage?.from, to: passage?.to, why: nil)]
    for reading in study?.further ?? [] {
      guard let a = VerseKey(reading.from), let b = VerseKey(reading.to) else { continue }
      let covered = cards.contains { card in
        guard let x = card.from, let y = card.to, card.chapter == a.chapter else { return false }
        let end = y.chapter == x.chapter ? y.verse : Int.max
        return a.verse <= end && b.verse >= x.verse
      }
      if !covered { cards.append(DailyReadOn(chapter: a.chapter, from: a, to: b, why: reading.why)) }
    }
    return cards
  }
}

/// A card of the Learn sheet's Read on row: a sura's cover, name and range, and why to read it,
/// opening the sura at the range's first verse. `why` is none for the day's own, which the sheet's
/// words name; `from` and `to` none for a whole sura (a topic day written without a passage).
struct DailyReadOn: Hashable, Identifiable {
  let chapter: Int
  let from: VerseKey?
  let to: VerseKey?
  let why: String?

  var id: String { "\(chapter)-\(from?.description ?? "sura")" }

  /// The range as a reader says it, as the day's own (`QuranDay.range`): "12:4 to 20".
  var range: String? {
    guard let from, let to else { return nil }
    if from == to { return from.description }
    if from.chapter == to.chapter { return String(localized: "\(from.description) to \(to.verse)") }
    return String(localized: "\(from.description) to \(to.description)")
  }
}

/// The days, read from `quran_days`, which is public to read.
enum DailyAPI {
  private static let columns = "date, theme, kind, cover_chapter, passage_from, passage_to"

  /// The days from one date to another, both included, oldest first; whole (with their studies
  /// and cards) where `whole`, which the calendar leaves out.
  static func days(from: String, to: String, whole: Bool = false) async throws -> [QuranDay] {
    let data = try await Backend.client.from("quran_days")
      .select(whole ? columns + ", study, cards" : columns)
      .gte("date", value: from)
      .lte("date", value: to)
      .order("date")
      .execute().data
    return try JSONDecoder().decode([QuranDay].self, from: data)
  }

  /// One day whole; nil where none is written for it.
  static func day(_ date: String) async throws -> QuranDay? {
    try await days(from: date, to: date, whole: true).first
  }
}

/// The days as the Daily reading counts them, named as the database names a date (yyyy-mm-dd):
/// the phone's own calendar date, which every day of the prayers covers.
enum DailyCalendar {
  /// Gregorian in the phone's time zone whatever calendar the phone shows, since a date in another
  /// calendar would name another day to the server.
  static var calendar: Calendar {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .current
    return calendar
  }

  static var today: String { name(of: .now) }

  static func name(of date: Date) -> String {
    let c = calendar.dateComponents([.year, .month, .day], from: date)
    return "\(padded(c.year ?? 0, 4))-\(padded(c.month ?? 0, 2))-\(padded(c.day ?? 0, 2))"
  }

  private static func padded(_ n: Int, _ width: Int) -> String {
    let digits = String(n)
    return String(repeating: "0", count: max(0, width - digits.count)) + digits
  }

  /// The day's noon, which no change of the clock moves into another day.
  static func date(_ day: String) -> Date? {
    let parts = day.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12))
  }

  /// Whether a link's part names a day.
  static func isDay(_ text: String) -> Bool {
    text.wholeMatch(of: /[0-9]{4}-[0-9]{2}-[0-9]{2}/) != nil && date(text) != nil
  }

  static func adding(_ days: Int, to day: String) -> String {
    guard let noon = date(day), let moved = calendar.date(byAdding: .day, value: days, to: noon) else { return day }
    return name(of: moved)
  }

  /// The days from one to another, both included.
  static func span(_ from: String, _ to: String) -> [String] {
    guard from <= to else { return [] }
    var days: [String] = []
    var day = from
    while day <= to, days.count < 400 {
      days.append(day)
      day = adding(1, to: day)
    }
    return days
  }

  /// The seven days the strip shows: the five before the day chosen (or today, whichever is
  /// earlier), that day and the one after it, so today's strip runs to tomorrow.
  static func strip(around chosen: String) -> [String] {
    let start = adding(-5, to: min(chosen, today))
    return span(start, adding(6, to: start))
  }

  /// The day's number in its month: "23".
  static func number(_ day: String) -> String {
    String(Int(day.suffix(2)) ?? 0)
  }

  static func format(_ day: String, _ style: Date.FormatStyle) -> String {
    guard let noon = date(day) else { return day }
    return noon.formatted(style)
  }

  /// "Mon", for a strip's column.
  static func weekday(_ day: String) -> String { format(day, .dateTime.weekday(.abbreviated)) }

  /// "Monday, November 23".
  static func long(_ day: String) -> String { format(day, .dateTime.weekday(.wide).month(.wide).day()) }

  /// "November", or "November 2025" in another year.
  static func month(_ day: String) -> String {
    day.prefix(4) == today.prefix(4)
      ? format(day, .dateTime.month(.wide))
      : format(day, .dateTime.month(.wide).year())
  }

  /// The first of the month `day` is in.
  static func monthStart(_ day: String) -> String { String(day.prefix(8)) + "01" }

  /// The first of the month `months` from the one `day` is in.
  static func month(_ months: Int, from day: String) -> String {
    guard let noon = date(monthStart(day)),
      let moved = calendar.date(byAdding: .month, value: months, to: noon)
    else { return monthStart(day) }
    return monthStart(name(of: moved))
  }

  /// Every day of the month `day` is in.
  static func days(inMonthOf day: String) -> [String] {
    let start = monthStart(day)
    guard let noon = date(start), let range = calendar.range(of: .day, in: .month, for: noon) else { return [] }
    return span(start, adding(range.count - 1, to: start))
  }

  /// How many empty places come before the first of the month in a week as the phone's calendar
  /// begins it.
  static func blanks(_ day: String) -> Int {
    guard let noon = date(monthStart(day)) else { return 0 }
    let weekday = calendar.component(.weekday, from: noon)
    return (weekday - Calendar.current.firstWeekday + 7) % 7
  }

  /// The weekdays' initials in the order the phone's calendar begins a week.
  static var weekdays: [String] {
    let calendar = Calendar.current
    let symbols = calendar.veryShortStandaloneWeekdaySymbols
    return (0..<7).map { symbols[(calendar.firstWeekday - 1 + $0) % 7] }
  }
}
