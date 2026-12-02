import SwiftUI
import WidgetKit
import WSTokens

/// One entry drawn for its family: the day worked out at the entry's moment, on the panel (the
/// page's white in light, the band's tone in dark, as Apple's own widgets stand), or a line asking
/// for a city while none is kept. Every family opens Practices.
struct PrayerWidgetView: View {
  let entry: PrayerEntry
  @Environment(\.widgetFamily) private var family
  @Environment(\.widgetRenderingMode) private var mode

  var body: some View {
    content
      .dynamicTypeSize(...(family == .systemMedium ? DynamicTypeSize.xLarge : .xxLarge))
      .widgetURL(WidgetPlace.practices)
      .containerBackground(for: .widget) {
        if family == .systemSmall || family == .systemMedium { WSTokens.Color.panel } else { Color.clear }
      }
  }

  @ViewBuilder
  private var content: some View {
    let ink = WidgetInk(mode: mode)
    if let place = entry.place {
      if let day = PrayerDay(place: place, now: entry.date), let next = day.next {
        switch family {
        case .systemMedium: MediumPrayers(day: day, next: next, place: place, now: entry.date, ink: ink)
        case .accessoryInline: InlinePrayer(next: next, zone: day.zone)
        case .accessoryRectangular: RectangularPrayer(next: next, zone: day.zone, now: entry.date)
        case .accessoryCircular: CircularPrayer(day: day, next: next)
        // The head's sentence and bar run to sunrise while it is dawn (`upcoming`).
        default: Standing(day: day, next: day.upcoming ?? next, now: entry.date, place: place, ink: ink)
        }
      } else {
        Absent(words: String(localized: "The times cannot be worked out for \(place.label)."), family: family, ink: ink)
      }
    } else {
      Absent(words: String(localized: "Choose a city in WikiSubmission"), family: family, ink: ink)
    }
  }
}

/// The widget's inks. In full color, the tokens' ink tiers and the accent for the next prayer.
/// Where iOS draws the widget in one tone (tinted, clear and glass on the Home Screen, and the
/// Lock Screen), it maps the system's hierarchy to that tone, so the tiers become it, and the
/// accented parts take the person's tint through `widgetAccentable()`.
struct WidgetInk {
  let mode: WidgetRenderingMode
  var primary: AnyShapeStyle
  var secondary: AnyShapeStyle
  var tertiary: AnyShapeStyle
  var accent: AnyShapeStyle
  var wash: AnyShapeStyle
  /// The bar's empty track, and a button's disk.
  var track: AnyShapeStyle

  init(mode: WidgetRenderingMode) {
    let full = mode == .fullColor
    self.mode = mode
    primary = full ? AnyShapeStyle(WSTokens.Color.ink1) : AnyShapeStyle(.primary)
    secondary = full ? AnyShapeStyle(WSTokens.Color.ink2) : AnyShapeStyle(.secondary)
    tertiary = full ? AnyShapeStyle(WSTokens.Color.ink3) : AnyShapeStyle(.tertiary)
    accent = full ? AnyShapeStyle(WSTokens.Color.accent) : AnyShapeStyle(.primary)
    wash = full ? AnyShapeStyle(WSTokens.Color.accentWash) : AnyShapeStyle(.quaternary)
    track = full ? AnyShapeStyle(WSTokens.Color.fill2) : AnyShapeStyle(.quaternary)
  }

  /// Inks given whole, for a surface of its own (the Verse of the day's painting).
  init(mode: WidgetRenderingMode, primary: AnyShapeStyle, secondary: AnyShapeStyle, tertiary: AnyShapeStyle, track: AnyShapeStyle) {
    self.mode = mode
    self.primary = primary
    self.secondary = secondary
    self.tertiary = tertiary
    accent = primary
    wash = track
    self.track = track
  }
}

// MARK: Home Screen

/// Where the day stands, as Practices' head says it, for the small widget and the medium's leading
/// half: the city at the top with a location glyph, as Weather names its place; the head's line,
/// "It's noon." in the first ink and "Afternoon in 2h 5m." in the second, as the app says it
/// (told again each minute by the timeline); and the head's bar from the present prayer's time
/// to the next one's, with both times at its ends.
private struct Standing: View {
  let day: PrayerDay
  let next: PrayerMoment
  let now: Date
  let place: PracticePlace
  let ink: WidgetInk

