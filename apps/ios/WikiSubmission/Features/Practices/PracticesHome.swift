import MapKit
import SwiftUI
import WSTokens

/// Practices, as the site's area and as Weather holds a city (docs/Rules/ios.md), opening on the
/// backdrop in the amber of a dawn: the next prayer large at the head, the day's five prayers as a
/// card of rows with the live one washed, the next 30 days a sheet away, Now as modules, and
/// the city on Apple's map and the prayers' notifications at the foot, then Any place, the times
/// for a city not kept. Without a city, one action: Choose a city.
struct PracticesHome: View {
  @Environment(Session.self) private var session
  @Environment(\.scenePhase) private var scenePhase
  @State private var choosing = false
  /// How to pray (`PrayerGuideSheet`), which needs no city.
  @State private var guiding = false
  private let store = LocalStore.shared

  var body: some View {
    Group {
      if let place = store.contents.place {
        PrayerTimesView(place: place) { choosing = true }
      } else {
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          EmptyState("Prayer times and fasting are timed for your city.") {
            Button("Choose a city") { choosing = true }.glassAction(size: .small)
          }
          PrayerGuideCard { guiding = true }
        }
        .pageMargins()
        .padding(.top, WSTokens.Space.lg)
        .frame(maxHeight: .infinity, alignment: .top)
        .drawnHead(.dawn, hue: WSTokens.Color.tileAmber)
      }
    }
    .pageBackground()
    .navigationTitle("Practices")
    // Looking at the prayers is when a followed city matters, so it is checked as Practices opens
    // or comes back to the front, whenever the last look was: opening it is the person asking
    // (`PlaceFollower`).
    .task(id: scenePhase == .active) {
      guard scenePhase == .active else { return }
      await PlaceFollower.refresh(session: session, now: true)
    }
    .sheet(isPresented: $choosing) {
      CitySheet { keep($0) }.environment(session)
    }
    .sheet(isPresented: $guiding) { PrayerGuideSheet() }
  }

  /// Keeps the city on the phone and where the backend keeps it; nil forgets it
  /// (`Session.keepPlace`).
  private func keep(_ place: PracticePlace?) {
    session.keepPlace(place)
  }
}

extension PracticePlace: Identifiable {
  var id: String { "\(label)|\(latitude)|\(longitude)|\(timeZone)" }
}

