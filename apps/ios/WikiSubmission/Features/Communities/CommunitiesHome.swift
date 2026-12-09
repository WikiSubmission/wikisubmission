import CoreLocation
import MapKit
import Supabase
import SwiftUI
import WSTokens

/// A published community with its meetup, as `apps/web/lib/communities.ts` reads it. Row security
/// shows only what is published to a reader without an account.
struct Community: Decodable, Identifiable, Hashable {
  struct Location: Decodable, Identifiable, Hashable {
    let id: String
    /// Its label, which the database keeps for older builds; no screen shows it now but where
    /// there is no address to name it by.
    let name: String
    let address: String
    let notes: String?
    let latitude: Double?
    let longitude: Double?
    /// Google's id for the place, which opens it in Google Maps as the site does; nil where it was
    /// placed by coordinates alone.
    let placeId: String?
    /// The ways to reach the place, as a contact has them; nil where it has none, and from a copy
    /// of the pack older than the columns.
    let website: String?
    let email: String?
    let phone: String?
    let instagram: String?
    /// Placed no finer than an area, a city or a postal code: the address is the general area,
    /// not the door, so the page says so and where to ask; nil from a copy older than the column.
    let approximate: Bool?

    enum CodingKeys: String, CodingKey {
      case id, name, address, notes, latitude, longitude, website, email, phone, instagram, approximate
      case placeId = "place_id"
    }

    /// The columns a read over the network asks for.
    static let columns = "id, name, address, notes, latitude, longitude, place_id, website, email, phone, instagram, approximate"

    /// Whether it has a way to be reached: a site, a mail, a number or an Instagram.
    var reachable: Bool {
      [website, email, phone, instagram].contains { $0?.isEmpty == false }
    }

    /// What it is called: its address's first line, its label only where it has no address yet
    /// (`locationName` on the site).
    var title: String { addressLines.first ?? name }

    /// The address line by line, as a postal address reads (`addressLines` on the site).
    var addressLines: [String] { Self.lines(address) }

    /// An address as Google formats it on one line ("15235 Burbank Blvd, Sherman Oaks, CA 91411,
    /// USA") set line by line: the street, then the locality with its region and postcode
    /// ("Sherman Oaks, CA 91411"), then the country. One with too few parts stays one line.
    static func lines(_ address: String) -> [String] {
      let whole = address.trimmingCharacters(in: .whitespacesAndNewlines)
      let parts = address.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
      guard parts.count >= 3, let last = parts.last else { return whole.isEmpty ? [] : [whole] }
      // The country is the last part where it carries no number; a postcode there means none is given.
      let country = last.contains { $0.isASCII && $0.isNumber } ? "" : last
      let body = country.isEmpty ? parts : Array(parts.dropLast())
      guard body.count >= 2, let region = body.last else { return [whole] }
      // A region and postcode ("CA 91411", "NSW 2000") belong on the line of the city before them.
      let joined = region.range(of: "^[A-Z]{2,3}(\\s+[A-Z0-9][A-Z0-9 -]*)?$", options: .regularExpression) != nil
      let locality = joined ? "\(body[body.count - 2]), \(region)" : region
      let street = body.dropLast(joined ? 2 : 1).joined(separator: ", ")
      return [street, locality, country].filter { !$0.isEmpty }
    }
    var coordinate: CLLocationCoordinate2D? {
      guard let latitude, let longitude else { return nil }
      return .init(latitude: latitude, longitude: longitude)
    }
  }

  struct Meetup: Decodable, Hashable {
    /// How a gathering repeats (`community_meetups.repeat`): on one date, every day, every week
    /// on its day, every other week from its first, or on the nth of its weekday each month.
    enum Repeat: String, Hashable { case once, daily, weekly, fortnightly, monthly }

    let weekday: Int
    let startsAt: String
    let endsAt: String?
    let notes: String
    let locations: Location?
    /// What it is (`community_meetup_kinds`); nil from a copy of the pack older than the column,
    /// which reads as the Friday prayer on a Friday and a gathering on another day.
    let kind: String?
    /// The one day of a gathering on a single date; nil for one that repeats.
    let onDate: String?
    /// What the community calls it ("Friday prayer", "Study circle"); empty on a row from before
    /// names and nil from a copy of the pack older than the column, both named by the kind.
    let name: String?
    /// Notes as tags a reader takes in at a glance ("Recitations", "Open to all"); none from a
    /// copy of the pack older than the column.
    let tags: [String]
    /// How it repeats; from a copy of the pack older than the column, a dated one once and the
    /// rest weekly, as the rows were before.
    let repeats: Repeat
    /// For a monthly one, which of the month's weekdays: 1 to 4, or -1 for the last.
    let nth: Int?
    /// When a repeat begins: the first of an every-other-week one, which anchors its weeks.
    let fromDate: String?
    /// Its place in the order the community set by dragging, from 1; 0 until a reorder, and from
    /// a copy of the pack older than the column.
    let position: Int
    /// Where it meets online, the link to join; nil for a gathering in person alone, and from a
    /// copy of the pack older than the column.
    let url: String?
    /// The event of the sun its start is counted from, "sunrise" or "sunset" at the community's
    /// place, and the minutes from it, below zero before; nil for a start on the clock, where
    /// `startsAt` is the start. For a start by the sun `startsAt` is the time it came to on the
    /// day it was saved, which stands only where there is no place to read the sun at.
    let sun: String?
    let sunOffset: Int?

    enum CodingKeys: String, CodingKey {
      case weekday, notes, locations, kind, name, tags, nth, position, url, sun
      case sunOffset = "sun_offset"
      case startsAt = "starts_at"
      case endsAt = "ends_at"
      case onDate = "on_date"
      case repeats = "repeat"
      case fromDate = "from_date"
    }

    init(from decoder: Decoder) throws {
      let row = try decoder.container(keyedBy: CodingKeys.self)
      weekday = try row.decode(Int.self, forKey: .weekday)
      startsAt = try row.decode(String.self, forKey: .startsAt)
      endsAt = try row.decodeIfPresent(String.self, forKey: .endsAt)
      notes = try row.decodeIfPresent(String.self, forKey: .notes) ?? ""
      locations = try row.decodeIfPresent(Location.self, forKey: .locations)
      kind = try row.decodeIfPresent(String.self, forKey: .kind)
      onDate = try row.decodeIfPresent(String.self, forKey: .onDate)
      name = try? row.decodeIfPresent(String.self, forKey: .name)
      // A list from the network; from a pack, a list too, or its JSON text where the pack did
      // not note the column's kind.
      tags = (try? row.decodeIfPresent([String].self, forKey: .tags))
        ?? (try? row.decodeIfPresent(String.self, forKey: .tags)).flatMap(Self.strings)
        ?? []
      repeats = (try? row.decodeIfPresent(String.self, forKey: .repeats)).flatMap(Repeat.init(rawValue:))
        ?? (onDate != nil ? .once : .weekly)
      nth = try? row.decodeIfPresent(Int.self, forKey: .nth)
      fromDate = try? row.decodeIfPresent(String.self, forKey: .fromDate)
      position = (try? row.decodeIfPresent(Int.self, forKey: .position)) ?? 0
      url = (try? row.decodeIfPresent(String.self, forKey: .url)).flatMap { $0.isEmpty ? nil : $0 }
      // An event this build does not know reads as a start on the clock, at the time kept.
      let event = (try? row.decodeIfPresent(String.self, forKey: .sun)).flatMap { ["sunrise", "sunset"].contains($0) ? $0 : nil }
      sun = event
      sunOffset = event == nil ? nil : ((try? row.decodeIfPresent(Int.self, forKey: .sunOffset)) ?? 0)
    }

    /// Gatherings in the order their community set by dragging (`position`), and among those never
    /// placed (every one at 0 until a reorder) in the order a page sets them: the daily first,
    /// then the weekly, every other week, monthly, then the single dates, each in the order it
    /// came, by day and time or by date (`byOrder` on the site).
    static func ordered(_ all: [Meetup]) -> [Meetup] {
      let rank: [Repeat: Int] = [.daily: 0, .weekly: 1, .fortnightly: 2, .monthly: 3, .once: 4]
      return all.enumerated().sorted { a, b in
        if a.element.position != b.element.position { return a.element.position < b.element.position }
        let (x, y) = (rank[a.element.repeats] ?? 0, rank[b.element.repeats] ?? 0)
        return x != y ? x < y : a.offset < b.offset
      }.map(\.element)
    }

    private static func strings(_ text: String) -> [String]? {
      (try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [Any])?.compactMap { $0 as? String }
    }

    static let weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

    /// The day it falls on, Sunday first as the database counts them.
    var day: String { Self.weekdays.indices.contains(weekday) ? Self.weekdays[weekday] : "" }

    /// What it is called (`gatheringName` on the site): its own name, else, for a row from
    /// before names, its kind's: a gathering on another day by its day, the rest as the kind is
    /// titled; a copy without a kind reads as before, Friday prayer on a Friday, else the day's
    /// gathering.
    @MainActor var title: String {
      if let name, !name.isEmpty { return name }
      return switch kind {
      case "gathering": String(localized: "\(day) gathering")
      case let kind?: Community.kinds.first { $0.id == kind }?.title ?? kind.replacingOccurrences(of: "_", with: " ").capitalized
      case nil: day == "Friday" ? String(localized: "Friday prayer") : String(localized: "\(day) gathering")
      }
    }

    /// Whether it is a single date that has passed, which no list shows, as the site's read leaves
    /// it out.
    func isPast(today: String = Meetup.today()) -> Bool {
      repeats == .once && (onDate ?? today) < today
    }

    /// When it falls, in words (`scheduleWords` on the site): "Saturday, December 5" for one date,
    /// "Every day", "Every Friday", "Every other Tuesday", "First Saturday of the month", "Last Sunday of the
    /// month"; a repeat that begins after today says so, "Every other Tuesday from November 17".
    /// A year only where it is not this one.
    func schedule(today: String = Meetup.today()) -> String {
      if repeats == .once, let onDate { return Self.dateWords(onDate, weekday: true, today: today) }
      let words = switch repeats {
      case .daily: String(localized: "Every day")
      case .fortnightly: String(localized: "Every other \(day)")
      case .monthly: String(localized: "\(Self.ordinal(nth)) \(day) of the month")
      default: String(localized: "Every \(day)")
      }
      guard let fromDate, fromDate > today else { return words }
      return String(localized: "\(words) from \(Self.dateWords(fromDate, weekday: false, today: today))")
    }

    /// The link to join, where it meets online.
    var link: URL? { url.flatMap { URL(string: $0) } }

    /// A start counted from the sun, in words (`sunWords` on the site): "1 hour before sunrise",
    /// "30 minutes after sunset", "1 hour 15 minutes before sunset", and "At sunrise" with no
    /// minutes from it.
    static func sunWords(_ sun: String, offset: Int) -> String {
      let event = sun == "sunset" ? String(localized: "sunset") : String(localized: "sunrise")
      guard offset != 0 else { return String(localized: "At \(event)") }
      let minutes = abs(offset)
      var parts: [String] = []
      if minutes >= 60 {
        parts.append(minutes / 60 == 1 ? String(localized: "1 hour") : String(localized: "\(minutes / 60) hours"))
      }
      if minutes % 60 != 0 {
        parts.append(minutes % 60 == 1 ? String(localized: "1 minute") : String(localized: "\(minutes % 60) minutes"))
      }
      let span = parts.joined(separator: " ")
      return offset < 0 ? String(localized: "\(span) before \(event)") : String(localized: "\(span) after \(event)")
    }

    /// When it starts (`startWords` on the site): its time on the clock, "1 PM", or its place by
    /// the sun.
    var startWords: String {
      sun.map { Self.sunWords($0, offset: sunOffset ?? 0) } ?? Self.clock(startsAt)
    }

    /// The times it runs: "12:00 PM", or "12:00 PM to 1:00 PM" with an end (`times` on the site);
    /// one that starts by the sun says that alone, "1 hour before sunrise", since its time on
    /// the clock moves with the days.
    var times: String {
      if sun != nil { return startWords }
      return endsAt.map { "\(Self.clock(startsAt)) to \(Self.clock($0))" } ?? Self.clock(startsAt)
    }

    /// When, in a line for a row or a pill: "Every Friday, 1:00 PM to 3:00 PM".
    var when: String { "\(schedule()), \(times)" }

