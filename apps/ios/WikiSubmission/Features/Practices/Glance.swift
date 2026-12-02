import Foundation

/// Where the practices stand at a place at a moment, in a line each, as the site's
/// `practicesGlance` says it: the prayer whose time it is and the next with how long until it,
/// and where the month of fasting stands, as a short lead and its turn ("Day 3 of 29.", "Breaks at
/// 6:12 PM, in 2h 5m"), set as the head's line is, the lead a sentence of its own. Sunrise is not a prayer: between it and noon the
/// line says the dawn prayer's time has ended.
struct PracticesGlance {
  let current: String?
  let next: String?
  let fasting: (lead: String, rest: String)?

  init(place: PracticePlace, now: Date) {
    guard let day = PrayerDay(place: place, now: now) else {
      current = nil
      next = nil
      fasting = nil
      return
    }
    let zone = day.zone
    current = day.current.map { moment in
      moment.event == .sunrise
        ? String(localized: "The dawn prayer's time ended at sunrise, \(Clock.at(moment.at, in: zone)).")
        : String(localized: "\(moment.event.label) prayer time now.")
    }
    next = day.next.map { moment in
      String(localized: "\(moment.event.label) prayer starts in \(Clock.span(moment.at.timeIntervalSince(now))), at \(Clock.at(moment.at, in: zone)).")
    }
    if let month = FastingMonth.current(place, now: now) {
      switch month.standing(in: zone, now: now) {
      case .before(let days):
        let lead = days == 1
          ? String(localized: "Tomorrow.")
          : String(localized: "In \(CalendarDay.span(CalendarDay.adding(-days, to: month.first), month.first)).")
        fasting = (lead, String(localized: "Begins \(CalendarDay.label(month.first, year: true))"))
      case .fasting(let day, let of, let today, let beforeDawn):
        let lead = String(localized: "Day \(day) of \(of).")
        if beforeDawn, let dawn = today.dawn {
          fasting = (lead, String(localized: "Begins at dawn, \(Clock.at(dawn, in: zone))"))
        } else if let sunset = today.sunset {
          fasting = (lead, String(localized: "Breaks at \(Clock.at(sunset, in: zone)), in \(Clock.span(sunset.timeIntervalSince(now)))"))
        } else {
          fasting = (lead, String(localized: "Fasting"))
        }
      case .broken(let day, let of, let tomorrow):
        let lead = String(localized: "Day \(day) of \(of).")
        if let dawn = tomorrow?.dawn {
          fasting = (lead, String(localized: "Broken. The next begins at \(Clock.at(dawn, in: zone))"))
        } else {
          fasting = (lead, String(localized: "Broken for today"))
        }
      }
    } else {
      fasting = nil
    }
  }
}