/// A day's prayers at a place, the site's Prayer times view held as Weather holds a city: the next
/// prayer large at the head on the backdrop, with how long until it and a thin bar for how far the
/// present prayer's time has run; today as one card of rows, its header opening the schedule, each
/// prayer with its glyph, those passed in the third ink and the live one washed; Now as modules,
/// each headed by its glyph and name; and at the foot the city on Apple's map with the way to change
/// it, and the prayers' notifications, then Any place (`AnyPlaceSheet`), then the tip for the
/// Prayer times widget until it is on a screen or closed. Fasting opens its month and Prayer
/// direction its compass.
struct PrayerTimesView: View {
  let place: PracticePlace
  /// Change the city.
  let city: () -> Void
  @State private var scheduling = false
  @State private var read = Date.now
  /// How much of the head's line is typed.
  @State private var shown = 0
  /// The Qibla's method picked, for the module's line.
  @AppStorage(Preferences.Key.qiblaMethod) private var qiblaMethod: String?
  /// Whether the way to the Prayer times widget shows beneath the city (`PrayerWidgetTip`).
  @State private var widgetTip = false
  /// The midpoint method's sheet, from its card or the line under the city (`MidpointSheet`).
  @State private var explainingMidpoint = false
  /// The times for any place, from its card (`AnyPlaceSheet`).
  @State private var lookingUp = false
  /// How to pray, from its card (`PrayerGuideSheet`).
  @State private var guiding = false
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.pageMargin) private var margin
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.openURL) private var openURL
  @Environment(Session.self) private var session
  /// Where the phone is, for Use live location beneath the day.
  @State private var locator = Locator()
  private let store = LocalStore.shared

  var body: some View {
    // Keep the scroll view outside the minute timeline so its navigation layout can settle.
    ScrollView {
      TimelineView(.everyMinute) { context in
        let now = context.date
        let zone = TimeZone(identifier: place.timeZone) ?? .current
        if let day = PrayerDay(place: place, now: now) {
          VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
            head(day, now: now)
            // The footnote is the card's caption, not a section: close under it, and the gap
            // below it a step smaller than between sections.
            VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
              dayCard(day, now: now)
              footnote(zone: zone, now: now, sunrise: day.times[.sunrise])
            }
            .padding(.bottom, WSTokens.Space.md - WSTokens.Space.lg)
            direction
            PrayerNotificationsCard()
            standing(PracticesGlance(place: place, now: now))
            // How to pray, after where the practices stand, as the site sets it under the times.
            PrayerGuideCard { guiding = true }
            footCard
            // The community a Submitter gathers with, under the city its times are kept for.
            YourCommunityCard()
            // Above the widget's tip, in its manner: the afternoon at the midpoint, a choice a
            // few prefer (`MidpointCard`).
            MidpointCard(on: store.contents.midpoint) { explainingMidpoint = true }
            anyPlace
            if widgetTip { PrayerWidgetTipView() }
          }
          .padding(.horizontal, margin)
          .padding(.bottom, WSTokens.Space.xl)
          .frame(maxWidth: WSTokens.Screen.reading)
          .frame(maxWidth: .infinity)
          .drawnHead(.dawn, hue: WSTokens.Color.tileAmber)
          .onChange(of: Int(now.timeIntervalSince1970 / 60)) { read = .now }
        } else {
          EmptyState("The times cannot be worked out for \(place.label).").pageMargins().padding(.top, WSTokens.Space.lg).frame(maxHeight: .infinity, alignment: .top)
            .drawnHead(.dawn, hue: WSTokens.Color.tileAmber)
        }
      }
    }
    .scrollIndicators(.hidden)
    .refreshable { read = .now }
    .sheet(isPresented: $scheduling) {
      NavigationStack { ScheduleSheet(place: place) }
        .presentationDetents([.medium, .large])
    }
    .sheet(isPresented: $explainingMidpoint) { MidpointSheet() }
    .sheet(isPresented: $lookingUp) { AnyPlaceSheet().environment(session) }
    .sheet(isPresented: $guiding) { PrayerGuideSheet() }
    .task {
      await PrayerWidgetTip.watch { widgetTip = $0 }
    }
    .onChange(of: scenePhase) { _, phase in
      guard phase == .active else { return }
      Task { await PrayerWidgetTip.look() }
    }
  }

  // MARK: The head

  /// The head, as Explore opens on its greeting: one line typed in once a launch, where the day
  /// stands in the first ink ("It's noon.", or "The sun is up." between sunrise and noon) and what
  /// comes next in the second ("Afternoon in 2h 55m."), then the thin bar from the one to the
  /// other, each end naming its moment over its time. The line keeps the minute as the page does.
  @ViewBuilder
  private func head(_ day: PrayerDay, now: Date) -> some View {
    // What comes next is sunrise while it is dawn (`upcoming`), the next prayer otherwise.
    if let next = day.upcoming ?? day.next {
      let line = Self.line(day, next: next, now: now)
      VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
        TypedText(text: line.text, shown: Self.typedOnce ? line.text.count : shown, lead: line.lead)
          .role(WSTokens.Role.title)
          .foregroundStyle(WSTokens.Color.ink1)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)
          .task {
            guard !Self.typedOnce else { return }
            await TypedText.type(line.text, into: $shown, instantly: reduceMotion)
            Self.typedOnce = true
          }
        if let from = day.current {
          PrayerProgress(from: from, to: next, zone: day.zone, now: now)
        }
      }
      .padding(.top, WSTokens.Space.sm)
    }
  }

  /// The head's line and how much of it leads: where the day stands, then what comes next.
  static func line(_ day: PrayerDay, next: PrayerMoment, now: Date) -> (text: String, lead: Int) {
    let standing = day.standing(next: next, now: now)
    return ("\(standing.lead) \(standing.rest)", standing.lead.count)
  }

  /// Whether the head's line has been typed this launch; after, it stands whole.
  private static var typedOnce = false

  /// A prayer begun within ten minutes, and one due within the hour: times close at hand, in the
  /// danger ink.
  static func justBegan(_ since: TimeInterval) -> Bool { since < 600 }
  static func dueSoon(_ until: TimeInterval) -> Bool { until < 3600 }

  // MARK: The day

  /// Today's prayers as one card, its header opening the next 30 days.
  private func dayCard(_ day: PrayerDay, now: Date) -> some View {
    PrayerDayCard(day: day, now: now) { scheduling = true }
  }

  /// Under the day's card, on two lines: the city a step bolder, and after a kept city chosen by
  /// hand, a pencil to change it and at the trailing end Use live location; while the afternoon
  /// is at the midpoint, a line saying so; then when the times were read, the time and its zone;
  /// and beneath it, the same step apart, when the sun rises, which the card leaves out since it is
  /// no prayer, as the widget lists it.
  private func footnote(zone: TimeZone, now: Date, sunrise: Date?) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(spacing: WSTokens.Space.xs) {
        Text(place.label).role(WSTokens.Role.caption, weight: .medium)
        // A city that follows the phone says so in Settings; one chosen by hand has the ways to
        // change it here.
        if !LocationAccess.shared.following {
            // A pencil alone, at the city's size and close after it: the line is crowded, and the
            // glyph says what a word did. Its tap reaches the line's height.
            // Its target is hitSm tall, but the line stays a caption's height: the target
            // overlaps the gaps above and below rather than widening them.
            Button(action: city) {
              Image(systemName: "pencil")
                .role(WSTokens.Role.caption, weight: .semibold)
                .frame(height: WSTokens.Space.hitSm)
                .padding(.horizontal, WSTokens.Space.xs)
                .contentShape(Rectangle())
            }
            .padding(.vertical, (WSTokens.Space.md - WSTokens.Space.hitSm) / 2)
            .padding(.leading, -WSTokens.Space.xs)
            .accessibilityLabel("Change city")
            .buttonStyle(.plain)
            .foregroundStyle(WSTokens.Color.accent)
            Spacer(minLength: WSTokens.Space.sm)
            Button(action: useLocation) {
              Label {
                Text("Use live location")
              } icon: {
                // The glyph keeps its room while the star turns over it, so the line never moves.
                Image(systemName: "location")
                  .opacity(locator.isLocating ? 0 : 1)
                  .overlay { if locator.isLocating { ThinkingStar(color: nil) } }
              }
            }
            .buttonStyle(.plain)
            .foregroundStyle(WSTokens.Color.accent)
            .disabled(locator.isLocating)
        }
      }
      // As tall with the pencil as without it, so the city line holds its height when it starts
      // following the phone and the ways to change it go.
      .frame(minHeight: WSTokens.Space.md)
      if store.contents.midpoint { MidpointLine { explainingMidpoint = true } }
      Text("\(Clock.at(read, in: zone)) \(Clock.zoneShort(zone, at: now))")
      // The sun's glyph inline before the words, in the line's own ink, and the zone's short name
      // after the time as the line above says it.
      if let sunrise {
        Text("\(Image(systemName: "sun.max")) Sunrise at \(Clock.at(sunrise, in: zone)) \(Clock.zoneShort(zone, at: sunrise))")
      }
    }
    .role(WSTokens.Role.caption)
    .foregroundStyle(WSTokens.Color.ink3)
    .lineLimit(1)
    .padding(.horizontal, WSTokens.Space.xs)
  }

  /// The phone's location as the city, which then follows it (`PlaceFollower`), kept as a city
  /// chosen in the city sheet by location is. Where location was off already, the way to Settings;
  /// a refusal given to iOS's question just now is an answer, and leads nowhere.
  private func useLocation() {
    Task {
      let asked = LocationAccess.shared.status != .notDetermined
      guard let found = await locator.locate() else {
        if asked, locator.problem == .off, let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
        return
      }
      withAnimation(reduceMotion ? nil : .easeInOut(duration: WSTokens.Motion.page)) {
        _ = session.keepPlace(found, follows: true)
      }
    }
  }

  // MARK: Now

  /// Where the practices stand, as Weather's modules: a card each, headed by its glyph and name
  /// in small capitals, its line beneath set large as the head's is, what it is in the first ink
  /// and its turn in the second: Fasting, opening the month for the kept city, and Prayer
  /// direction, the qibla's bearing and the way it points; where the prayers stand is the head's and the day
  /// card's to say.
  @ViewBuilder
  private func standing(_ glance: PracticesGlance) -> some View {
    VStack(spacing: WSTokens.Space.sm) {
      if let fasting = glance.fasting {
        let figure = Image(systemName: "moon.stars.fill").symbolRenderingMode(.hierarchical)
        NavigationLink { FastingView(place: place) } label: {
          module("Fasting", symbol: "moon.stars", lead: fasting.lead, rest: fasting.rest, figure: figure, opens: true)
        }
        .cardLink()
      }
    }
  }

  /// Prayer direction, opening its compass: the bearing large, the way it points in words after
  /// it ("94° East"), and the arrow turned to it at the trailing end.
  /// Above the prayers' notifications for the kept city.
  private var direction: some View {
    let qibla = Qibla.bearing(for: place, method: Qibla.method(stored: qiblaMethod, place: place))
    let arrow = Image(systemName: "location.north.fill").rotationEffect(.degrees(qibla))
    return NavigationLink { QiblaView(place: place) } label: {
      module("Prayer direction", symbol: "location.north.line", lead: "\(Int(qibla))°", rest: Qibla.pointName(qibla), figure: arrow, opens: true)
    }
    .cardLink()
  }

  /// Any place, the last card: the times for a city looked up without keeping it, in a sheet.
  private var anyPlace: some View {
    Button { lookingUp = true } label: {
      module(
        "Any place", symbol: "magnifyingglass",
        lead: String(localized: "Prayer times anywhere"), rest: String(localized: "without keeping it"),
        figure: Image(systemName: "globe"), opens: true
      )
    }
    .cardLink()
  }

  private func module(_ name: LocalizedStringKey, symbol: String, lead: String, rest: String, figure: some View, opens: Bool = false) -> some View {
    let line = "\(lead) \(rest)"
    return VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      HStack(spacing: WSTokens.Space.xs) {
        Image(systemName: symbol)
        Text(name).textCase(.uppercase)
        Spacer(minLength: 0)
        if opens { Image(systemName: "chevron.right") }
      }
      .role(WSTokens.Role.caption, weight: .semibold)
      .foregroundStyle(WSTokens.Color.ink3)
      HStack(alignment: .center, spacing: WSTokens.Space.md) {
        TypedText(text: line, shown: line.count, lead: lead.count)
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
          .monospacedDigit()
          .frame(maxWidth: .infinity, alignment: .leading)
          .fixedSize(horizontal: false, vertical: true)
        figure
          .font(.system(size: WSTokens.Role.numeral.size))
          .foregroundStyle(WSTokens.Color.ink2)
          .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
          .accessibilityHidden(true)
      }
    }
    .padding(WSTokens.Space.md)
    .glassSurface()
    .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .accessibilityElement(children: .combine)
  }

  // MARK: The foot

  /// The kept city on Apple's map. The prayers' notifications stand above Fasting.
  private var footCard: some View {
    CityCard(place: place, change: city, useLocation: useLocation, isLocating: locator.isLocating)
  }
}