    /// A group's when in one line: the one's own, or the schedule with every start listed,
    /// "Every Friday, 12:00 PM and 1:00 PM" (`meetsAll` on the site).
    static func when(of group: [Meetup]) -> String {
      guard let first = group.first else { return "" }
      guard group.count > 1 else { return first.when }
      return "\(first.schedule()), \(listed(group.map(\.startWords)))"
    }

    /// Words joined as a list: "12:00 PM and 1:00 PM" (`listed` on the site).
    static func listed(_ words: [String]) -> String {
      guard words.count > 1, let last = words.last else { return words.first ?? "" }
      return String(localized: "\(words.dropLast().joined(separator: ", ")) and \(last)")
    }

    /// The gatherings as a page sets them (`gatheringGroups` on the site): those with one name
    /// that fall the same way as one group, in the order they come, so a Friday prayer at noon and
    /// at one, at one place or two, is one name with every time beneath.
    static func groups(_ all: [Meetup]) -> [[Meetup]] {
      var groups: [[Meetup]] = []
      var index: [String: Int] = [:]
      for meetup in all {
        let named = (meetup.name?.isEmpty == false ? meetup.name : meetup.kind) ?? ""
        let key = [
          // A daily gathering falls on no one day, so its sittings are one whatever day each keeps.
          named.lowercased(), meetup.repeats.rawValue, meetup.repeats == .daily ? "" : String(meetup.weekday), meetup.onDate ?? "",
          meetup.nth.map(String.init) ?? "", meetup.fromDate ?? "",
        ].joined(separator: "|")
        if let at = index[key] {
          groups[at].append(meetup)
        } else {
          index[key] = groups.count
          groups.append([meetup])
        }
      }
      return groups
    }

    /// Today on the phone's calendar as the database writes a date, "2026-11-12".
    static func today(_ now: Date = .now) -> String { today(now, in: .current) }

    /// Today on a calendar's clock, as the database writes a date: the community's, for when it
    /// next gathers.
    static func today(_ now: Date, in calendar: Calendar) -> String {
      let parts = calendar.dateComponents([.year, .month, .day], from: now)
      return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 1, parts.day ?? 1)
    }

    /// The Gregorian calendar on UTC, for counting days between dates as the database writes
    /// them: a day is a day on it, whatever clock change a zone makes.
    private static let utc: Calendar = {
      var calendar = Calendar(identifier: .gregorian)
      calendar.timeZone = TimeZone(identifier: "UTC") ?? .gmt
      return calendar
    }()