  var body: some View {
    let standing = day.standing(next: next, now: now)
    VStack(alignment: .leading, spacing: 0) {
      Label {
        Text(city)
      } icon: {
        Image(systemName: "location.fill")
      }
      .labelStyle(.titleAndIcon)
      .role(WSTokens.Role.caption)
      .foregroundStyle(ink.tertiary)
      .lineLimit(1)
      Spacer(minLength: WSTokens.Space.xs)
      (Text(standing.lead).foregroundStyle(ink.primary) + Text(" ") + Text(standing.rest).foregroundStyle(ink.secondary))
        .role(WSTokens.Role.heading)
        .lineLimit(3)
        .minimumScaleFactor(0.7)
        .fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: WSTokens.Space.xs)
      if let current = day.current {
        bar(from: current)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }

  /// The head's bar: how far the present prayer's time has run toward the next, its two times
  /// beneath its ends.
  private func bar(from current: PrayerMoment) -> some View {
    let whole = max(1, next.at.timeIntervalSince(current.at))
    let run = min(1, max(0, now.timeIntervalSince(current.at) / whole))
    return VStack(spacing: WSTokens.Space.xs) {
      GeometryReader { room in
        ZStack(alignment: .leading) {
          Capsule().fill(ink.track)
          Capsule().fill(ink.accent)
            .frame(width: max(WSTokens.Space.xs, room.size.width * run))
            .widgetAccentable()
        }
      }
      .frame(height: WSTokens.Space.xs)
      HStack {
        Text(Clock.at(current.at, in: day.zone))
        Spacer(minLength: WSTokens.Space.xs)
        Text(Clock.at(next.at, in: day.zone))
      }
      .role(WSTokens.Role.caption)
      .monospacedDigit()
      .foregroundStyle(ink.tertiary)
      .lineLimit(1)
      .minimumScaleFactor(0.8)
    }
  }

  /// The city alone: "Agoura Hills" of "Agoura Hills, CA".
  private var city: String {
    place.label.split(separator: ",").first.map { $0.trimmingCharacters(in: .whitespaces) } ?? place.label
  }
}

/// The medium widget: where the day stands at the leading half (`Standing`), and at the trailing half today's
/// six times from Dawn to Night as the day card lists them: passed in the third ink, and the one
/// whose time it is washed, as the day card washes it. The next is the leading half's to say.
private struct MediumPrayers: View {
  let day: PrayerDay
  let next: PrayerMoment
  let place: PracticePlace
  let now: Date
  let ink: WidgetInk

  var body: some View {
    HStack(alignment: .center, spacing: WSTokens.Space.md) {
      Standing(day: day, next: day.upcoming ?? next, now: now, place: place, ink: ink)
      VStack(spacing: 0) {
        ForEach(PrayerSchedule.Event.allCases) { event in
          row(event)
          if event != .night { Spacer(minLength: 0) }
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  private func row(_ event: PrayerSchedule.Event) -> some View {
    let at = day.times[event]
    // Each row is today's: the next prayer and the present one are marked only when they are
    // today's time for the row, not tomorrow's dawn or last night's prayer.
    let live = day.current.map { $0.event == event && $0.at == at } ?? false
    let passed = !live && (at.map { $0 < now } ?? false)
    let style = passed ? ink.tertiary : ink.primary
    return HStack(spacing: WSTokens.Space.xs) {
      Text(event.label)
      Spacer(minLength: WSTokens.Space.xs)
      Text(Clock.at(at, in: day.zone)).monospacedDigit()
    }
    .role(WSTokens.Role.subhead)
    .foregroundStyle(style)
    .lineLimit(1)
    .minimumScaleFactor(0.8)
    .padding(.horizontal, WSTokens.Space.xs)
    .padding(.vertical, 1)
    .background {
      if live {
        RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous).fill(ink.wash).widgetAccentable()
      }
    }
    .widgetAccentable(live)
    .accessibilityElement(children: .combine)
  }
}

// MARK: Lock Screen

/// "Afternoon 3:49 PM", beside the date.
private struct InlinePrayer: View {
  let next: PrayerMoment
  let zone: TimeZone

  var body: some View {
    Label("\(next.event.label) \(Clock.at(next.at, in: zone))", systemImage: next.event.symbol)
  }
}

/// The next prayer's name with its glyph, its time, and how long until it, "in 2h 5m" as the app
/// says it, told again each minute by the timeline.
private struct RectangularPrayer: View {
  let next: PrayerMoment
  let zone: TimeZone
  let now: Date

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Label(next.event.label, systemImage: next.event.symbol)
        .role(WSTokens.Role.labelSm, weight: .semibold)
        .widgetAccentable()
      Text(Clock.at(next.at, in: zone))
        .role(WSTokens.Role.heading)
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.7)
      Text("in \(Clock.span(next.at.timeIntervalSince(now)))")
        .role(WSTokens.Role.caption)
        .monospacedDigit()
        .foregroundStyle(.secondary)
        .lineLimit(1)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }
}

/// A ring of how far the present prayer's time has run toward the next, filling as it goes on the
/// system's timer, with the next prayer's glyph and time at its center.
private struct CircularPrayer: View {
  let day: PrayerDay
  let next: PrayerMoment