/// How far the day stands between the moment it is and the next: a thin track, the part run in
/// the accent (what is live), and at each end the moment's name over its time. The kept city's
/// head and any place's both draw it.
struct PrayerProgress: View {
  let from: PrayerMoment
  let to: PrayerMoment
  let zone: TimeZone
  let now: Date

  var body: some View {
    let whole = max(1, to.at.timeIntervalSince(from.at))
    let run = min(1, max(0, now.timeIntervalSince(from.at) / whole))
    VStack(spacing: WSTokens.Space.xs) {
      GeometryReader { place in
        ZStack(alignment: .leading) {
          Capsule().fill(WSTokens.Color.fill2)
          Capsule().fill(WSTokens.Color.accent).frame(width: max(WSTokens.Space.xs, place.size.width * run))
        }
      }
      .frame(height: WSTokens.Space.xs)
      HStack(alignment: .top) {
        end(from, alignment: .leading)
        Spacer()
        end(to, alignment: .trailing)
      }
    }
    .accessibilityElement(children: .combine)
  }

  /// One end of the bar: the moment's name, its time beneath.
  private func end(_ moment: PrayerMoment, alignment: HorizontalAlignment) -> some View {
    VStack(alignment: alignment, spacing: 0) {
      Text(moment.event.label).role(WSTokens.Role.labelSm).foregroundStyle(WSTokens.Color.ink2)
      Text(Clock.at(moment.at, in: zone)).role(WSTokens.Role.caption).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
    }
  }
}