    /// A date as the database writes it, at noon on `utc`; nil where it is not one.
    private static func noon(_ date: String) -> Date? {
      let parts = date.split(separator: "-").compactMap { Int($0) }
      guard parts.count == 3 else { return nil }
      return utc.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12))
    }

    /// Whether it falls on a date, by its repeat (`fallsOn` on the site).
    func falls(on date: String) -> Bool {
      if repeats == .once { return onDate == date }
      if let fromDate, date < fromDate { return false }
      if repeats == .daily { return true }
      guard let day = Self.noon(date) else { return false }
      guard Self.utc.component(.weekday, from: day) - 1 == weekday else { return false }
      switch repeats {
      case .fortnightly:
        guard let fromDate, let from = Self.noon(fromDate) else { return true }
        return (Self.utc.dateComponents([.day], from: from, to: day).day ?? 0) % 14 == 0
      case .monthly:
        let dom = Self.utc.component(.day, from: day)
        if nth == -1 { return dom + 7 > (Self.utc.range(of: .day, in: .month, for: day)?.count ?? 31) }
        return Int((Double(dom) / 7).rounded(.up)) == nth
      default:
        return true
      }
    }

    /// The day it next falls on its community's clock (`nextGathering` on the site): today's
    /// while it is still under way, until its end or its start without one, else the next ahead
    /// by its repeat; nil for a single date that has passed, or a repeat that falls on no day in
    /// the year ahead. A start by the sun is read at `place`, and without one stands at the time
    /// kept when it was saved.
    func nextDate(zone: TimeZone, now: Date = .now, place: SunPlace? = nil) -> String? {
      var clock = Calendar(identifier: .gregorian)
      clock.timeZone = zone
      let today = Self.today(now, in: clock)
      let nowTime = String(format: "%02d:%02d:00", clock.component(.hour, from: now), clock.component(.minute, from: now))
      let until = sun == nil && endsAt?.isEmpty == false ? endsAt! : startsAt
      let over = place.flatMap { sunStart(on: today, zone: zone, place: $0) }.map { $0 <= now } ?? (until <= nowTime)
      if repeats == .once {
        guard let onDate, onDate >= today, !(onDate == today && over) else { return nil }
        return onDate
      }
      let from = fromDate.map { $0 > today ? $0 : today } ?? today
      guard let start = Self.noon(from) else { return nil }
      for i in 0..<400 {
        guard let day = Self.utc.date(byAdding: .day, value: i, to: start) else { continue }
        let date = Self.today(day, in: Self.utc)
        if date == today, over { continue }
        if falls(on: date) { return date }
      }
      return nil
    }

    /// When it next meets on its community's clock, as instants (`nextGathering` on the site):
    /// its start on the day `nextDate` gives, and its end where it has one. A start by the sun is
    /// worked out for that day at `place`, and has no end.
    func next(zone: TimeZone, now: Date = .now, place: SunPlace? = nil) -> (starts: Date, ends: Date?)? {
      guard let date = nextDate(zone: zone, now: now, place: place) else { return nil }
      if let place, let starts = sunStart(on: date, zone: zone, place: place) { return (starts, nil) }
      var clock = Calendar(identifier: .gregorian)
      clock.timeZone = zone
      let day = date.split(separator: "-").compactMap { Int($0) }
      func at(_ time: String) -> Date? {
        let parts = time.split(separator: ":").compactMap { Int($0) }
        guard day.count == 3, parts.count >= 2 else { return nil }
        return clock.date(from: DateComponents(year: day[0], month: day[1], day: day[2], hour: parts[0], minute: parts[1]))
      }
      guard let starts = at(startsAt) else { return nil }
      return (starts, sun != nil ? nil : endsAt.flatMap { $0.isEmpty ? nil : at($0) })
    }

    /// Where the sun is read for a start counted from it: the community's place.
    typealias SunPlace = (latitude: Double, longitude: Double)

    /// The instant a start by the sun falls on a date at a place (`sunStart` on the site), as the
    /// prayer times there are worked out; nil where it is no such start, or the sun gives none
    /// that day.
    func sunStart(on date: String, zone: TimeZone, place: SunPlace) -> Date? {
      guard let sun, let event = PrayerSchedule.Event(rawValue: sun) else { return nil }
      let at = PracticePlace(label: "", latitude: place.latitude, longitude: place.longitude, timeZone: zone.identifier)
      guard let time = PrayerSchedule(place: at, day: date)?.times[event] else { return nil }
      return time.addingTimeInterval(Double(sunOffset ?? 0) * 60)
    }

    /// How long until it meets, as the chip over its name says it (`untilWords` on the site):
    /// "In 3 days" for one on a single date, "Next in 3 days" for one that repeats, Now while it
    /// is under way. The span is the nearest whole minute within the hour, hour within the day,
    /// then day, week past a fortnight and month past two, so the chip says how near it is
    /// rather than the day the schedule already says.
    static func untilWords(_ starts: Date, now: Date = .now, repeats: Bool) -> String {
      let seconds = starts.timeIntervalSince(now)
      if seconds <= 0 { return String(localized: "Now") }
      let minutes = max(1, Int((seconds / 60).rounded()))
      let hours = Int((seconds / 3_600).rounded())
      let days = Int((seconds / 86_400).rounded())
      let span: String
      if minutes < 60 {
        span = minutes == 1 ? String(localized: "1 minute") : String(localized: "\(minutes) minutes")
      } else if hours < 24 {
        span = hours == 1 ? String(localized: "1 hour") : String(localized: "\(hours) hours")
      } else if days < 14 {
        span = days == 1 ? String(localized: "1 day") : String(localized: "\(days) days")
      } else if days < 60 {
        let weeks = Int((Double(days) / 7).rounded())
        span = String(localized: "\(weeks) weeks")
      } else {
        let months = Int((Double(days) / 30).rounded())
        span = String(localized: "\(months) months")
      }
      return repeats ? String(localized: "Next in \(span)") : String(localized: "In \(span)")
    }

    /// A date as the database keeps it ("2026-12-05") said as a day, "Saturday, December 5", or
    /// without its weekday, "December 5"; its year where it is not today's.
    static func dateWords(_ date: String, weekday: Bool, today: String) -> String {
      let parts = date.split(separator: "-").compactMap { Int($0) }
      guard parts.count == 3, let day = Calendar.current.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2])) else { return date }
      var style = Date.FormatStyle.dateTime.month(.wide).day()
      if weekday { style = style.weekday(.wide) }
      if date.prefix(4) != today.prefix(4) { style = style.year() }
      return day.formatted(style)
    }

    /// Which of a month's weekdays, as the dashboard names it.
    fileprivate static func ordinal(_ nth: Int?) -> String {
      switch nth {
      case 1: String(localized: "First")
      case 2: String(localized: "Second")
      case 3: String(localized: "Third")
      case 4: String(localized: "Fourth")
      case -1: String(localized: "Last")
      default: String(localized: "Every")
      }
    }

    static func clock(_ time: String) -> String {
      let parts = time.split(separator: ":").compactMap { Int($0) }
      guard parts.count >= 2 else { return time }
      let date = Calendar.current.date(from: DateComponents(hour: parts[0], minute: parts[1])) ?? .now
      return Clock.time(date)
    }
  }

  let id: String
  let name: String
  let locality: String
  let region: String
  let country: String
  let area: String
  let description: String
  let imageUrl: String
  let latitude: Double?
  let longitude: Double?
  let meetups: [Meetup]
  /// Whether its page says the listing is its organizers' (`communities.disclaimer`); nil from a
  /// copy of the pack older than the column, which reads as on.
  let disclaimer: Bool?
  /// The wider place it is read with (`communities.vicinity`, an id of `community_vicinities`);
  /// nil from a copy of the pack older than the column and empty where it names none.
  let vicinity: String?
  /// Its clock (`communities.time_zone`), where one is kept; empty or nil where the site works it
  /// out from the coordinates.
  let timeZone: String?
  /// Where a keeper set it within its area (`communities.position`, 0 where none was set); nil from
  /// a copy of the pack older than the column.
  let position: Int?
  /// The other ids its address answers to (`communities.aliases`): the ids it had before a change
  /// and any added, so a link made to an old address still opens it; nil from a copy of the pack
  /// older than the column.
  let aliases: [String]?

  /// Its clock: the one kept, else worked out from its coordinates by the system's geocoder, as the
  /// site works it out (`zoneOf`), each kept for the session so a list asks once a place.
  @MainActor func clock() async -> TimeZone? {
    if let timeZone, !timeZone.isEmpty, let kept = TimeZone(identifier: timeZone) { return kept }
    if let held = Self.clocks[id] { return held }
    guard let latitude, let longitude else { return nil }
    let found = try? await CLGeocoder().reverseGeocodeLocation(CLLocation(latitude: latitude, longitude: longitude)).first?.timeZone
    if let found { Self.clocks[id] = found }
    return found
  }

  /// The clocks worked out this session, by community.
  @MainActor private static var clocks: [String: TimeZone] = [:]

  /// The gatherings a reader is shown, in the community's order (`Meetup.ordered`): every one but
  /// a single date that has passed.
  var gatherings: [Meetup] {
    let today = Meetup.today()
    return Meetup.ordered(meetups.filter { !$0.isPast(today: today) })
  }
  var meetup: Meetup? { gatherings.first }
  /// Where the sun is read for a gathering that starts by it: the community's own coordinates.
  var sunPlace: Meetup.SunPlace? {
    guard let latitude, let longitude else { return nil }
    return (latitude, longitude)
  }
  var showsDisclaimer: Bool { disclaimer ?? true }

  /// When it meets, in a line for a row (`meetsAll` on the site): its first repeating gathering's
  /// schedule with its times, "Every Friday, 1:00 PM to 3:00 PM", or with every start where others
  /// fall the same way, "Every Friday, 12:00 PM and 1:00 PM"; nil where it only gathers on single
  /// dates, since a date is no standing time to meet.
  var meets: String? {
    let repeating = gatherings.filter { $0.repeats != .once }
    guard let first = repeating.first else { return nil }
    let words = first.schedule()
    return Meetup.when(of: repeating.filter { $0.schedule() == words })
  }

  /// What it is called: its own name, the locality only where it has none (`cityOf`).
  var city: String { name.isEmpty ? locality : name }
  /// The state or region beneath the city, or nothing where it only names the city again (`stateOf`).
  var state: String { region.localizedCaseInsensitiveCompare(city) == .orderedSame ? "" : region }
  var countryName: String { Locale.current.localizedString(forRegionCode: country) ?? country }
  /// "Arizona, United States".
  var place: String { [state, countryName].filter { !$0.isEmpty }.joined(separator: ", ") }
  /// Where it is in full, as its own page says it beneath its name (`placeOf`): the place's
  /// locality where the name is not it, then the region, then the country, so "Virginia" reads
  /// "Fairfax, Virginia, United States". A part that only repeats the name or the one before is left out.
  var located: String {
    var parts: [String] = []
    func same(_ a: String, _ b: String) -> Bool { a.localizedCaseInsensitiveCompare(b) == .orderedSame }
    func add(_ part: String) { if !part.isEmpty, !same(part, parts.last ?? "") { parts.append(part) } }
    if !locality.isEmpty, !same(locality, name) { add(locality) }
    if !region.isEmpty, !parts.isEmpty || !same(region, name) { add(region) }
    return (parts + [countryName]).filter { !$0.isEmpty }.joined(separator: ", ")
  }
  var picture: URL? { imageUrl.isEmpty ? nil : URL(string: imageUrl) }
  /// The country's flag as the site draws it (`Flag`): flagcdn's picture, four by three.
  var flag: URL? {
    let code = country.lowercased()
    guard code.count == 2, code.allSatisfy(\.isLetter) else { return nil }
    return URL(string: "https://flagcdn.com/w80/\(code).png")
  }
  var coordinate: CLLocationCoordinate2D? {
    if let at = meetup?.locations?.coordinate { return at }
    guard let latitude, let longitude else { return nil }
    return .init(latitude: latitude, longitude: longitude)
  }

  enum CodingKeys: String, CodingKey {
    case id, name, locality, region, country, area, description, latitude, longitude, disclaimer, vicinity, position, aliases
    case imageUrl = "image_url"
    case timeZone = "time_zone"
    case meetups = "community_meetups"
  }

  /// The published communities, from the phone's copy of the `communities` pack where it is held,
  /// each with its meetups and their places gathered as the network's embedding gives them.
  static func published() async throws -> [Community] {
    // The areas and the kinds first, so what follows is grouped and named from the rows.
    await loadReference()
    if let held = await ContentDatabase.local("communities", { store in
      // Every column the pack carries, not a list: a copy from before a column came (`disclaimer`)
      // has no such column, and naming it would fail the whole read.
      let communities = try await store.decode([String: AnyJSON].self, table: "communities", """
        select * from communities where published = 1 order by position, name
        """)
      // Every column here too: a copy from before `name`, `tags` and `repeat` has no such columns,
      // nor one from before a place's ways to reach it.
      let meetups = try await store.decode([String: AnyJSON].self, table: "community_meetups",
        "select * from community_meetups order by on_date, weekday, starts_at, id")
      let places = try await store.decode([String: AnyJSON].self, table: "locations", "select * from locations")
      return try embedded(communities, meetups: meetups, places: places)
    }) { return held }
    return try await Backend.client.from("communities")
      .select(columns)
      .eq("published", value: true)
      .order("position")
      .order("name")
      .order("on_date", ascending: true, nullsFirst: true, referencedTable: "community_meetups")
      .order("weekday", referencedTable: "community_meetups")
      .order("starts_at", referencedTable: "community_meetups")
      .execute().value
  }

  /// The id of the published community that answers to `id`: `id` where it is one's own, else the
  /// community's that holds it among its other ids (`aliases`), as the site sends an old address
  /// on to the community's own; `id` unchanged where none answers to it.
  static func own(_ id: String) async -> String {
    let all = (try? await published()) ?? []
    if all.contains(where: { $0.id == id }) { return id }
    return all.first { $0.aliases?.contains(id) == true }?.id ?? id
  }

  /// One published community as the database holds it now, past the pack the site and the edge
  /// keep for a minute or two, as its page reads it after an edit; nil where it is not published.
  static func one(_ id: String) async throws -> Community? {
    let rows: [Community] = try await Backend.client.from("communities")
      .select(columns)
      .eq("id", value: id)
      .eq("published", value: true)
      .order("on_date", ascending: true, nullsFirst: true, referencedTable: "community_meetups")
      .order("weekday", referencedTable: "community_meetups")
      .order("starts_at", referencedTable: "community_meetups")
      .execute().value
    return rows.first
  }

  /// The columns a read over the network asks for, each community with its meetups and their places.
  private static let columns = "id, name, locality, region, country, area, description, image_url, latitude, longitude, disclaimer, vicinity, time_zone, position, aliases, community_meetups(weekday, starts_at, ends_at, notes, kind, on_date, name, tags, repeat, nth, from_date, position, url, sun, sun_offset, locations(\(Location.columns)))"

  /// An area of the world as `community_areas` holds it: its id, its title, its order, and the
  /// countries that fall in it (ISO 3166 alpha-2), which place a person whose country has no
  /// community yet; nil from a copy of the pack older than the column.
  struct Area: Decodable, Identifiable, Hashable {
    let id: String
    let title: String
    let position: Int
    let countries: [String]?

    /// Whether it is one country's own: it holds that country alone, whatever it is titled
    /// (Turkey, which the region names call Türkiye), or its title is the English name of one it
    /// holds, as the rows write titles (the United States, which also holds Puerto Rico), rather
    /// than a part of the world that holds many (Europe), as the site's `areaIsCountry`. A copy
    /// of the pack older than the countries counts as a country's.
    var isCountry: Bool {
      guard let countries, countries.count > 1 else { return true }
      let english = Locale(identifier: "en")
      return countries.contains { english.localizedString(forRegionCode: $0) == title }
    }
  }

  /// A kind of gathering as `community_meetup_kinds` holds it.
  struct MeetupKind: Decodable, Identifiable, Hashable {
    let id: String
    let title: String
    let position: Int
  }

  /// The areas in the page's order and the kinds, as last read: from the phone's copy of the
  /// `community-reference` pack where it is held, else the network. They are rows in production,
  /// so a regrouping of the world or a new kind reaches the app at its next read, with no build.
  @MainActor private(set) static var areas: [Area] = []
  @MainActor private(set) static var kinds: [MeetupKind] = []

  /// A wider place two or more communities share, as `community_vicinities` holds it ("Greater
  /// Toronto"). Its id always holds a hyphen, which a community's never does.
  struct Vicinity: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let position: Int
    /// Its own picture's address, which its card takes before any of its places' pictures; none
    /// where it has none, and in what an older answer kept on the phone held.
    let imageURL: String?

    enum CodingKeys: String, CodingKey {
      case id, title, position
      case imageURL = "image_url"
    }

    /// Its own picture, where it has one.
    var picture: URL? { imageURL.flatMap { $0.isEmpty ? nil : URL(string: $0) } }
  }

  /// The vicinities as last read. They are in no pack, since a table added to a pack an older
  /// build holds has it refuse the whole pack, so they are read over the network and the last
  /// answer kept on the phone for a launch with no connection.
  @MainActor private(set) static var vicinities: [Vicinity] = {
    guard let kept = UserDefaults.standard.data(forKey: vicinitiesKey) else { return [] }
    return (try? JSONDecoder().decode([Vicinity].self, from: kept)) ?? []
  }()
  private static let vicinitiesKey = "community-vicinities"

  /// How many people each community lists with a way to reach them, by its id, as its page shows
  /// them. The people are in no pack (they are read online), so the counts are too, and the last
  /// answer is kept for a launch with no connection.
  @MainActor private(set) static var contactCounts: [String: Int] = {
    UserDefaults.standard.dictionary(forKey: contactCountsKey) as? [String: Int] ?? [:]
  }()
  private static let contactCountsKey = "community-contact-counts"

  /// How many people this community lists with a way to reach them, as last read.
  @MainActor var contactCount: Int { Self.contactCounts[id] ?? 0 }

  /// How many places each community lists, by its id, read online beside the people and kept the
  /// same way.
  @MainActor private(set) static var locationCounts: [String: Int] = {
    UserDefaults.standard.dictionary(forKey: locationCountsKey) as? [String: Int] ?? [:]
  }()
  private static let locationCountsKey = "community-location-counts"

  /// How many places this community lists, as last read.
  @MainActor var locationCount: Int { Self.locationCounts[id] ?? 0 }

  /// A place as a list shows it: a community by itself, or a vicinity with the ones it holds.
  enum Listed: Identifiable {
    case community(Community)
    case vicinity(Vicinity, [Community])

    var id: String {
      switch self {
      case .community(let community): community.id
      case .vicinity(let vicinity, _): vicinity.id
      }
    }
  }

  /// The communities as a list shows them, in the order given (`listedPlaces` on the site): those
  /// that name one vicinity stand together as one entry where the first of them stood. One
  /// community alone in its vicinity is still met by the vicinity's name; a vicinity no row
  /// names leaves it by itself.
  @MainActor static func listed(_ items: [Community]) -> [Listed] {
    var out: [Listed] = []
    var seen = Set<String>()
    for community in items {
      let held = members(of: community.vicinity ?? "", in: items)
      guard let vicinity = vicinities.first(where: { $0.id == community.vicinity }) else {
        out.append(.community(community))
        continue
      }
      if seen.insert(vicinity.id).inserted { out.append(.vicinity(vicinity, held)) }
    }
    return out
  }

  /// The communities that name a vicinity, in the order given; none for no vicinity.
  static func members(of vicinity: String, in items: [Community]) -> [Community] {
    vicinity.isEmpty ? [] : items.filter { $0.vicinity == vicinity }
  }

  /// Reads the areas and the kinds, keeping what it held when neither the store nor the network
  /// answers, so a screen is never left with no grouping it once had.
  static func loadReference() async {
    let areas: [Area]? = try? await ContentDatabase.read("community-reference") {
      try await $0.decode(Area.self, table: "community_areas", "select id, title, position, countries from community_areas order by position, id")
    } network: {
      try await Backend.reader.from("community_areas").select("id, title, position, countries").order("position").order("id").execute().value
    }
    let kinds: [MeetupKind]? = try? await ContentDatabase.read("community-reference") {
      try await $0.decode(MeetupKind.self, table: "community_meetup_kinds", "select id, title, position from community_meetup_kinds order by position, id")
    } network: {
      try await Backend.reader.from("community_meetup_kinds").select("id, title, position").order("position").order("id").execute().value
    }
    let vicinities: [Vicinity]? = try? await Backend.reader.from("community_vicinities")
      .select("id, title, position, image_url").order("position").order("id").execute().value
    struct Reach: Decodable {
      struct Ways: Decodable { let phone: String?; let email: String?; let instagram: String?; let discord: String? }
      let communityId: String
      let contacts: Ways?
      enum CodingKeys: String, CodingKey { case communityId = "community_id", contacts }
    }
    let reaches: [Reach]? = try? await Backend.reader.from("community_contacts")
      .select("community_id, contacts(phone, email, instagram, discord)").execute().value
    let counts = reaches.map { rows in
      rows.reduce(into: [String: Int]()) { counts, row in
        guard let ways = row.contacts else { return }
        let reachable = [ways.phone, ways.email, ways.instagram, ways.discord].contains { !($0 ?? "").isEmpty }
        if reachable { counts[row.communityId, default: 0] += 1 }
      }
    }
    struct Held: Decodable {
      let communityId: String
      enum CodingKeys: String, CodingKey { case communityId = "community_id" }
    }
    let held: [Held]? = try? await Backend.reader.from("community_locations")
      .select("community_id").execute().value
    let placeCounts = held.map { rows in
      rows.reduce(into: [String: Int]()) { counts, row in counts[row.communityId, default: 0] += 1 }
    }
    await MainActor.run {
      if let areas { Self.areas = areas }
      if let kinds { Self.kinds = kinds }
      if let vicinities {
        Self.vicinities = vicinities
        UserDefaults.standard.set(try? JSONEncoder().encode(vicinities), forKey: vicinitiesKey)
      }
      if let counts {
        Self.contactCounts = counts
        UserDefaults.standard.set(counts, forKey: contactCountsKey)
      }
      if let placeCounts {
        Self.locationCounts = placeCounts
        UserDefaults.standard.set(placeCounts, forKey: locationCountsKey)
      }
    }
  }

  /// Communities as the network embeds them: each with its meetups, each meetup with its place.
  private static func embedded(_ communities: [[String: AnyJSON]], meetups: [[String: AnyJSON]], places: [[String: AnyJSON]]) throws -> [Community] {
    var place: [String: AnyJSON] = [:]
    for row in places { if let id = row["id"]?.stringValue { place[id] = .object(row) } }
    var gathered: [String: [AnyJSON]] = [:]
    for var row in meetups {
      guard let community = row["community_id"]?.stringValue else { continue }
      row["locations"] = row["location_id"]?.stringValue.flatMap { place[$0] } ?? .null
      gathered[community, default: []].append(.object(row))
    }
    let rows: [AnyJSON] = communities.map { row in
      var row = row
      row["community_meetups"] = .array(gathered[row["id"]?.stringValue ?? ""] ?? [])
      return .object(row)
    }
    return try JSONDecoder().decode([Community].self, from: JSONEncoder().encode(rows))
  }

  /// Each area in the areas' order with its communities kept together by country, then in the order
  /// a keeper set (`position`), then by region and name, as the site lists them (`together`), so a
  /// vicinity stands where its first place does (Greater Toronto before Lower Mainland BC); what
  /// is in no area the rows name last, as Elsewhere.
  @MainActor static func byArea(_ all: [Community]) -> [(title: String, items: [Community])] {
    // Words compared as the site's `localeCompare` does, where İstanbul sorts as Istanbul, before
    // Konya; compared by code point it came after.
    let together: (Community, Community) -> Bool = { a, b in
      let country = a.countryName.localizedStandardCompare(b.countryName)
      if country != .orderedSame { return country == .orderedAscending }
      if (a.position ?? 0) != (b.position ?? 0) { return (a.position ?? 0) < (b.position ?? 0) }
      let region = a.region.localizedStandardCompare(b.region)
      if region != .orderedSame { return region == .orderedAscending }
      return a.name.localizedStandardCompare(b.name) == .orderedAscending
    }
    var result: [(String, [Community])] = []
    for area in areas {
      let items = all.filter { $0.area == area.id }.sorted(by: together)
      if !items.isEmpty { result.append((area.title, items)) }
    }
    let elsewhere = all.filter { c in !areas.contains { $0.id == c.area } }.sorted(by: together)
    if !elsewhere.isEmpty { result.append((String(localized: "Elsewhere"), elsewhere)) }
    return result
  }

  /// The area a group of `byArea` or `byNearness` holds, by id, as a route names it: "" for
  /// Elsewhere, whose communities are in no area the app knows.
  @MainActor static func areaID(of items: [Community]) -> String {
    guard let area = items.first?.area, areas.contains(where: { $0.id == area }) else { return "" }
    return area
  }

  /// Whether a group of `byArea` or `byNearness` is one country's own area (`Area.isCountry`);
  /// Elsewhere is no country's.
  @MainActor static func isCountryArea(of items: [Community]) -> Bool {
    let id = areaID(of: items)
    return areas.first { $0.id == id }?.isCountry ?? false
  }

  /// How far a drive reaches, as the site's `NEAR_KM`.
  static let driveMeters: CLLocationDistance = 200_000

  /// The communities within a drive of a place, nearest first.
  static func near(_ all: [Community], to place: PracticePlace, within: CLLocationDistance = driveMeters) -> [Community] {
    near(all, to: CLLocationCoordinate2D(latitude: place.latitude, longitude: place.longitude), within: within)
  }

  /// The communities within a drive of a point, nearest first: of a community's own, for the
  /// others near it at the foot of its page.
  static func near(_ all: [Community], to point: CLLocationCoordinate2D, within: CLLocationDistance = driveMeters) -> [Community] {
    let here = CLLocation(latitude: point.latitude, longitude: point.longitude)
    return all
      .compactMap { c -> (Community, CLLocationDistance)? in
        guard let at = c.coordinate else { return nil }
        let d = here.distance(from: CLLocation(latitude: at.latitude, longitude: at.longitude))
        return d <= within ? (c, d) : nil
      }
      .sorted { $0.1 < $1.1 }
      .map(\.0)
  }

  /// The others to name at the foot of a community's page, as the site's `alsoNear`: those within
  /// a drive of it, then the rest of its country, each nearest first, at most `max`. A place is
  /// worth naming in its own country even past a drive; another country's past a drive is not.
  static func alsoNear(_ community: Community, in all: [Community], max: Int = 8) -> [Community] {
    guard let point = community.coordinate else { return [] }
    let here = CLLocation(latitude: point.latitude, longitude: point.longitude)
    return all
      .compactMap { c -> (Community, CLLocationDistance)? in
        guard c.id != community.id, let at = c.coordinate else { return nil }
        let d = here.distance(from: CLLocation(latitude: at.latitude, longitude: at.longitude))
        let sameCountry = c.country.caseInsensitiveCompare(community.country) == .orderedSame
        return d <= driveMeters || sameCountry ? (c, d) : nil
      }
      .sorted { a, b in
        let (na, nb) = (a.1 <= driveMeters, b.1 <= driveMeters)
        return na != nb ? na : a.1 < b.1
      }
      .prefix(max)
      .map(\.0)
  }

  /// The areas as `byArea` gathers them, ordered for a row that shows one at a time, the person's
  /// own first: the area holding their community, then by how near each area's nearest community
  /// stands to `place`, then the area holding `country` (the phone's region, where nothing nearer
  /// places them), then the areas' own order. Within an area their community leads, then those
  /// within a drive, nearest first, then those in `country` nearest first (from Los Angeles the Bay
  /// Area before Tucson), then the rest in the order a keeper set (from Salt Lake, Greater Toronto
  /// still leads Canada), as the site's `nearFirst`. Without `place`, the keeper's order.
  @MainActor static func byNearness(_ all: [Community], to place: PracticePlace?, own: String?, country: String?) -> [(title: String, items: [Community])] {
    let here = place.map { CLLocation(latitude: $0.latitude, longitude: $0.longitude) }
    func distance(_ c: Community) -> CLLocationDistance {
      guard let here, let at = c.coordinate else { return .infinity }
      return here.distance(from: CLLocation(latitude: at.latitude, longitude: at.longitude))
    }
    typealias Rank = (own: Int, distance: CLLocationDistance, country: Int, order: Int)
    let ranked = byArea(all).enumerated().map { index, group -> (title: String, items: [Community], rank: Rank) in
      let items = group.items.enumerated().sorted { a, b in
        if (a.element.id == own) != (b.element.id == own) { return a.element.id == own }
        // A drive away, then the reader's own country, each nearest first; then the keeper's order.
        let (da, db) = (distance(a.element), distance(b.element))
        func tier(_ c: Community, _ d: CLLocationDistance) -> Int {
          if d <= Self.driveMeters { return 0 }
          return c.country.caseInsensitiveCompare(country ?? "") == .orderedSame ? 1 : 2
        }
        let (ta, tb) = (tier(a.element, da), tier(b.element, db))
        if ta != tb { return ta < tb }
        if ta < 2, da != db { return da < db }
        return a.offset < b.offset
      }.map(\.element)
      let holds = { (c: Community) in c.country.caseInsensitiveCompare(country ?? "") == .orderedSame }
      let rank: Rank = (
        items.contains { $0.id == own } ? 0 : 1,
        items.map(distance).min() ?? .infinity,
        items.contains(where: holds) ? 0 : 1,
        index
      )
      return (group.title, items, rank)
    }
    return ranked.sorted { $0.rank < $1.rank }.map { (title: $0.title, items: $0.items) }
  }
}

