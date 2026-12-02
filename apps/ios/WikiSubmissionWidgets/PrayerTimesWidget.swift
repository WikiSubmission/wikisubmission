import SwiftUI
import WidgetKit

/// The app's widgets: Prayer times, and the Verse of the day (`VerseWidget.swift`).
@main
struct WikiSubmissionWidgets: WidgetBundle {
  var body: some Widget {
    PrayerTimesWidget()
    VerseOfTheDayWidget()
  }
}

/// The kept city's prayers on the Home Screen and the Lock Screen: the next prayer, its time and
/// how long until it, and in the medium size the day's six times. Worked out here from the place
/// the app shares (`WidgetPlace`), offline, by the day card's own `PrayerDay`, so the two agree to
/// the minute. A tap opens Practices.
struct PrayerTimesWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: WidgetPlace.kind, provider: PrayerProvider()) { entry in
      PrayerWidgetView(entry: entry)
    }
    .configurationDisplayName("Prayer times")
    .description("The next prayer and the day's times for your city.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryInline, .accessoryRectangular, .accessoryCircular])
  }
}

/// A moment of the widget: when it stands, and the place, nil while none is kept. The view works
/// the day out from the two.
struct PrayerEntry: TimelineEntry {
  let date: Date
  let place: PracticePlace?
}

/// An entry now and each minute for an hour, and at each change of the day within it (its
/// moments, and midnight on the place's clock), then a new timeline; the circular family's ring
/// is the system's own timer, so it fills between entries. With no place the one entry stands
/// until the app shares one and reloads.
struct PrayerProvider: TimelineProvider {
  func placeholder(in context: Context) -> PrayerEntry {
    PrayerEntry(date: .now, place: .sample)
  }

  func getSnapshot(in context: Context, completion: @escaping (PrayerEntry) -> Void) {
    // The gallery shows a city even before one is kept, so the widget is seen as it will be.
    let place = WidgetPlace.read() ?? (context.isPreview ? .sample : nil)
    completion(PrayerEntry(date: .now, place: place))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<PrayerEntry>) -> Void) {
    completion(Self.timeline(for: WidgetPlace.read(), now: .now))
  }

  static func timeline(for place: PracticePlace?, now: Date) -> Timeline<PrayerEntry> {
    guard let place, let zone = TimeZone(identifier: place.timeZone) else {
      return Timeline(entries: [PrayerEntry(date: now, place: place)], policy: .never)
    }
    let today = CalendarDay.at(now, in: zone)
    let tomorrow = CalendarDay.adding(1, to: today)
    guard let dawn = PrayerSchedule(place: place, day: tomorrow)?.times[.dawn] else {
      // A place whose day cannot be worked out says so; it is tried again in a day.
      return Timeline(entries: [PrayerEntry(date: now, place: place)], policy: .after(now.addingTimeInterval(86400)))
    }
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    let midnight = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now))
    let moments = [today, tomorrow]
      .compactMap { PrayerSchedule(place: place, day: $0) }
      .flatMap { $0.times.values }
    // Each minute for the next hour, so how long is left reads "2h 5m" as it falls, as the app
    // says it, and every change of prayer within them; a new timeline is made after the last.
    // An hour, not six: WidgetKit draws every entry of a timeline as it is delivered, and one a
    // minute for six hours (360) held the widget at its placeholder for seconds each time it was
    // added or reloaded. The system's relative text would tick on its own but counts seconds
    // under an hour ("19 min, 2 sec"), which the app never does.
    let minute = calendar.dateInterval(of: .minute, for: now)?.start ?? now
    let minutes = (1...60).compactMap { calendar.date(byAdding: .minute, value: $0, to: minute) }
    let horizon = minutes.last ?? now
    let changes = Set(moments + [midnight].compactMap { $0 } + minutes)
      .filter { $0 > now && $0 <= min(dawn, horizon) }
      .sorted()
    let entries = ([now] + changes).map { PrayerEntry(date: $0, place: place) }
    return Timeline(entries: entries, policy: .atEnd)
  }
}

extension PracticePlace {
  /// The city the gallery and the previews show before one is kept.
  static let sample = PracticePlace(label: "Thousand Oaks, CA", latitude: 34.17, longitude: -118.84, timeZone: "America/Los_Angeles")
}