/// A day's prayers at a place as one card (the kept city's, or any place's): its header, with the
/// way to the next 30 days where there is one, then a row a prayer.
struct PrayerDayCard: View {
  let day: PrayerDay
  let now: Date
  /// Opens the next 30 days; none where the card stands without them.
  var schedule: (() -> Void)?

  var body: some View {
    VStack(spacing: 0) {
      header
        .padding(.horizontal, WSTokens.Space.md)
        .padding(.vertical, WSTokens.Space.sm)
      ForEach(PrayerSchedule.Event.prayers) { event in
        Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline).padding(.leading, WSTokens.Space.md)
        row(event)
      }
    }
    // The live row's wash is cut to the card's shape, so it holds inside the card wherever the
    // card stands: at a corner (dawn or night live) and in a sheet as on the page.
    .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .glassSurface()
  }

  /// Today, named as Weather heads a module, and at the trailing end the next 30 days.
  private var header: some View {
    HStack(spacing: WSTokens.Space.xs) {
      HStack(spacing: WSTokens.Space.xs) {
        Image(systemName: "calendar").foregroundStyle(WSTokens.Color.ink3).accessibilityHidden(true)
        Text("Today").foregroundStyle(WSTokens.Color.ink2).textCase(.uppercase)
      }
      .role(WSTokens.Role.labelSm)
      .accessibilityAddTraits(.isHeader)
      Spacer(minLength: WSTokens.Space.sm)
      if let schedule {
        Button("Schedule", action: schedule)
          .glassAction(size: .small)
          .accessibilityHint("The next 30 days")
      }
    }
  }

  /// A prayer's row: its glyph and name, a pill for how long since it began (live) or until it
  /// (next: upcoming in the success ink, in the danger ink within the hour), and its time. A prayer passed steps back
  /// to the third ink; the live one is washed. The dawn row shows tomorrow's after night.
  private func row(_ event: PrayerSchedule.Event) -> some View {
    let live = day.current?.event == event
    let next = day.next?.event == event
    let at = next && day.nextIsTomorrow ? day.next?.at : day.times[event]
    let passed = !live && !next && (at.map { $0 < now } ?? false)
    let ink = passed ? WSTokens.Color.ink3 : WSTokens.Color.ink1
    let pill: (String, Color, Color)? = {
      if live, let current = day.current {
        let since = now.timeIntervalSince(current.at)
        let fresh = PrayerTimesView.justBegan(since)
        return ("\(Clock.span(since)) ago", fresh ? WSTokens.Color.dangerWash : WSTokens.Color.accentWash, fresh ? WSTokens.Color.danger : WSTokens.Color.accent)
      }
      if next, let coming = day.next {
        let soon = PrayerTimesView.dueSoon(coming.at.timeIntervalSince(now))
        return ("in \(Clock.span(coming.at.timeIntervalSince(now)))", soon ? WSTokens.Color.dangerWash : WSTokens.Color.successWash, soon ? WSTokens.Color.danger : WSTokens.Color.success)
      }
      return nil
    }()
    return HStack(spacing: WSTokens.Space.sm) {
      Image(systemName: event.symbol)
        .symbolRenderingMode(.hierarchical)
        .foregroundStyle(live ? WSTokens.Color.accent : ink)
        .frame(width: WSTokens.Space.lg)
        .accessibilityHidden(true)
      Text(event.label)
        .role(WSTokens.Role.label, weight: live ? .semibold : nil)
        .foregroundStyle(ink)
      if let (words, wash, pillInk) = pill {
        Text(words)
          .role(WSTokens.Role.caption, weight: .semibold)
          .textCase(.uppercase)
          .monospacedDigit()
          .foregroundStyle(pillInk)
          .padding(.horizontal, WSTokens.Space.xs)
          .padding(.vertical, 2)
          .background(wash, in: Capsule())
      }
      Spacer(minLength: WSTokens.Space.sm)
      Text(Clock.at(at, in: day.zone))
        .role(WSTokens.Role.label, weight: live ? .semibold : nil)
        .monospacedDigit()
        .foregroundStyle(live ? WSTokens.Color.accent : ink)
    }
    .padding(.horizontal, WSTokens.Space.md)
    .frame(minHeight: WSTokens.Space.hit + WSTokens.Space.xs)
    // A view, not a color passed as a style: a style background runs on into any safe area the
    // row's edge meets, past the card it belongs to.
    .background { if live { Rectangle().fill(WSTokens.Color.accentWash) } }
    .accessibilityElement(children: .combine)
  }
}