/// A person to reach, as the public page may show them: the short name and the public ways.
struct Contact: Decodable, Identifiable, Hashable {
  let id: String
  let shortName: String?
  let phone: String?
  let email: String?
  let instagram: String?
  let discord: String?

  enum CodingKeys: String, CodingKey {
    case id, phone, email, instagram, discord
    case shortName = "short_name"
  }

  var reachable: Bool { [phone, email, instagram, discord].contains { $0?.isEmpty == false } }
}

/// `online_communities`, published, each with the people to ask where it is by invite.
struct OnlineCommunity: Decodable, Identifiable, Hashable {
  let id: String
  let name: String
  let platform: String
  let description: String
  let url: String
  let access: String
  /// Short words said of it as pills (a language, what it reads); nil from a copy of the pack
  /// older than the column.
  let tags: [String]?
  let communityId: String?
  let contacts: [Ask]
  /// Whether its page says the listing is its organizers' (`online_communities.disclaimer`); nil
  /// from a copy of the pack older than the column, which reads as on.
  let disclaimer: Bool?

  var showsDisclaimer: Bool { disclaimer ?? true }

  struct Ask: Decodable, Hashable {
    let position: Int
    let contacts: Contact?
  }

  enum CodingKeys: String, CodingKey {
    case id, name, platform, description, url, access, tags, disclaimer
    case communityId = "community_id"
    case contacts = "online_community_contacts"
  }

  var isOpen: Bool { access == "public" }
  var link: URL? { URL(string: url) }
  var people: [Contact] { contacts.sorted { $0.position < $1.position }.compactMap(\.contacts).filter(\.reachable) }

  /// The platform as a reader knows it.
  var platformName: String {
    switch platform {
    case "discord": "Discord"
    case "whatsapp": "WhatsApp"
    case "facebook": "Facebook"
    case "reddit": "Reddit"
    default: platform.capitalized
    }
  }

  var labels: [String] { tags ?? [] }

  /// What a request to join says, written for the reader to send as their own.
  var requestWords: String { String(localized: "Hello, I found \(name) on WikiSubmission and would like to join.") }

  /// Where a request to join goes, as the site's `requestHref`: a message to the first of its
  /// people who can take one, the words already written, by WhatsApp for a WhatsApp group and by
  /// text otherwise, then by email, then on Instagram, where a message cannot be written ahead. A
  /// Discord name has no address to open. With none of them, the request comes to us.
  func requestURL(_ people: [Contact]) -> URL? {
    let words = requestWords.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed.subtracting(CharacterSet(charactersIn: "&=?+"))) ?? ""
    let subject = String(localized: "Joining \(name)").addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed.subtracting(CharacterSet(charactersIn: "&=?+"))) ?? ""
    if let phone = people.compactMap(\.phone).first(where: { !$0.isEmpty }) {
      let digits = phone.filter(\.isNumber)
      return platform == "whatsapp"
        ? URL(string: "https://wa.me/\(digits)?text=\(words)")
        : URL(string: "sms:\(phone.filter { $0.isNumber || $0 == "+" })&body=\(words)")
    }
    if let email = people.compactMap(\.email).first(where: { !$0.isEmpty }) {
      return URL(string: "mailto:\(email)?subject=\(subject)&body=\(words)")
    }
    if let instagram = people.compactMap(\.instagram).first(where: { !$0.isEmpty }) {
      return URL(string: "https://ig.me/m/\(instagram.hasPrefix("@") ? String(instagram.dropFirst()) : instagram)")
    }
    return URL(string: "mailto:\(AppConfig.contactEmail)?subject=\(subject)&body=\(words)")
  }

  /// The platform's own mark, as the site draws it (`BrandGlyph`): simple-icons' drawing in the
  /// asset catalog, in the ink. A platform without one is the people of a group (`symbol`).
  var brand: String? {
    switch platform {
    case "discord": "Discord"
    case "whatsapp": "WhatsApp"
    case "facebook": "Facebook"
    case "reddit": "Reddit"
    default: nil
    }
  }

  /// The system's glyph for a group on a platform with no mark of its own.
  var symbol: String { "person.2.fill" }


  /// The published groups, from the phone's copy of the `communities` pack where it is held. The
  /// people to ask are not in the pack, so they are read online beside it, as the public reads them
  /// (`Backend.reader`), and are left out with no connection.
  static func published() async throws -> [OnlineCommunity] {
    if let held = await ContentDatabase.local("communities", {
      // Every column the pack carries, so a copy from before `disclaimer` still reads.
      try await $0.decode([String: AnyJSON].self, table: "online_communities", """
        select * from online_communities where published = 1 order by position, name
        """)
    }) {
      let asks: [[String: AnyJSON]] = (try? await Backend.reader.from("online_community_contacts")
        .select("online_id, position, contacts(id, short_name, phone, email, instagram, discord)")
        .execute().value) ?? []
      var by: [String: [AnyJSON]] = [:]
      for ask in asks { if let id = ask["online_id"]?.stringValue { by[id, default: []].append(.object(ask)) } }
      let rows: [AnyJSON] = held.map { row in
        var row = row
        row["online_community_contacts"] = .array(by[row["id"]?.stringValue ?? ""] ?? [])
        // The pack keeps a list as its JSON text, as a gathering's tags are kept.
        if case .string(let text) = row["tags"] {
          row["tags"] = (try? JSONDecoder().decode([String].self, from: Data(text.utf8)))
            .map { .array($0.map(AnyJSON.string)) } ?? .null
        }
        return .object(row)
      }
      return try JSONDecoder().decode([OnlineCommunity].self, from: JSONEncoder().encode(rows))
    }
    return try await Backend.reader.from("online_communities")
      .select("id, name, platform, description, url, access, tags, community_id, disclaimer, online_community_contacts(position, contacts(id, short_name, phone, email, instagram, discord))")
      .eq("published", value: true)
      .order("position")
      .order("name")
      .execute().value
  }
}

