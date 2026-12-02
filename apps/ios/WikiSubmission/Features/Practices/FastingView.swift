import SwiftUI
import WSTokens

/// The month of fasting at the city, the one under way or the next, as the site's Fasting view:
/// where today stands at its head, the month's facts, and every day from dawn to sunset with
/// today marked. The word is Fasting, never Ramadan.
struct FastingView: View {
  let place: PracticePlace
  /// The minute, moved on at each minute's turn (`onMinute`): the list stands outside any
  /// `TimelineView`.
  @State private var now = Date.now

  var body: some View {
    Group {
      let zone = TimeZone(identifier: place.timeZone) ?? .current
      if let month = FastingMonth.current(place, now: now) {
        let standing = month.standing(in: zone, now: now)
        let today = CalendarDay.at(now, in: zone)
        List {
          Section {
            VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
              Text(Self.title(standing, first: month.first)).role(WSTokens.Role.title).foregroundStyle(WSTokens.Color.ink1)
              if let line = Self.line(standing, zone: zone, now: now) {
                Text(line).role(WSTokens.Role.body).foregroundStyle(WSTokens.Color.ink2)
              }
            }
            .padding(.vertical, WSTokens.Space.xs)
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets())
          }
          Section {
            LabeledContent("First fast", value: CalendarDay.label(month.first, year: true))
            LabeledContent("Last fast", value: CalendarDay.label(month.last, year: true))
            LabeledContent("Night of Destiny", value: "\(CalendarDay.label(month.nightOfDestiny, year: true)), from sunset")
          }
          Section {
            ForEach(Array(month.days.enumerated()), id: \.element.id) { index, day in
              HStack(spacing: WSTokens.Space.md) {
                Text("\(index + 1)")
                  .role(WSTokens.Role.subhead).monospacedDigit()
                  .foregroundStyle(WSTokens.Color.ink3)
                  .frame(minWidth: WSTokens.Space.lg, alignment: .leading)
                Text(CalendarDay.label(day.date, short: true))
                  .role(WSTokens.Role.label, weight: day.date == today ? .semibold : nil)
                  .foregroundStyle(day.date == today ? WSTokens.Color.accent : WSTokens.Color.ink1)
                Spacer(minLength: WSTokens.Space.sm)
                VStack(alignment: .trailing, spacing: 2) {
                  Text("\(Clock.at(day.dawn, in: zone)) to \(Clock.at(day.sunset, in: zone))")
                    .role(WSTokens.Role.subhead).monospacedDigit().foregroundStyle(WSTokens.Color.ink1)
                  Text(day.length ?? String(localized: "Unavailable"))
                    .role(WSTokens.Role.caption).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
                }
              }
              .listRowBackground(day.date == today ? WSTokens.Color.accentWash : WSTokens.Color.panel)
              .accessibilityElement(children: .combine)
            }
          } header: {
            Text("Each day")
          } footer: {
            Text("The fast holds from dawn to sunset. The month begins and ends with the new moon, measured against the city's sunset. Times are on \(place.label)'s clock, \(Clock.zoneName(zone, at: now)).")
          }
        }
        .listStyle(.insetGrouped)
        // The head sits close under the bar, as a page's title does, not a section's gap down.
        .contentMargins(.top, WSTokens.Space.xs, for: .scrollContent)
        .groupedBackground()
      } else {
        EmptyState("The month of fasting cannot be worked out for this city's dates.")
          .pageMargins().padding(.top, WSTokens.Space.lg).frame(maxHeight: .infinity, alignment: .top)
          .pageBackground()
      }
    }
    .onMinute { now = $0 }
    .navigationTitle("Fasting")
    .navigationBarTitleDisplayMode(.inline)
  }

  /// The month's standing as a title; a wait past a month in months and days (`CalendarDay.span`).
  static func title(_ standing: FastingMonth.Standing, first: String) -> String {
    switch standing {
    case .before(let days):
      days == 1
        ? String(localized: "Fasting begins tomorrow")
        : String(localized: "Fasting begins in \(CalendarDay.span(CalendarDay.adding(-days, to: first), first))")
    case .fasting(let day, let of, _, _), .broken(let day, let of, _): String(localized: "Day \(day) of \(of)")
    }
  }

  static func line(_ standing: FastingMonth.Standing, zone: TimeZone, now: Date) -> String? {
    switch standing {
    case .before: nil
    case .fasting(_, _, let today, let beforeDawn):
      if beforeDawn, let dawn = today.dawn {
        String(localized: "The fast begins at dawn, \(Clock.at(dawn, in: zone)), in \(Clock.span(dawn.timeIntervalSince(now))).")
      } else if let sunset = today.sunset {
        String(localized: "The fast breaks at sunset, \(Clock.at(sunset, in: zone)), in \(Clock.span(sunset.timeIntervalSince(now))).")
      } else {
        String(localized: "The fast holds until sunset.")
      }
    case .broken(_, _, let tomorrow):
      if let dawn = tomorrow?.dawn {
        String(localized: "Today's fast is complete. Tomorrow's begins at dawn, \(Clock.at(dawn, in: zone)).")
      } else {
        String(localized: "The last fast is complete.")
      }
    }
  }
}