/// Prayer times for any place without keeping it as the city (`AnyPlace` on the site): the field
/// suggests cities as they are typed (`CityMatches`), and before one is found, one quiet line says
/// what the sheet is for. The place found is told as Practices tells the kept city, quieter: its
/// city at the heading role, its region and country beneath, the time there with its zone and how
/// it stands to the reader's own clock, then where its day stands and the bar to what comes next;
/// its day of prayers on its own clock, the afternoon at the midpoint where that is chosen; the
/// prayer direction from there; and at the foot Use as your city as a small glass action (or Your
/// city, where it is already). Share sends the site's address for the place (`?q=`). Nothing is
/// kept unless asked.
struct AnyPlaceSheet: View {
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss
  @Environment(\.pageMargin) private var margin
  @State private var query = ""
  @State private var searching = false
  @State private var suggestions = CitySuggestions()
  @State private var place: PracticePlace?
  /// The Qibla's method picked, for the place's prayer direction.
  @AppStorage(Preferences.Key.qiblaMethod) private var qiblaMethod: String?
  private let store = LocalStore.shared

  var body: some View {
    NavigationStack {
      Group {
        if let place, query.isEmpty {
          shown(place)
        } else if query.isEmpty {
          EmptyState("Prayer times for any city, without changing yours.")
            .pageMargins()
            .padding(.top, WSTokens.Space.md)
            .frame(maxHeight: .infinity, alignment: .top)
            .pageBackground()
        } else {
          CityMatches(suggestions: suggestions, query: query) { found in
            query = ""
            searching = false
            place = found
          }
        }
      }
      .appSearchable(text: $query, isPresented: $searching, placement: .navigationBarDrawer(displayMode: .always), prompt: "City")
      .onChange(of: query) { _, text in suggestions.search(text) }
      // The field takes the keyboard once the sheet has settled; asked for as it is built, it
      // showed without one.
      .task { await AppSearch.activate($searching) }
      .navigationTitle("Any place")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
        if let place, query.isEmpty {
          ToolbarItem(placement: .topBarTrailing) {
            ShareLink(item: Self.link(place), subject: Text(place.label))
          }
        }
      }
    }
  }

  /// The place's head, its day of prayers, its prayer direction, then Your city or the way to
  /// keep it.
  private func shown(_ place: PracticePlace) -> some View {
    // The minute's timeline stands inside the scroll, never around it, as in Practices.
    ScrollView {
      TimelineView(.everyMinute) { context in
        let now = context.date
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          if let day = PrayerDay(place: place, now: now) {
            head(place, day: day, now: now)
            VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
              PrayerDayCard(day: day, now: now)
              direction(place)
            }
          } else {
            names(place)
            EmptyState("The times cannot be worked out for \(place.label).")
          }
          foot(place)
        }
        .padding(.horizontal, margin)
        .padding(.vertical, WSTokens.Space.md)
        .frame(maxWidth: WSTokens.Screen.reading)
        .frame(maxWidth: .infinity)
      }
    }
    .scrollIndicators(.hidden)
    .scrollDismissesKeyboard(.immediately)
    .pageBackground()
  }

  /// The city, the time there and how it stands to the reader's, then where its day stands as
  /// Practices' head says it ("It's noon. Afternoon in 2h 55m."), and the bar to what comes next.
  private func head(_ place: PracticePlace, day: PrayerDay, now: Date) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        names(place)
        Text(clock(place, zone: day.zone, now: now))
          .role(WSTokens.Role.subhead)
          .monospacedDigit()
          .foregroundStyle(WSTokens.Color.ink3)
      }
      if let next = day.upcoming ?? day.next {
        let line = PrayerTimesView.line(day, next: next, now: now)
        TypedText(text: line.text, shown: line.text.count, lead: line.lead)
          .role(WSTokens.Role.body)
          .foregroundStyle(WSTokens.Color.ink1)
          .fixedSize(horizontal: false, vertical: true)
        if let from = day.current {
          PrayerProgress(from: from, to: next, zone: day.zone, now: now)
        }
      }
    }
  }

  /// The city at the heading role, its region and country beneath in the second ink.
  private func names(_ place: PracticePlace) -> some View {
    let parts = Self.names(place.label)
    return VStack(alignment: .leading, spacing: 2) {
      Text(parts.city)
        .role(WSTokens.Role.heading)
        .foregroundStyle(WSTokens.Color.ink1)
        .accessibilityAddTraits(.isHeader)
      if let region = parts.region {
        Text(region).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
      }
    }
  }

  /// "11:11 AM, Mountain Time · 2 hours behind you", against the reader's kept city, else the
  /// phone's zone. The reader's own city says only its time and zone.
  private func clock(_ place: PracticePlace, zone: TimeZone, now: Date) -> String {
    let time = "\(Clock.at(now, in: zone)), \(Self.zoneName(zone, at: now))"
    if store.contents.place == place { return time }
    let yours = store.contents.place.flatMap { TimeZone(identifier: $0.timeZone) } ?? .current
    return "\(time) · \(Self.relation(zone, to: yours, at: now))"
  }

  /// The prayer direction from the place, as the Prayer direction card says it, by the method
  /// the reader picked: it differs by place, so it stands under the place's day.
  private func direction(_ place: PracticePlace) -> some View {
    let qibla = Qibla.bearing(for: place, method: Qibla.method(stored: qiblaMethod, place: place))
    return HStack(spacing: WSTokens.Space.xs) {
      Image(systemName: "location.north.fill")
        .rotationEffect(.degrees(qibla))
        .foregroundStyle(WSTokens.Color.ink3)
        .accessibilityHidden(true)
      Text("Prayer direction").foregroundStyle(WSTokens.Color.ink2)
      Spacer(minLength: WSTokens.Space.sm)
      Text(Qibla.direction(qibla)).monospacedDigit().foregroundStyle(WSTokens.Color.ink1)
    }
    .role(WSTokens.Role.subhead)
    .padding(.horizontal, WSTokens.Space.xs)
    .accessibilityElement(children: .combine)
  }

  /// At the foot, quiet: Your city where the place is already the reader's, else the way to keep
  /// it as a small glass action.
  @ViewBuilder
  private func foot(_ place: PracticePlace) -> some View {
    Group {
      if store.contents.place == place {
        HStack(spacing: WSTokens.Space.xs) {
          Image(systemName: "mappin")
          Text("Your city").textCase(.uppercase)
        }
        .role(WSTokens.Role.caption, weight: .semibold)
        .foregroundStyle(WSTokens.Color.ink3)
      } else {
        Button("Use as your city", systemImage: "mappin") { keep(place) }
          .glassAction(size: .small)
      }
    }
    .frame(maxWidth: .infinity)
  }

  /// Keeps the place as the city, chosen by name, so it does not follow the phone
  /// (`Session.keepPlace`).
  private func keep(_ place: PracticePlace) {
    session.keepPlace(place, follows: false)
  }

  /// A place's label as the city and what follows it: "Denver" and "CO, United States".
  static func names(_ label: String) -> (city: String, region: String?) {
    guard let comma = label.range(of: ", ") else { return (label, nil) }
    let region = String(label[comma.upperBound...]).trimmingCharacters(in: .whitespaces)
    return (String(label[..<comma.lowerBound]), region.isEmpty ? nil : region)
  }

  /// The zone as people name it: "Mountain Time", else its long name now.
  static func zoneName(_ zone: TimeZone, at date: Date) -> String {
    zone.localizedName(for: .generic, locale: .current) ?? Clock.zoneName(zone, at: date)
  }

  /// How a zone stands to the reader's now: "Same time as you", "2 hours behind you", "5h 30m
  /// ahead of you".
  static func relation(_ zone: TimeZone, to yours: TimeZone, at date: Date) -> String {
    let minutes = (zone.secondsFromGMT(for: date) - yours.secondsFromGMT(for: date)) / 60
    guard minutes != 0 else { return String(localized: "Same time as you") }
    let hours = abs(minutes) / 60
    let rest = abs(minutes) % 60
    let span: String
    if rest > 0 {
      span = hours > 0 ? "\(hours)h \(rest)m" : "\(rest)m"
    } else {
      span = hours == 1 ? String(localized: "1 hour") : String(localized: "\(hours) hours")
    }
    return minutes > 0 ? String(localized: "\(span) ahead of you") : String(localized: "\(span) behind you")
  }

  /// The site's page for the place, as its Any place sheet keeps the look-up in the address.
  static func link(_ place: PracticePlace) -> URL {
    AppConfig.siteURL.appending(path: "practices/prayer-times").appending(queryItems: [URLQueryItem(name: "q", value: place.label)])
  }
}