/// The communities, as the site's page sets them: a signed-in Submitter's own community first as
/// one card, with the way to change it; then every region under its title, the person's own first
/// and then by nearness (`Community.byNearness`), each folding under the chevron at its
/// title's end, every region open at first as the site's page opens them (Explore alone opens one),
/// and within one a shelf of cards a country (`CommunityCard`), those within a drive first with
/// Nearby, a vicinity's places as one card; a long row ends on See all, a sheet listing every
/// community in the country under a field (`CountryList`). The groups online are a page of their
/// own, chosen with Physical at the top as chips, as Explore offers them and the site keeps them
/// (`/communities/online`). The field under the bar finds both, as the site's search does
/// (`search-entries.ts`): the places by city, state, country or region and the groups by name,
/// platform or their community's city, those whose name begins with the first word typed first, the
/// places and then the groups.
struct CommunitiesHome: View {
  enum Kind: Hashable { case physical, online }

  @Environment(\.pageMargin) private var margin
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  @State private var physical: Loadable<[Community]> = .idle
  @State private var online: [OnlineCommunity] = []
  @State private var choosing = false
  @State private var kind: Kind = .physical
  /// Every community as one list, the sheet Explore's search raises (`CommunitySearch`), and the
  /// one picked there, opened here once it has lowered.
  @State private var listing = false
  @State private var picked: String?
  /// The row whose every community stands in the See all sheet, with them.
  @State private var seeingAll: CountryAll?
  /// The regions the reader folded, by title; every region starts open.
  @State private var turned: Set<String> = []
  /// The words typed in the field; while it holds any, the list is what they find.
  @State private var query = ""
  private let store = LocalStore.shared

  /// A row's communities under See all, a country's or a region's of many: the sheet's title
  /// and its rows.
  struct CountryAll: Identifiable {
    let title: String
    let items: [Community]
    var id: String { title }
  }

  /// A row of more than this many cards, twice what a phone shows at once, ends on See all, here
  /// and on Explore, since the rest of a long row is reached only by scrolling it (the site's `LONG`).
  static let long = 6

  /// Every region with communities, the person's own first, then by how near each stands.
  private func regions(_ all: [Community]) -> [(title: String, items: [Community])] {
    Community.byNearness(
      all, to: store.contents.place, own: session.profile?.communityID,
      country: Locale.current.region?.identifier
    )
  }

  private var isSubmitter: Bool { session.user != nil && session.profile?.religion == "submitter" }

  /// The regions, as the onboarding's community step reads them from here.
  @MainActor static var areas: [Community.Area] { Community.areas }

