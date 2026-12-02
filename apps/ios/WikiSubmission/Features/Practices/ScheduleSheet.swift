import SwiftUI
import WSTokens

/// The next 30 days of prayers at a place, from today, as the old app's schedule held them: a row
/// a day in a grouped list, as Fasting lists its month, the day named over its six times in a grid
/// of three, today washed with its name in the accent. The days are worked out once as the sheet
/// opens, by the day card's own `PrayerDay`, so the times agree with it to the minute.
struct ScheduleSheet: View {
  let place: PracticePlace
  /// The days, once worked out; empty where the place's clock cannot be read.
  @State private var days: [Day]?
  @Environment(\.dismiss) private var dismiss

  static let length = 30

  var body: some View {
    Group {
      if let days, !days.isEmpty {
        List {
          Section {
            ForEach(days) { day in
              DayRow(day: day).listRowBackground(day.today ? WSTokens.Color.accentWash : WSTokens.Color.panel)
            }
          } footer: {
            Text("Times are on \(place.label)'s clock, \(Self.zoneName(days[0].zone)).")
          }
        }
        .listStyle(.insetGrouped)
        .groupedBackground()
      } else if days != nil {
        EmptyState("The times cannot be worked out for \(place.label).")
          .pageMargins().padding(.top, WSTokens.Space.lg).frame(maxHeight: .infinity, alignment: .top)
          .pageBackground()
      } else {
        Color.clear.pageBackground()
      }
    }
    .navigationTitle("Schedule")
    .sheetSubtitle(place.label)
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
    }
    .task { if days == nil { days = Self.days(place, now: .now) } }
  }

  /// One day of the schedule: its calendar day, how it is named, and its six times.
  struct Day: Identifiable {
    let id: String
    let name: String
    let date: String
    let today: Bool
    let times: [PrayerSchedule.Event: Date]
    let zone: TimeZone
  }

  /// The days from today on the place's clock, worked out as the day card works out today.
  static func days(_ place: PracticePlace, now: Date) -> [Day] {
    guard let zone = TimeZone(identifier: place.timeZone) else { return [] }
    let today = CalendarDay.at(now, in: zone)
    return (0..<length).compactMap { offset in
      let id = CalendarDay.adding(offset, to: today)
      guard let day = PrayerDay(place: place, now: now, on: id) else { return nil }
      let name = switch offset {
      case 0: String(localized: "Today")
      case 1: String(localized: "Tomorrow")
      default: CalendarDay.noon(id).formatted(Date.FormatStyle(timeZone: utc).weekday(.wide))
      }
      let date = CalendarDay.noon(id).formatted(Date.FormatStyle(timeZone: utc).month(.wide).day())
      return Day(id: id, name: name, date: date, today: day.today, times: day.times, zone: zone)
    }
  }

  private static let utc = TimeZone(identifier: "UTC")!

  /// The zone's name for the whole month, "Pacific Time", since a change of clocks may fall within it.
  static func zoneName(_ zone: TimeZone) -> String {
    zone.localizedName(for: .generic, locale: .current) ?? zone.identifier
  }
}

/// A day of the schedule: its name and date on one line, then its six times, each its name small
/// in the third ink over its time. Three to a row while the times fit the width, two, then one as
/// the type grows, so nothing clips. VoiceOver reads the day as one element.
private struct DayRow: View {
  let day: ScheduleSheet.Day

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
        Text(day.name)
          .role(WSTokens.Role.label, weight: .semibold)
          .foregroundStyle(day.today ? WSTokens.Color.accent : WSTokens.Color.ink1)
        Spacer(minLength: 0)
        Text(day.date)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
      }
      ViewThatFits(in: .horizontal) {
        times(columns: 3)
        times(columns: 2)
        times(columns: 1)
      }
    }
    .padding(.vertical, WSTokens.Space.xs)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spoken)
  }

  private func times(columns: Int) -> some View {
    let events = PrayerSchedule.Event.allCases
    let rows = stride(from: 0, to: events.count, by: columns).map { Array(events[$0..<min($0 + columns, events.count)]) }
    return Grid(alignment: .leading, horizontalSpacing: WSTokens.Space.md, verticalSpacing: WSTokens.Space.sm) {
      ForEach(rows, id: \.self) { row in
        GridRow {
          ForEach(row) { event in
            VStack(alignment: .leading, spacing: 2) {
              Text(event.label)
                .role(WSTokens.Role.caption)
                .foregroundStyle(WSTokens.Color.ink3)
              Text(Clock.at(day.times[event], in: day.zone))
                .role(WSTokens.Role.subhead)
                .monospacedDigit()
                .foregroundStyle(WSTokens.Color.ink1)
            }
            .fixedSize()
            .frame(maxWidth: .infinity, alignment: .leading)
          }
        }
      }
    }
  }

  /// "Today, October 17. Dawn, 5:52 AM. Sunrise, 7:05 AM." and on through the night.
  private var spoken: String {
    let times = PrayerSchedule.Event.allCases.map { "\($0.label), \(Clock.at(day.times[$0], in: day.zone))" }
    return (["\(day.name), \(day.date)"] + times).joined(separator: ". ") + "."
  }
}

#Preview {
  NavigationStack {
    ScheduleSheet(place: PracticePlace(label: "Thousand Oaks, CA", latitude: 34.17, longitude: -118.84, timeZone: "America/Los_Angeles"))
  }
  .previewEnvironment()
}