/// A signed-in Submitter's community under their city, set as the city's card is: its picture
/// above, then its name, when it gathers and Change. Without one, the empty state the Communities
/// room shows, with the way to choose. Anyone else, signed out or of another faith, sees nothing.
private struct YourCommunityCard: View {
  @Environment(Session.self) private var session
  @Environment(Router.self) private var router
  @State private var communities: [Community] = []
  @State private var arrival = Arrival()
  @State private var choosing = false

  private var isSubmitter: Bool { session.user != nil && session.profile?.religion == "submitter" }

  var body: some View {
    if isSubmitter {
      // A stack of its own rather than a group, so the read below runs while it shows nothing:
      // a group's modifiers go to its children, and before the read it has none.
      VStack(spacing: 0) {
        if let id = session.profile?.communityID {
          // Nothing until the communities are read, so a kept one never flashes as none.
          if let mine = communities.first(where: { $0.id == id }) {
            card(mine).arrives()
          }
        } else {
          EmptyState(CommunityWords.empty) {
            Button(CommunityWords.choose) { choosing = true }.glassAction(size: .small)
          }
          .arrives()
        }
      }
      .arrival(arrival)
      .sheet(isPresented: $choosing) {
        CommunityStep(done: { choosing = false }, greets: false)
          .environment(session)
          .pageBackground()
      }
      .task(id: session.profile?.communityID) { await load() }
      .onReceive(NotificationCenter.default.publisher(for: Packs.changed)) { note in
        if note.object as? String == "communities" { Task { await load() } }
      }
    }
  }