  var body: some View {
    LoadState(state: physical, retry: load) { all in
      // Ordered once a showing, for the list and its chips alike.
      let groups = regions(all)
      let words = query.split(whereSeparator: \.isWhitespace).map(String.init)
      List {
        if !words.isEmpty {
          found(all, groups: groups, words: words)
        } else {
          // Physical or Online as the site's segmented choice, as Explore offers them, and under Physical the regions,
          // which slide in and out with the choice: the list's first row, scrolling away with it
          // rather than pinned under the bar.
          if !online.isEmpty {
            VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
              // As the site's communities page chooses them (`Segmented`).
              Segmented(
                choices: [
                  RowChoice(id: Kind.physical, title: String(localized: "Physical")),
                  RowChoice(id: Kind.online, title: String(localized: "Online")),
                ],
                chosen: kind,
                choose: choose
              )
              .padding(.horizontal, margin)
            }
            .padding(.vertical, WSTokens.Space.xs)
            .frame(maxWidth: .infinity, alignment: .leading)
            .listRowInsets(EdgeInsets())
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
            // The chips are their own buttons; the row is not one.
            .buttonStyle(.borderless)
          }
          if kind == .online {
            // Pushed as a route of the room's own: its stack takes routes alone, and a link to a
            // group by value went nowhere and held its row pressed.
            ForEach(online) { group in
              Button { router.show(.onlineGroup(group)) } label: { OnlineRow(group: group, city: city(of: group)) }
                .buttonStyle(.plain)
            }
          } else {
            if isSubmitter {
              Section {
                if let mine = all.first(where: { $0.id == session.profile?.communityID }) {
                  // The card and the way to change it as one row, so Change stands just under it
                  // rather than a whole row's room away.
                  VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
                    let near = store.contents.place.map { Community.near([mine], to: $0) } ?? []
                    Button { router.show(.community(mine.id)) } label: {
                      CommunityCard(community: mine, near: !near.isEmpty, yours: true)
                    }
                      .cardLink()
                    Button("Change") { choosing = true }
                      .glassAction(size: .small)
                  }
                  .listRowInsets(EdgeInsets(top: WSTokens.Space.xs, leading: margin, bottom: WSTokens.Space.sm, trailing: WSTokens.Space.pageMargin))
                  .listRowSeparator(.hidden)
                  .listRowBackground(Color.clear)
                } else {
                  // As Practices stands with no city: the sentence centered, the one action beneath.
                  EmptyState(CommunityWords.empty) {
                    Button(CommunityWords.choose) { choosing = true }.glassAction(size: .small)
                  }
                  .listRowInsets(EdgeInsets(top: WSTokens.Space.xs, leading: margin, bottom: WSTokens.Space.xs, trailing: WSTokens.Space.pageMargin))
                  .listRowSeparator(.hidden)
                  .listRowBackground(Color.clear)
                }
              } header: {
                heading("Your community")
              }
            }
            // Those within a drive of the kept city lead their region, nearest first, each marked.
            let near = store.contents.place.map { Community.near(all, to: $0) } ?? []
            let nearIDs = Set(near.map(\.id))
            // Each region folds under its title, as the site's page folds its areas, every one
            // open at first, and within a country's own, a shelf of cards a country, those within
            // a drive first, a country named over its shelf only where the region holds another.
            // A region of many (Europe) is one shelf with no title, a country's places together
            // in it, and each card says its country in place of its state, so Stockholm reads as
            // Sweden's.
            ForEach(groups, id: \.title) { region in
              let open = !turned.contains(region.title)
              regionHeader(region.title, open: open)
                .listRowInsets(EdgeInsets(top: WSTokens.Space.md, leading: margin, bottom: WSTokens.Space.xs, trailing: WSTokens.Space.pageMargin))
                .listRowSeparator(.hidden)
                .listRowBackground(Color.clear)
              if open {
                let close = near.filter { c in region.items.contains { $0.id == c.id } }
                let ordered = close + region.items.filter { !nearIDs.contains($0.id) }
                let countries = ordered.map(\.country).reduce(into: [String]()) { kept, c in
                  if !kept.contains(c) { kept.append(c) }
                }
                let own = Community.isCountryArea(of: region.items)
                let grouped = countries.map { country in ordered.filter { $0.country == country } }
                let shelves: [(title: String, items: [Community])] = own
                  ? grouped.map { (title: $0.first?.countryName ?? "", items: $0) }
                  : [(title: region.title, items: grouped.flatMap { $0 })]
                ForEach(shelves, id: \.title) { row in
                  let items = row.items
                  VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
                    if own, shelves.count > 1 {
                      Text(row.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink2)
                        .padding(.horizontal, margin)
                    }
                    shelf(items, near: nearIDs, named: !own)
                    if Community.listed(items).count > Self.long {
                      // See all, a small glass pill with its chevron, as the site's row ends.
                      Button {
                        seeingAll = CountryAll(title: row.title, items: items)
                      } label: {
                        HStack(spacing: WSTokens.Space.xs) {
                          Text("See all")
                          Image(systemName: "chevron.right").imageScale(.small)
                        }
                      }
                      .glassAction(size: .small)
                      .padding(.horizontal, margin)
                    }
                  }
                  .listRowInsets(EdgeInsets(top: WSTokens.Space.xs, leading: 0, bottom: WSTokens.Space.md, trailing: 0))
                  .listRowSeparator(.hidden)
                  .listRowBackground(Color.clear)
                }
              }
            }
          }
        }
        Section {
          // The list's own rule stands above it.
          CommunitiesNotice(scope: .directory, ruled: false)
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
        }
      }
      .listStyle(.plain)
      // On the list, which reaches up under the bar and the search field, so the town does too;
      // on the page around it the drawing hung from below them and left a band empty above.
      // Formed from the first frame: a fade from the blank page read as a stumble.
      .drawnHead(.town, hue: WSTokens.Color.accent, inList: true, formed: true)
      .pageBackground()
      .scrollDismissesKeyboard(.immediately)
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
    .navigationTitle("Communities")
    // Inline, as Music's library sets its title over pinned choices: a large title collapsing
    // above two pinned rows of chips stuttered as the list scrolled and left a gap above them.
    .navigationBarTitleDisplayMode(.inline)
    .appSearchable(text: $query, placement: .navigationBarDrawer(displayMode: .automatic), prompt: "City, region or country")
    .sheet(isPresented: $choosing) {
      NavigationStack { CommunityChooser(communities: physical.value ?? []) }
        .environment(session)
    }
    .toolbar {
      // Every community as one list by area, the sheet Explore's search raises.
      ToolbarItem(placement: .topBarTrailing) {
        Button("All communities", systemImage: "list.bullet") { listing = true }
          .disabled(physical.value == nil)
      }
    }
    .sheet(isPresented: $listing, onDismiss: openPicked) {
      CommunitySearch(communities: physical.value ?? []) { id in
        picked = id
        listing = false
      }
    }
    // A country's every community as a list, the one picked opened here once it has lowered.
    .sheet(item: $seeingAll, onDismiss: openPicked) { all in
      CountryList(
        title: all.title, communities: all.items,
        near: Set(store.contents.place.map { Community.near(all.items, to: $0) }?.map(\.id) ?? []),
        own: session.profile?.communityID
      ) { id in
        picked = id
        seeingAll = nil
      }
    }
    .task { if physical.value == nil { await load() } }
    // A newer communities pack read again as it lands, and a check as the screen opens, so an
    // edit on the site shows without a pull.
    .onReceive(NotificationCenter.default.publisher(for: Packs.changed)) { note in
      if ["communities", "community-reference"].contains(note.object as? String) { Task { await load() } }
    }
    .onAppear { Packs.refresh() }
    // A pull takes the newest communities pack first, so one just added on the site shows.
    .refreshable {
      await Packs.refreshNow()
      await load()
    }
  }

  /// What the words typed find: the places holding every word, then the groups online, each
  /// under its name, those whose name begins with the first word leading; else one line saying
  /// nothing matches.
  @ViewBuilder
  private func found(_ all: [Community], groups: [(title: String, items: [Community])], words: [String]) -> some View {
    let first = words.first ?? ""
    let places = Self.leading(groups.flatMap { region in region.items.filter { $0.matches(words, area: region.title) } }, by: \Community.city, first: first)
    let rooms = Self.leading(online.filter { group in
      let city = group.communityId.flatMap { id in all.first { $0.id == id }?.city } ?? ""
      let text = [group.name, group.platformName, city].joined(separator: " ")
      return words.allSatisfy { text.localizedStandardContains($0) }
    }, by: \OnlineCommunity.name, first: first)
    if places.isEmpty, rooms.isEmpty {
      EmptyState("No community or group matches.")
        .listRowInsets(EdgeInsets(top: WSTokens.Space.xs, leading: margin, bottom: WSTokens.Space.xs, trailing: WSTokens.Space.pageMargin))
        .listRowSeparator(.hidden)
        .listRowBackground(Color.clear)
    } else {
      let nearIDs = Set(store.contents.place.map { Community.near(all, to: $0) }?.map(\.id) ?? [])
      if !places.isEmpty {
        Section {
          ForEach(places) { community in row(community, near: nearIDs.contains(community.id)) }
        } header: {
          heading("Communities")
        }
      }
      if !rooms.isEmpty {
        Section {
          ForEach(rooms) { group in
            Button { router.show(.onlineGroup(group)) } label: { OnlineRow(group: group, city: city(of: group)) }
              .buttonStyle(.plain)
          }
        } header: {
          heading("Online")
        }
      }
    }
  }

  /// Those whose name begins with `word` first, accents and case set aside, each part in the
  /// order it came.
  private static func leading<T>(_ items: [T], by name: (T) -> String, first word: String) -> [T] {
    let fold = { (text: String) in text.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: .current) }
    let start = fold(word)
    // A local function, not a stored closure: it may use `name`, which is not escaping, since
    // `filter` does not keep it either.
    func begins(_ item: T) -> Bool { fold(name(item)).hasPrefix(start) }
    return items.filter(begins) + items.filter { !begins($0) }
  }

  /// The community picked in a sheet, opened in this stack once the sheet has lowered.
  private func openPicked() {
    guard let id = picked else { return }
    picked = nil
    router.show(.community(id))
  }

  /// Physical or Online, the list and the chips beneath moving to the choice together.
  private func choose(_ next: Kind) {
    guard next != kind else { return }
    withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { kind = next }
  }

  /// A region's name in the title's size, as the site's area titles stand (`FoldTitle`), with the
  /// chevron at its end that folds its communities away and opens them again.
  private func regionHeader(_ title: String, open: Bool) -> some View {
    Button {
      withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) {
        if turned.contains(title) { turned.remove(title) } else { turned.insert(title) }
      }
    } label: {
      HStack {
        Text(title).role(WSTokens.Role.title).foregroundStyle(WSTokens.Color.ink1)
        Spacer(minLength: WSTokens.Space.sm)
        Image(systemName: "chevron.down")
          .role(WSTokens.Role.heading, weight: .semibold)
          .imageScale(.small)
          .foregroundStyle(WSTokens.Color.ink3)
          .rotationEffect(.degrees(open ? 0 : -90))
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(.isHeader)
    .accessibilityLabel(title)
    .accessibilityValue(open ? String(localized: "Expanded") : String(localized: "Collapsed"))
    .accessibilityHint(open ? String(localized: "Folds this region away") : String(localized: "Shows this region"))
  }

  private func heading(_ title: String) -> some View {
    Text(title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1).textCase(nil)
  }

  /// A community's row: its city, where it is, and when it meets where it meets weekly; one within
  /// a drive of the kept city says so in a pill beside its city.
  private func row(_ community: Community, near: Bool = false) -> some View {
    Button { router.show(.community(community.id)) } label: {
      CommunityRow(flag: community.flag, title: community.city, lines: [community.place, community.meets ?? ""], near: near)
    }
    .buttonStyle(.plain)
    .arrives()
    .accessibilityLabel(
      [community.city, community.countryName, near ? String(localized: "nearby") : "", community.meets ?? ""]
        .filter { !$0.isEmpty }.joined(separator: ", ")
    )
  }

  /// A country's places as a shelf of cards, as Explore and the site's page set them: a community
  /// its own card, those sharing a vicinity one card, each opening its page. `named`, in a region
  /// of many countries, each card says its country in place of its state.
  private func shelf(_ items: [Community], near: Set<String>, named: Bool = false) -> some View {
    // Every card measured, so See all under the row stands under its cards as other regions open.
    Shelf(size: .cards, even: true) {
      ForEach(Community.listed(items)) { listed in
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

  /// The city of the community a group is based in, where it is one.
  private func city(of group: OnlineCommunity) -> String? {
    group.communityId.flatMap { id in physical.value?.first { $0.id == id }?.city }
  }

  private func load() async {
    if physical.value == nil { physical = .loading }
    do {
      async let groups = OnlineCommunity.published()
      physical = .loaded(try await Community.published())
      online = (try? await groups) ?? []
    } catch {
      if physical.value == nil { physical = .failed(error.loadMessage) }
    }
  }
}

/// A place's row in a list of communities: its flag, its name with Nearby beside it where it
/// is within a drive of the kept city, and its lines beneath in the third ink.
struct CommunityRow: View {
  let flag: URL?
  let title: String
  let lines: [String]
  var near = false

  var body: some View {
    HStack(spacing: WSTokens.Space.md) {
      FlagImage(url: flag)
      VStack(alignment: .leading, spacing: 2) {
        HStack(spacing: WSTokens.Space.xs) {
          Text(title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          if near { NearYouPill() }
        }
        ForEach(lines.filter { !$0.isEmpty }, id: \.self) { line in
          Text(line).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
        }
      }
      Spacer(minLength: 0)
      Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(WSTokens.Color.ink3)
    }
    .padding(.vertical, WSTokens.Space.xs)
    .contentShape(Rectangle())
  }
}

/// The footnote the communities close on, under a hairline, as the site's `CommunitiesNotice`
/// says it: whose a listing is, lightly, with the verse to read it by, which opens in its sheet,
/// then the way to write to us. A listing WikiSubmission runs or vouches for (its disclaimer off)
/// keeps only the way to write.
struct CommunitiesNotice: View {
  /// What the footnote stands under: the directory of many, or one listing's own page.
  enum Scope { case directory, listing }

  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  var scope: Scope = .directory
  /// Whether it says whose the listing is; off for one WikiSubmission vouches for.
  var disclaimer = true
  /// The hairline above it, where it stands on a page; a list's own rule stands above it there.
  var ruled = true
  @State private var verse: VerseKey?
  private static let key = VerseKey(chapter: 17, verse: 36)

  /// The words with their links: the verse, the site's listing standard, and the address to write to.
  private var words: AttributedString {
    var write = AttributedString(localized: "Write to us")
    write.link = URL(string: "mailto:\(AppConfig.contactEmail)")
    var standard = AttributedString(localized: "listing standard")
    standard.link = AppConfig.siteURL.appending(path: "legal/listings")
    let tail = AttributedString(localized: "Any community can be listed here by its own members, under the ") + standard
      + AttributedString(localized: ". ") + write
      + AttributedString(localized: " to add or manage one, or to be put in touch.")
    guard disclaimer else { return tail }
    var verse = AttributedString(Self.key.description)
    verse.link = URL(string: "wikisubmission-verse:\(Self.key)")
    let whose = switch scope {
    case .directory:
      AttributedString(localized: "A directory, not an endorsement. Communities and groups are listed as their organizers give them. WikiSubmission does not represent them or answer for what they say or do. Verify for yourself (")
    case .listing:
      AttributedString(localized: "Listed as its organizers give it, not endorsed. WikiSubmission does not represent it or answer for what it says or does. Verify for yourself (")
    }
    return whose + verse + AttributedString(localized: "). ") + tail
  }

  var body: some View {
    Text(words)
      .role(WSTokens.Role.caption)
      .foregroundStyle(WSTokens.Color.ink2)
      .linkInk()
      .environment(\.openURL, OpenURLAction { url in
        guard url.scheme == "wikisubmission-verse" else { return .systemAction }
        verse = Self.key
        return .handled
      })
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.top, ruled ? WSTokens.Space.md : 0)
      .overlay(alignment: .top) {
        if ruled { Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline) }
      }
      .padding(.vertical, WSTokens.Space.sm)
      .sheet(item: $verse) { key in
        NavigationStack { VerseSheet(key: key) }
          .environment(player).environment(router).environment(session)
          .presentationDetents([.medium, .large])
      }
  }
}

/// A community as one large card, as the site's tile sets it (`CommunityTile`): its picture or the
/// plain system fill, its city at the head with its state beneath, free to run to a second line,
/// its counts in a compact row above them at the trailing end, and at the foot's trailing end the seal and
/// Selected where it is the reader's own (`yours`), or Nearby within a drive of the kept city (`near`). While its
/// picture loads the card is the plain fill with no shade and no words, as a poster waits on its
/// painting; the words come in with the picture. A community with no picture, or one that fails,
/// stays on that plain fill with its words in the page's inks.
struct CommunityCard: View {
  /// The city, or a vicinity's name.
  let title: String
  /// Its state (its country in a region of many), or where a vicinity's places are; on its own
  /// page, its state and country.
  let place: String
  let picture: URL?
  /// How many places, people to reach and gatherings it lists, each a pill of a glyph and its count.
  var places = 0
  var people = 0
  var events = 0
  var near = false
  var yours = false
  /// The card heads the community's own page: its name is the page's title, and when it gathers
  /// is told beneath, so no pills stand on it.
  var heading = false
  /// A line beneath where it is, softer, on its own page: the vicinity it is read with.
  var note: String?
  /// How many communities a vicinity's card holds, at its foot's leading end; none for one place.
  var held = 0
  @State private var shown = false
  @State private var failed = false
  /// The shade at the head and the foot, from how light the picture is there (`PictureLight`).
  @State private var shade = PictureLight.unmeasured

  /// `named`, in a region of many countries, says its country where it would say its state.
  @MainActor init(community: Community, near: Bool = false, yours: Bool = false, heading: Bool = false, named: Bool = false) {
    title = community.city
    place = heading ? community.located : named ? community.countryName : community.state
    note = heading ? Community.vicinities.first { $0.id == community.vicinity }?.title : nil
    picture = community.picture
    places = community.locationCount
    people = community.contactCount
    events = community.gatherings.count
    self.near = near
    self.yours = yours
    self.heading = heading
  }

  /// A group online heading its own page as a community's card heads its: its name, where it is
  /// based beneath (or its platform, where it is based nowhere), on the picture of the community
  /// it is based in, else the plain card.
  @MainActor init(group: OnlineCommunity, city: String?, picture: URL?) {
    title = group.name
    place = city.map { String(localized: "Based in \($0)") } ?? group.platformName
    self.picture = picture
    heading = true
  }

  /// A vicinity as the site's tile sets it (`VicinityTile`): its name, where its places are
  /// beneath, on the first picture any of them has, and at its foot the counts of all of them.
  @MainActor init(vicinity: Community.Vicinity, members: [Community], near: Bool = false, yours: Bool = false) {
    title = vicinity.title
    place = Community.vicinityWhere(members)
    places = members.reduce(0) { $0 + $1.locationCount }
    // Its own picture, else the first any of its places has.
    picture = vicinity.picture ?? members.first { $0.picture != nil }?.picture
    people = members.reduce(0) { $0 + $1.contactCount }
    events = members.reduce(0) { $0 + $1.gatherings.count }
    held = members.count > 1 ? members.count : 0
    self.near = near
    self.yours = yours
  }

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    let waiting = picture != nil && !shown && !failed
    let pictured = picture != nil && !failed
    Color.clear
      .aspectRatio(WSTokens.Aspect.gallery, contentMode: .fit)
      // Its height from its width alone: a shelf that offered a shorter height drew the card
      // narrower than its place, centered with a gap on either side (Explore's first region).
      .fixedSize(horizontal: false, vertical: true)
      .background(WSTokens.Color.fill)
      .overlay {
        if let picture {
          RemoteImage(url: picture, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
            switch phase {
            case .success(let image):
              // Under the name the picture melts out of focus, so the words stand on soft color
              // rather than detail: a lightly blurred copy over the head band, easing out well
              // before the middle, as Apple's picture cards have it and the site's tile
              // (`.geometry-blur`).
              ZStack {
                image.resizable().scaledToFill()
                image.resizable().scaledToFill()
                  .blur(radius: WSTokens.Space.xs, opaque: true)
                  .mask {
                    // Eased over many steps, so the blur ends with no edge.
                    LinearGradient(
                      stops: [
                        .init(color: .black, location: 0),
                        .init(color: .black.opacity(0.8), location: 0.1),
                        .init(color: .black.opacity(0.45), location: 0.22),
                        .init(color: .black.opacity(0.15), location: 0.32),
                        .init(color: .clear, location: 0.4),
                      ],
                      startPoint: .top, endPoint: .bottom
                    )
                  }
              }
              .transition(.opacity)
              .onAppear { shown = true }
              .task(id: picture) { await measure() }
            case .failure:
              Color.clear.onAppear { failed = true }
            default:
              Color.clear
            }
          }
        }
      }
      .overlay {
        // The shade that keeps white words legible on a picture, at the head where the name stands
        // and the foot where the pills do, clear between, each as dark as that band of the picture
        // is light (`PictureLight`), as the site's tile shades it (`.geometry-scrim`): a noon sky
        // darkens enough for 4.5:1, a night shot is left nearly as it is. Alike in light and dark,
        // since the picture is; a plain card needs none.
        if pictured, !waiting {
          // Each end eases out over many steps, a smooth curve rather than a band with an edge.
          LinearGradient(
            stops: [
              .init(color: .black.opacity(shade.head), location: 0),
              .init(color: .black.opacity(shade.head * 0.92), location: 0.08),
              .init(color: .black.opacity(shade.head * 0.74), location: 0.17),
              .init(color: .black.opacity(shade.head * 0.5), location: 0.27),
              .init(color: .black.opacity(shade.head * 0.27), location: 0.37),
              .init(color: .black.opacity(shade.head * 0.1), location: 0.46),
              .init(color: .clear, location: 0.54),
              .init(color: .clear, location: 0.64),
              .init(color: .black.opacity(shade.foot * 0.36), location: 0.76),
              .init(color: .black.opacity(shade.foot * 0.74), location: 0.88),
              .init(color: .black.opacity(shade.foot), location: 1),
            ],
            startPoint: .top, endPoint: .bottom
          )
          .allowsHitTesting(false)
          .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: shade)
          // A vignette leaning to the head's leading corner, where the name begins: a wide soft
          // shadow easing out over many steps, so the name stands forward from any picture, as
          // the site's tile has it (`.geometry-vignette`).
          GeometryReader { frame in
            EllipticalGradient(
              stops: [
                .init(color: .black.opacity(0.42), location: 0),
                .init(color: .black.opacity(0.36), location: 0.18),
                .init(color: .black.opacity(0.26), location: 0.36),
                .init(color: .black.opacity(0.14), location: 0.56),
                .init(color: .black.opacity(0.05), location: 0.76),
                .init(color: .clear, location: 1),
              ],
              center: .center,
              startRadiusFraction: 0,
              endRadiusFraction: 0.5
            )
            // An ellipse 120% of the card across and 85% down, centered on the head's leading
            // corner, as the site draws it.
            .frame(width: frame.size.width * 2.4, height: frame.size.height * 1.7)
            .position(x: frame.size.width * 0.12, y: 0)
          }
          .allowsHitTesting(false)
        }
      }
      .overlay(alignment: .top) {
        // The name at the head, free to run to a second line, and where it is beneath; its counts
        // beside them at the head's trailing end, as the site's tile has them.
        VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
          // Its counts in a compact row of their own at the top's trailing end, drawn up a step
          // closer to the corner than the name stands, as the site's tile has them.
          if !heading {
            pills
              .frame(maxWidth: .infinity, alignment: .trailing)
              .padding(.top, WSTokens.Space.sm - WSTokens.Space.md)
              .padding(.trailing, WSTokens.Space.sm - WSTokens.Space.md)
          }
          // Where it is held close under its name, in a lighter weight leaning back from the name's
          // ink, as one title.
          VStack(alignment: .leading, spacing: 2) {
            Text(title).role(WSTokens.Role.title)
              .foregroundStyle(pictured ? WSTokens.Color.accentInk : WSTokens.Color.ink1)
            if !place.isEmpty { Text(place).role(WSTokens.Role.subhead, weight: .light).opacity(pictured ? 0.78 : 1) }
            if let note { Text(note).role(WSTokens.Role.subhead, weight: .light).opacity(0.66) }
          }
        }
        .foregroundStyle(pictured ? WSTokens.Color.accentInk : WSTokens.Color.ink2)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(WSTokens.Space.md)
        .opacity(waiting ? 0 : 1)
      }
      .overlay(alignment: .bottom) {
        // How many places a vicinity holds at the foot's leading end, as the site's `TilePlaces`,
        // and Selected or Nearby at its trailing end, on one line.
        if !heading {
          HStack(alignment: .bottom, spacing: WSTokens.Space.xs) {
            if held > 0 {
              Text(held == 1 ? String(localized: "1 place") : String(localized: "\(held) places"))
                .foregroundStyle(WSTokens.Color.ink2)
                .countPill(inset: WSTokens.Space.sm)
            }
            Spacer(minLength: 0)
            mark
          }
          .padding(WSTokens.Space.sm)
          .opacity(waiting ? 0 : 1)
        }
      }
      .clipShape(shape)
      .contentShape(shape)
      .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: waiting)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(
        [
          title, yours ? String(localized: "Your community") : "", place,
          near && !yours ? String(localized: "nearby") : "",
          places > 0 ? String(localized: "\(places) places") : "",
          people > 0 ? String(localized: "\(people) to reach") : "",
          events > 0 ? String(localized: "\(events) gatherings") : "",
        ].filter { !$0.isEmpty }.joined(separator: ", ")
      )
  }

  /// Reads how light the picture is under the name and the pills, once, kept by address.
  private func measure() async {
    guard let picture else { return }
    if let known = PictureLight.known(picture) {
      shade = known
      return
    }
    guard let image = RemoteImages.held(picture),
          let measured = await PictureLight.measure(image, at: picture, aspect: WSTokens.Aspect.gallery)
    else { return }
    shade = measured
  }

  /// The mark, as the site's (`TileMark`): the reader's own community says so, the seal leading
  /// Selected, in place of Nearby, which says nothing more of a place already theirs; drawn as the
  /// counts are and a step stronger, at the foot's trailing end.
  @ViewBuilder
  private var mark: some View {
    if yours || near {
      HStack(spacing: WSTokens.Space.xs / 2) {
        if yours { seal.imageScale(.small) }
        Text(yours ? String(localized: "Selected") : String(localized: "Nearby"))
      }
      .foregroundStyle(WSTokens.Color.ink1)
      .countPill(weight: .regular, inset: WSTokens.Space.sm)
    }
  }

  /// The counts, as the site's (`TilePills`), a compact row at the top's trailing end above the
  /// name: how many places, people to reach and gatherings, each a glyph and its count in a small
  /// pill of the floating glass; Reach out where there is nothing to count. When it meets is on its page; Selected or Nearby stand at the foot (`mark`).
  private var pills: some View {
    HStack(spacing: WSTokens.Space.xs) {
      if places == 0, people == 0, events == 0 {
        // A card with nothing to count says Reach out, so every card carries the same row.
        Text("Reach out").foregroundStyle(WSTokens.Color.ink2).countPill()
      }
      if places > 0 { count("mappin", places) }
      if people > 0 { count("person", people) }
      if events > 0 { count("calendar", events) }
    }
  }

  /// One count as its compact pill: the glyph at its words' size, and the number.
  private func count(_ symbol: String, _ number: Int) -> some View {
    HStack(spacing: WSTokens.Space.xs / 2) {
      Image(systemName: symbol).imageScale(.small).accessibilityHidden(true)
      Text(number, format: .number).monospacedDigit()
    }
    .foregroundStyle(WSTokens.Color.ink2)
    .countPill()
  }

  /// The seal in the success green with its check white, as the site draws it.
  private var seal: some View {
    Image(systemName: "checkmark.seal.fill")
      .symbolRenderingMode(.palette)
      .foregroundStyle(WSTokens.Color.accentInk, WSTokens.Color.success)
      .accessibilityHidden(true)
  }
}