  var body: some View {
    if let current = day.current, current.at < next.at {
      ProgressView(timerInterval: current.at...next.at, countsDown: false) {
        EmptyView()
      } currentValueLabel: {
        center
      }
      .progressViewStyle(.circular)
      .widgetAccentable()
      .accessibilityLabel("\(next.event.label) \(Clock.at(next.at, in: day.zone))")
    } else {
      ZStack {
        AccessoryWidgetBackground()
        center
      }
      .accessibilityLabel("\(next.event.label) \(Clock.at(next.at, in: day.zone))")
    }
  }

  /// The glyph over the time without its AM or PM, which the ring has no room for.
  private var center: some View {
    VStack(spacing: 0) {
      Image(systemName: next.event.symbol).role(WSTokens.Role.caption)
      Text(next.at.formatted(Date.FormatStyle(timeZone: day.zone).hour(.defaultDigits(amPM: .omitted)).minute()))
        .role(WSTokens.Role.caption, weight: .semibold)
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.6)
    }
  }
}

// MARK: No times

/// No city kept yet, or none whose day can be worked out: one quiet line, as the app's empty
/// states say it, shortened where the Lock Screen has no room.
private struct Absent: View {
  let words: String
  let family: WidgetFamily
  let ink: WidgetInk

  var body: some View {
    switch family {
    case .accessoryInline:
      Label("Choose a city", systemImage: "mappin.and.ellipse")
    case .accessoryCircular:
      ZStack {
        AccessoryWidgetBackground()
        Image(systemName: "mappin.and.ellipse").role(WSTokens.Role.heading)
      }
      .accessibilityLabel(words)
    case .accessoryRectangular:
      Text(words)
        .role(WSTokens.Role.labelSm)
        .frame(maxWidth: .infinity, alignment: .leading)
    default:
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        Image(systemName: "mappin.and.ellipse")
          .role(WSTokens.Role.heading)
          .foregroundStyle(ink.tertiary)
          .accessibilityHidden(true)
        Spacer(minLength: 0)
        Text(words)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(ink.secondary)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
  }
}

// MARK: Previews

#Preview("Small", as: .systemSmall) {
  PrayerTimesWidget()
} timeline: {
  PrayerEntry(date: .now, place: .sample)
  PrayerEntry(date: .now, place: nil)
}

#Preview("Medium", as: .systemMedium) {
  PrayerTimesWidget()
} timeline: {
  PrayerEntry(date: .now, place: .sample)
  PrayerEntry(date: .now, place: nil)
}

#Preview("Inline", as: .accessoryInline) {
  PrayerTimesWidget()
} timeline: {
  PrayerEntry(date: .now, place: .sample)
}

#Preview("Rectangular", as: .accessoryRectangular) {
  PrayerTimesWidget()
} timeline: {
  PrayerEntry(date: .now, place: .sample)
  PrayerEntry(date: .now, place: nil)
}

#Preview("Circular", as: .accessoryCircular) {
  PrayerTimesWidget()
} timeline: {
  PrayerEntry(date: .now, place: .sample)
}