  /// As the city's card above it: the community's picture where the city's map stands (a still
  /// map of where it gathers where it has none), then "Your community" with its city and where it
  /// is, as the site's card has them, Change at the trailing end. The picture and the words open
  /// its page, where its gatherings are.
  private func card(_ community: Community) -> some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    let open = { router.show(.community(community.id)) }
    return VStack(spacing: 0) {
      Button(action: open) { picture(community) }
        .cardLink()
        .accessibilityLabel("Picture of \(community.city)")
        .accessibilityHint(Text("Opens your community"))
      HStack(alignment: .top, spacing: WSTokens.Space.sm) {
        Button(action: open) {
          VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: WSTokens.Space.xs) {
              Image(systemName: "person.3")
              Text("Your community").textCase(.uppercase)
            }
            .role(WSTokens.Role.caption, weight: .semibold)
            .foregroundStyle(WSTokens.Color.ink3)
            Text(community.city).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
            Text(community.place).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .contentShape(Rectangle())
        }
        .cardLink()
        .accessibilityElement(children: .combine)
        .accessibilityHint(Text("Opens your community"))
        Button("Change") { choosing = true }.glassAction(size: .small)
      }
      .padding(WSTokens.Space.md)
    }
    .clipShape(shape)
    .glassSurface()
  }

  /// The community's picture at the city map's height; without one, a still map of where it
  /// gathers, as the city's card stands; without a place either, the plain fill.
  @ViewBuilder
  private func picture(_ community: Community) -> some View {
    let height = WSTokens.Space.xl * 4
    if let url = community.picture {
      Color.clear
        .frame(height: height)
        .frame(maxWidth: .infinity)
        .background(WSTokens.Color.fill)
        .overlay {
          RemoteImage(url: url, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
            if let image = phase.image {
              image.resizable().scaledToFill().transition(.opacity)
            } else {
              Color.clear
            }
          }
        }
        .clipped()
    } else if let at = community.coordinate {
      Map(initialPosition: .region(MKCoordinateRegion(center: at, latitudinalMeters: 4_000, longitudinalMeters: 4_000)), interactionModes: []) {
        Marker(community.meetup?.locations?.title ?? community.city, systemImage: "person.3", coordinate: at).tint(WSTokens.Color.accent)
      }
      .mapStyle(.standard(pointsOfInterest: .excludingAll))
      .frame(height: height)
      // Still, and the tap taken by a clear layer over it for the button it stands in, since a
      // map takes no tap and one let through it would reach nothing.
      .allowsHitTesting(false)
      .overlay { Color.clear.contentShape(Rectangle()) }
    } else {
      WSTokens.Color.fill.frame(height: height)
    }
  }

  private func load() async {
    guard let loaded = try? await Community.published(), !Task.isCancelled else { return }
    arrival = Arrival()
    communities = loaded
  }
}

/// The kept city's name and Change beneath Apple's map, with its pin in the accent;
/// where the city came from the phone's location, a footnote says when that was last taken.
private struct CityCard: View {
  let place: PracticePlace
  let change: () -> Void
  let useLocation: () -> Void
  let isLocating: Bool
  private let store = LocalStore.shared
  /// Where the map stands; the city until moved by hand.
  @State private var position: MapCameraPosition = .automatic
  @State private var moved = false

  private var pin: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: place.latitude, longitude: place.longitude) }
  /// The city as the map opens on it.
  private var home: MKCoordinateRegion { MKCoordinateRegion(center: pin, latitudinalMeters: 40_000, longitudinalMeters: 40_000) }

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    // The footnote stands off the card as the day card's footnote does.
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      VStack(spacing: 0) {
        Map(position: $position, interactionModes: [.pan, .zoom, .rotate]) {
          Marker(place.label, systemImage: "mappin", coordinate: pin).tint(WSTokens.Color.accent)
        }
        .mapStyle(.standard(pointsOfInterest: .excludingAll))
        // Moved off the city by hand (or by a scroll that caught the map), it says so with the
        // way back, as Maps offers its own.
        .onMapCameraChange(frequency: .onEnd) { context in
          let off = MKMapPoint(context.region.center).distance(to: MKMapPoint(pin))
          moved = off > 1_000 || abs(context.region.span.latitudeDelta - home.span.latitudeDelta) > home.span.latitudeDelta * 0.25
        }
        .overlay(alignment: .bottomTrailing) {
          if moved {
            Button("Back to \(place.label)", systemImage: "location.fill") {
              withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { position = .region(home) }
            }
            .labelStyle(.iconOnly)
            .floatingControl(round: true)
            .padding(WSTokens.Space.sm)
          }
        }
        .onAppear { position = .region(home) }
        .frame(height: WSTokens.Space.xl * 4)
        .id(place.id)
        .accessibilityLabel("Map of \(place.label)")
        HStack(alignment: .top, spacing: WSTokens.Space.sm) {
          VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: WSTokens.Space.xs) {
              Image(systemName: "mappin")
              Text("Your city").textCase(.uppercase)
            }
            .role(WSTokens.Role.caption, weight: .semibold)
            .foregroundStyle(WSTokens.Color.ink3)
            Text(place.label).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          Button("Change", action: change).glassAction(size: .small)
        }
        .padding(WSTokens.Space.md)
      }
      .clipShape(shape)
      .glassSurface()
      if LocationAccess.shared.following {
        Text(footnote)
          .role(WSTokens.Role.caption)
          .foregroundStyle(WSTokens.Color.ink3)
          .padding(.horizontal, WSTokens.Space.xs)
      } else {
        Text(store.contents.followsLocation
          ? "Live location is off. Update anytime you move or [use live location](practices:use-location)."
          : "Manually set. Update anytime you move or [use live location](practices:use-location).")
          .role(WSTokens.Role.caption)
          .foregroundStyle(WSTokens.Color.ink2)
          .linkInk()
          .padding(.horizontal, WSTokens.Space.xs)
          .environment(\.openURL, OpenURLAction { _ in
            if !isLocating { useLocation() }
            return .handled
          })
      }
    }
  }

  private var footnote: String {
    guard let at = store.contents.locatedAt else { return String(localized: "Follows your location.") }
    return String(localized: "From your location, \(locatedPhrase(at)).")
  }
}