private extension View {
  /// A card's count: the caption at a light weight on one line, a compact capsule of the floating
  /// glass, as the site's counts are. The mark takes the regular weight and a wider inset, a step
  /// more prominent.
  func countPill(weight: Font.Weight = .light, inset: CGFloat = WSTokens.Space.xs) -> some View {
    role(WSTokens.Role.caption, weight: weight)
      .lineLimit(1)
      .padding(.horizontal, inset)
      .frame(height: WSTokens.Icon.md)
      .floatingGlass(in: Capsule(), tint: nil)
      .fixedSize()
  }
}

/// A group online as a row, as a community's row stands: its platform's mark where the flag
/// stands, which says the platform, its name, where it is based (`city`, loosely, where a list
/// holds more than one community's), its tags as pills, and the chevron that says it opens.
struct OnlineRow: View {
  let group: OnlineCommunity
  var city: String?

  var body: some View {
    HStack(spacing: WSTokens.Space.md) {
      Group {
        if let brand = group.brand {
          Image(brand).resizable().scaledToFit()
        } else {
          Image(systemName: group.symbol).font(.body.weight(.semibold))
        }
      }
      .foregroundStyle(WSTokens.Color.ink2)
      .frame(width: WSTokens.Space.lg, height: WSTokens.Space.lg * 3 / 4)
      .accessibilityHidden(true)
      // The pills a half step under the name, close enough to read as its own.
      VStack(alignment: .leading, spacing: WSTokens.Space.xs / 2) {
        Text(group.name).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        // Where it is based leads the tags, outlined apart from them, as the site's row sets it.
        if city != nil || !group.labels.isEmpty {
          TagPills(tags: group.labels, place: city.map { String(localized: "Based in \($0)") })
        }
      }
      Spacer(minLength: 0)
      Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(WSTokens.Color.ink3)
    }
    .padding(.vertical, WSTokens.Space.xs)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
    // The mark says the platform to the eye; this says it to VoiceOver.
    .accessibilityLabel(Text("\(group.name), \(group.platformName)"))
  }
}

/// One tag as a small capsule on the system fill, as the site's quiet `Pill` is, as `TagPills`
/// sets each and a gathering's row of chips sets them after its countdown. The fill reads on the
/// page and on a band alike; the inset tone it had is the light band's own gray, so on a band
/// (Explore's Communities) the capsule vanished and the words stood bare.
struct TagPill: View {
  let tag: String

  var body: some View {
    Text(tag)
      .role(WSTokens.Role.caption, weight: .medium)
      .foregroundStyle(WSTokens.Color.ink1)
      .padding(.horizontal, WSTokens.Space.sm)
      .padding(.vertical, 3)
      .background(WSTokens.Color.fill, in: Capsule())
  }
}

/// Short words as pills, a gathering's or a group's tags, as the site's `Pill`s: the caption at a
/// medium weight in the first ink on the fill, wrapping as words do.

struct TagPills: View {
  let tags: [String]
  /// Where a group is based, first and outlined apart from the tags, with the location mark.
  var place: String? = nil

  var body: some View {
    FlowLayout(spacing: WSTokens.Space.xs, lineSpacing: WSTokens.Space.xs) {
      if let place {
        HStack(spacing: WSTokens.Space.xs / 2) {
          Image(systemName: "mappin").imageScale(.small)
          Text(place)
        }
        .role(WSTokens.Role.caption, weight: .medium)
        .foregroundStyle(WSTokens.Color.ink2)
        .padding(.horizontal, WSTokens.Space.sm)
        .padding(.vertical, 3)
        .overlay(Capsule().strokeBorder(WSTokens.Color.hairline2, lineWidth: 1))
      }
      ForEach(tags, id: \.self) { tag in TagPill(tag: tag) }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(([place].compactMap { $0 } + tags).joined(separator: ", ")))
  }
}

/// A group online, set as a community's page is (`CommunityPage`): headed by its card, on the
/// picture of the community it is based in, its name and "Based in" its city, or with no picture
/// by those words alone, as the site's page header sets them; then its tags, what
/// it is, and the way in: Join, with its platform's mark, where it is open, Request to join where it
/// is by invite, a message to one of its people with its words written (`requestURL`), so the
/// people themselves are not listed; and the footnote under its hairline.
struct OnlineGroupView: View {
  let group: OnlineCommunity
  /// The people to ask as they stand now, read as the screen shows: the group came with those read
  /// when its list loaded, which kept a name changed since on the screen until the app restarted.
  @State private var fresh: [Contact]?
  /// The community it is based in, read by its id, since the group holds the id alone.
  @State private var based: Based?

  struct Based: Decodable {
    let name: String
    let locality: String?
    let imageUrl: String?

    enum CodingKeys: String, CodingKey {
      case name, locality
      case imageUrl = "image_url"
    }

    var city: String { name.isEmpty ? locality ?? "" : name }
    var picture: URL? { imageUrl.flatMap { $0.isEmpty ? nil : URL(string: $0) } }
  }