/// The prayers' notifications for the kept city, read from `Notifications` itself, so a change
/// made in Settings (a pause, the switch, the lead) shows here at once and one made here shows
/// there. Headed as the day card is, then three states, each saying what it is and holding the one
/// thing to do: while iOS does not allow notifications, the way to allow them; while everything is
/// paused, that, with Resume; else the prayers' own switch, and while it is on, a button with how
/// long before that opens the choices. The whole card, its chevron at the head as Prayer
/// direction's, opens Settings on its notifications, where the other groups and the emails stay.
private struct PrayerNotificationsCard: View {
  @Environment(Session.self) private var session
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @State private var managing = false
  /// The lead's choices, raised from its button.
  @State private var choosingLead = false
  private let notifications = Notifications.shared
  private var allowed: Bool { notifications.allowed }

  private var on: Bool { notifications.choices[.prayer] ?? true }

  var body: some View {
    card.sheet(isPresented: $managing) {
      NavigationStack { SettingsView(opensOn: .notifications) }
        .environment(session)
        .environment(player)
        .environment(router)
    }
  }

  private var card: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      header
      if !allowed {
        title("Prayer notifications", symbol: "bell.slash")
        Text("Notifications are off for WikiSubmission.").role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
        Button("Allow notifications", systemImage: "bell.badge") {
          Task { await notifications.allow() }
        }
        .glassAction(size: .small)
      } else if notifications.paused {
        // Paused for everything: said plainly, with the way back here rather than in Settings.
        title("All notifications are paused", symbol: "bell.slash")
        Button("Resume", systemImage: "bell") {
          notifications.paused = false
          Task { await notifications.set(paused: false) }
        }
        .glassAction(size: .small)
      } else {
        Toggle(isOn: Binding(get: { on }, set: { value in
          var choices = notifications.choices
          choices[.prayer] = value
          notifications.choices = choices
          Task { await notifications.choose(choices, changed: [.prayer]) }
        })) {
          title("Prayer notifications", symbol: NotifyGroup.prayer.symbol)
        }
        if on {
          // How long before, as the card's other buttons are drawn, naming it and opening the
          // choices in the system's sheet: a menu stands bare of its glass on iOS 26. The sheet
          // hangs inside the button's ink, so its choices read in ink rather than the accent.
          Button { choosingLead = true } label: {
            Label(Self.short(notifications.lead), systemImage: "clock")
          }
          .confirmationDialog("Remind me", isPresented: $choosingLead, titleVisibility: .visible) {
            ForEach(Notifications.leads, id: \.self) { minutes in
              Button(Self.lead(minutes)) {
                notifications.lead = minutes
                Task { await notifications.set(lead: minutes) }
              }
            }
          }
          .glassAction(size: .small)
          .accessibilityLabel("Remind me, \(Self.lead(notifications.lead))")
          .transition(.opacity)
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(WSTokens.Space.md)
    .glassSurface()
    // The card opens every notification in Settings; the switch and the menu inside keep their taps.
    .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .onTapGesture { managing = true }
    .accessibilityAction(named: "Manage notifications") { managing = true }
    .animation(.easeInOut(duration: WSTokens.Motion.fast), value: on)
    .animation(.easeInOut(duration: WSTokens.Motion.fast), value: notifications.paused)
    .task { await read() }
  }

  /// Notifications, headed as Prayer direction is, with the chevron that says the card opens.
  private var header: some View {
    HStack(spacing: WSTokens.Space.xs) {
      Image(systemName: "bell").accessibilityHidden(true)
      Text("Notifications").textCase(.uppercase)
      Spacer(minLength: 0)
      Image(systemName: "chevron.right").accessibilityHidden(true)
    }
    .role(WSTokens.Role.caption, weight: .semibold)
    .foregroundStyle(WSTokens.Color.ink3)
    .accessibilityAddTraits(.isHeader)
  }

  /// The card's one title: the bell with the state's words.
  private func title(_ text: LocalizedStringKey, symbol: String) -> some View {
    Label {
      Text(text).role(WSTokens.Role.body, weight: .semibold).foregroundStyle(WSTokens.Color.ink1)
    } icon: {
      Image(systemName: symbol).foregroundStyle(WSTokens.Color.ink2)
    }
  }

  private static func lead(_ minutes: Int) -> String {
    minutes == 0 ? String(localized: "At the time") : String(localized: "\(minutes) minutes before")
  }

  /// The lead as the button says it, short: "10 min before", "At the time".
  private static func short(_ minutes: Int) -> String {
    minutes == 0 ? String(localized: "At the time") : String(localized: "\(minutes) min before")
  }

  /// The account's choices and what iOS allows, as the card appears; they land in `Notifications`,
  /// which the card reads.
  private func read() async {
    if session.user != nil {
      _ = await notifications.readAccount()
    }
    await notifications.refreshStatus()
  }
}

#Preview { NavigationStack { PracticesHome() }.previewEnvironment() }