  private var people: [Contact] { fresh ?? group.people }

  /// The group's row on the site's page of groups online (`parts.tsx` sets the anchor).
  private var shareURL: URL {
    URL(string: "communities/online#group-\(group.id)", relativeTo: AppConfig.siteURL)?.absoluteURL
      ?? AppConfig.siteURL.appending(path: "communities/online")
  }

  var body: some View {
    ScrollView {
      // The way in a step under the head, closer than a section's distance.
      VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
        if let picture = based?.picture {
          // On the picture of the community it is based in, as a community's card heads its page.
          CommunityCard(group: group, city: based?.city, picture: picture)
            .id(picture)
            .accessibilityAddTraits(.isHeader)
            .pageMargins()
        } else {
          // With no picture, its name and where it is based (or its platform) as the site's page
          // header sets them, words on the page rather than an empty card around them.
          VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
            Text(group.name)
              .role(WSTokens.Role.title)
              .foregroundStyle(WSTokens.Color.ink1)
              .accessibilityAddTraits(.isHeader)
            Text(based.map { String(localized: "Based in \($0.city)") } ?? group.platformName)
              .role(WSTokens.Role.body)
              .foregroundStyle(WSTokens.Color.ink2)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .pageMargins()
        }
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          if !group.labels.isEmpty { TagPills(tags: group.labels) }
          if !group.description.isEmpty {
            Text(group.description).role(WSTokens.Role.body).foregroundStyle(WSTokens.Color.ink1)
          }
          if group.isOpen, let link = group.link {
            Link(destination: link) { joinLabel(String(localized: "Join on \(group.platformName)")) }
              .primaryAction(size: .regular)
          } else if !group.isOpen, let request = group.requestURL(people) {
            Link(destination: request) { joinLabel(String(localized: "Request to join")) }
              .primaryAction(size: .regular)
          }
          // The footnote every communities page closes on: who stands behind a listing, the verse
          // to read it by, and the way to write to us; a group is listed as its organizers give it.
          CommunitiesNotice(scope: .listing, disclaimer: group.showsDisclaimer)
        }
        .pageMargins()
      }
      .padding(.bottom, WSTokens.Space.xl)
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
    .navigationTitle(group.name)
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      // The group's row on the site's page of groups online, as a community shares its own page.
      ToolbarItem(placement: .topBarTrailing) {
        ShareLink(item: shareURL, subject: Text(group.name))
      }
    }
    .task { await readPeople() }
    .task { await readBased() }
    .refreshable { await readPeople() }
  }

  /// The way in, led by the platform's own mark where it has one, as its row is.
  private func joinLabel(_ words: String) -> some View {
    Label {
      Text(words)
    } icon: {
      if let brand = group.brand {
        Image(brand).resizable().scaledToFit().frame(width: WSTokens.Icon.sm, height: WSTokens.Icon.sm)
      } else {
        Image(systemName: "arrow.up.right")
      }
    }
  }

  private func readBased() async {
    guard let id = group.communityId else { return }
    let rows: [Based] = (try? await Backend.reader.from("communities").select("name, locality, image_url").eq("id", value: id).limit(1).execute().value) ?? []
    based = rows.first
  }

  /// The group's people as the public reads them (`Backend.reader`); with no connection, those it
  /// came with stay.
  private func readPeople() async {
    struct Ask: Decodable {
      let position: Int
      let contacts: Contact?
    }
    guard let asks: [Ask] = try? await Backend.reader.from("online_community_contacts")
      .select("position, contacts(id, short_name, phone, email, instagram, discord)")
      .eq("online_id", value: group.id).order("position").execute().value
    else { return }
    fresh = asks.compactMap(\.contacts).filter(\.reachable)
  }
}

/// One person and the ways to reach them, each a row that opens what it names: a number opens a
/// text, an email the mail, Instagram its page; Discord, whose name opens nothing, copies the name
/// to paste into Discord (`Reach` on the site).
struct ReachRows: View {
  let contact: Contact
  /// Whether the name heads the rows; a community's page sets it beside the person's glyph itself.
  var named = true

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      if named {
        Text(contact.shortName ?? "").role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
      }
      if let phone = contact.phone, !phone.isEmpty {
        WayRow(symbol: "message", text: PhoneNumber.shown(phone), url: URL(string: "sms:\(phone.filter { !$0.isWhitespace })"))
      }
      if let email = contact.email, !email.isEmpty {
        WayRow(symbol: "envelope", text: email, url: URL(string: "mailto:\(email)"))
      }
      if let instagram = contact.instagram, !instagram.isEmpty {
        WayRow(instagram: instagram)
      }
      if let discord = contact.discord, !discord.isEmpty {
        WayRow(symbol: "bubble.left.and.bubble.right", text: "Discord: \(discord)", url: nil, copies: discord)
      }
    }
    .padding(.vertical, named ? WSTokens.Space.xs : 0)
  }
}

/// One way to reach a person or a place: its glyph, then the address in the accent, which opens
/// it (a message, a mail, a call, a site), or copies it where nothing opens it.
struct WayRow: View {
  let symbol: String
  let text: String
  let url: URL?
  var copies: String?
  @Environment(\.openURL) private var openURL

  /// An Instagram handle, with or without its @, as the profile it opens.
  init(instagram: String) {
    let handle = instagram.hasPrefix("@") ? String(instagram.dropFirst()) : instagram
    self.init(symbol: "camera", text: "@\(handle)", url: URL(string: "https://instagram.com/\(handle)"))
  }

  init(symbol: String, text: String, url: URL?, copies: String? = nil) {
    self.symbol = symbol
    self.text = text
    self.url = url
    self.copies = copies
  }

  var body: some View {
    Button {
      if let url {
        openURL(url)
      } else if let copies {
        UIPasteboard.general.string = copies
        Haptics.play(.success)
      }
    } label: {
      HStack(spacing: WSTokens.Space.sm) {
        Image(systemName: symbol).foregroundStyle(WSTokens.Color.ink3).frame(width: WSTokens.Icon.lg)
        Text(text).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.accent).lineLimit(1)
      }
    }
    .buttonStyle(.plain)
    .disabled(url == nil && copies == nil)
    .accessibilityHint(copies != nil ? Text("Copies the name") : Text(""))
    .textSelection(.enabled)
  }
}

/// The chooser, as the dashboard's: None first, then each community under its region in the
/// areas' order; a choice is kept at once through `set_member`.
private struct CommunityChooser: View {
  let communities: [Community]
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss
  @State private var saving = false
  @State private var failed = false
  @State private var query = ""
  /// The community as the sheet showed it when a choice was made, held while the choice is kept
  /// and the sheet goes down: read live, the check moved and None came or went before it closed.
  @State private var held: String??

  /// The community the sheet shows as chosen.
  private var current: String? { held ?? session.profile?.communityID }

  /// The communities whose city, place or area holds every word typed, by area.
  private var areas: [(title: String, items: [Community])] {
    let words = query.split(whereSeparator: \.isWhitespace).map(String.init)
    return Community.byArea(communities).compactMap { area in
      let items = words.isEmpty ? area.items : area.items.filter { community in
        let text = [community.name, community.city, community.place, area.title].joined(separator: " ")
        return words.allSatisfy { text.localizedStandardContains($0) }
      }
      return items.isEmpty ? nil : (area.title, items)
    }
  }

  var body: some View {
    List {
      // Leaving one's community undoes a choice, so it reads as the destructive action, and only
      // while there is one to leave.
      if current != nil, query.isEmpty {
        Section {
          choice(nil, title: String(localized: "None"), detail: nil, destructive: true)
        }
      }
      ForEach(areas, id: \.title) { area in
        Section(area.title) {
          ForEach(area.items) { community in
            choice(community.id, title: community.city, detail: community.place)
          }
        }
      }
      if failed {
        Section { Text("Not saved. Try again.").foregroundStyle(WSTokens.Color.danger) }
      }
    }
    .listStyle(.insetGrouped)
    .groupedBackground()
    .navigationTitle("Your community")
    .navigationBarTitleDisplayMode(.inline)
    .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "City or country")
    .overlay {
      if !query.isEmpty, areas.isEmpty { ContentUnavailableView.search(text: query) }
    }
    .toolbar {
      ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
    }
    // Untouchable while the choice is kept, without the dimming a disabled list takes, which
    // also changed the sheet before it closed.
    .allowsHitTesting(!saving)
  }

  private func choice(_ id: String?, title: String, detail: String?, destructive: Bool = false) -> some View {
    Button(role: destructive ? .destructive : nil) {
      held = .some(current)
      saving = true
      failed = false
      Task {
        do {
          try await session.setCommunity(id)
          dismiss()
        } catch {
          // Not kept: the sheet stays up and shows the community as it still stands.
          held = nil
          failed = true
          saving = false
        }
      }
    } label: {
      HStack {
        VStack(alignment: .leading, spacing: 2) {
          Text(title).role(WSTokens.Role.label).foregroundStyle(destructive ? WSTokens.Color.danger : WSTokens.Color.ink1)
          if let detail, !detail.isEmpty { Text(detail).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3) }
        }
        Spacer()
        if current == id {
          Image(systemName: "checkmark").foregroundStyle(WSTokens.Color.accent)
        }
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
  }
}

#Preview { NavigationStack { CommunitiesHome() }.previewEnvironment() }

/// A country's flag at the row's leading edge, as the site's `Flag`: four by three, a hairline
/// round it, the band's tone until it loads.
struct FlagImage: View {
  let url: URL?
  var width: CGFloat = WSTokens.Space.lg

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.control * 0.4, style: .continuous)
    RemoteImage(url: url) { phase in
      if let image = phase.image {
        image.resizable().scaledToFill()
      } else {
        WSTokens.Color.band
      }
    }
    .frame(width: width, height: width * 3 / 4)
    .clipShape(shape)
    .overlay(shape.strokeBorder(WSTokens.Color.hairline1, lineWidth: WSTokens.hairline))
    .accessibilityHidden(true)
  }
}

/// The mark beside a community's city within a drive of the kept city, in the list and in the
/// community step alike; on a tile, over its photo, on the meeting pill's glass (`floating`).
struct NearYouPill: View {
  var floating = false

  var body: some View {
    if floating {
      // Over a photo the wash read faint and an accent fill glared: a small badge of the tile's
      // meeting pill's own glass leaning lightly to the accent (its highlight as the tint), a
      // small icon's height, as the site's, its words in capitals at the caption's medium weight
      // in the accent.
      Text("Nearby")
        .role(WSTokens.Role.caption, weight: .medium)
        .textCase(.uppercase)
        .foregroundStyle(WSTokens.Color.accent)
        .lineLimit(1)
        .padding(.horizontal, WSTokens.Space.xs)
        .frame(height: WSTokens.Icon.sm)
        .floatingGlass(in: Capsule(), tint: WSTokens.Color.accentHighlight)
        .fixedSize()
    } else {
      // The site's accent pill, small: the caption in capitals in the accent on its wash, a
      // capsule a line tall, a live mark beside the city rather than a label over it.
      Text("Nearby")
        .role(WSTokens.Role.caption, weight: .semibold)
        .textCase(.uppercase)
        .foregroundStyle(WSTokens.Color.accent)
        .padding(.horizontal, WSTokens.Space.xs)
        .padding(.vertical, 2)
        .background(WSTokens.Color.accentWash, in: Capsule())
    }
  }
}

/// The words a Submitter without a community meets, here and on Practices alike. Computed, since
/// a localized key is not Sendable and may not be kept as shared state.
enum CommunityWords {
  static var empty: LocalizedStringKey { "Choose the community you gather with to keep it at hand." }
  static var choose: LocalizedStringKey { "Choose your community" }
}

/// A stored number as it is read. Numbers are kept spaced where they are saved (the site's actions,
/// `phoneAsKept`), so a client shows the stored words and formats nothing itself. The one case left
/// here is a North American number an older build stored as bare digits ("+14084224279"), which is
/// spaced; any other is shown as it was kept.
enum PhoneNumber {
  static func shown(_ raw: String) -> String {
    let number = raw.trimmingCharacters(in: .whitespaces)
    let digits = number.dropFirst().allSatisfy(\.isNumber)
    guard number.hasPrefix("+1"), digits, number.count == 12 else { return number }
    let d = Array(number.dropFirst(2))
    return "+1 \(String(d[0..<3])) \(String(d[3..<6])) \(String(d[6..<10]))"
  }
}
