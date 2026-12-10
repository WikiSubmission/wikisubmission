import Combine
import Observation
import SwiftUI
import UIKit
import WSTokens

/// What the Daily reading holds: the days read, which dates a read has covered, and why the last
/// read of the days in view failed. A day held stays while it is read again, so a read that fails
/// never empties what was shown.
@MainActor @Observable
final class DailyModel {
  /// The days read, by date; a date read with no day written for it is absent.
  private(set) var days: [String: QuranDay] = [:]
  /// The dates a read has covered, so a date with no day says so only once it was asked for.
  private var asked: Set<String> = []
  /// The dates read whole, with their studies and cards.
  private var readWhole: Set<String> = []
  /// Why the last read of the days in view failed; none once one comes back.
  private(set) var failure: String?
  /// Dates whose read is under way, so a tile scrolled into view asks for its day once.
  private var reading: Set<String> = []

  /// The strip's days around the day chosen, whole, and today and tomorrow apart, so a link to a
  /// day long past reads only the days it shows and today's card is never left behind.
  func load(around chosen: String) async {
    let strip = DailyCalendar.strip(around: chosen)
    let today = DailyCalendar.today
    async let shown = read(from: strip.first ?? today, to: strip.last ?? today, whole: true)
    async let latest = read(from: today, to: DailyCalendar.adding(1, to: today), whole: true)
    let failures = await [shown, latest].compactMap { $0 }
    guard !Task.isCancelled else { return }
    failure = failures.first
  }

  /// A day chosen: the strip around it, whole, where it is not read whole already.
  func choose(_ day: String) async {
    let strip = DailyCalendar.strip(around: day)
    guard let first = strip.first, let last = strip.last, !strip.allSatisfy({ readWhole.contains($0) }) else { return }
    let failed = await read(from: first, to: last, whole: true)
    guard !Task.isCancelled else { return }
    failure = failed
  }

  /// A month's days, for the month's sheet; why the read failed, none where it came back.
  func month(_ start: String) async -> String? {
    let all = DailyCalendar.days(inMonthOf: start)
    guard let first = all.first, let last = all.last else { return nil }
    return await read(from: first, to: last, whole: false)
  }

  /// The strip scrolled back to a date not yet read: the fortnight ending at it, covers only, as
  /// the month's sheet reads them. A read that fails leaves the tiles plain, asked again when they
  /// next come into view.
  func reveal(_ date: String) async {
    guard !asked.contains(date), !reading.contains(date) else { return }
    let span = DailyCalendar.span(DailyCalendar.adding(-13, to: date), date)
    reading.formUnion(span)
    defer { reading.subtract(span) }
    _ = await read(from: span.first ?? date, to: date, whole: false)
  }

  /// Whether a read has covered the date, so its absence from `days` means none is written.
  func isAsked(_ date: String) -> Bool { asked.contains(date) }

  /// The days from one date to another; why the read failed, none where it came back.
  private func read(from: String, to: String, whole: Bool) async -> String? {
    let read: [QuranDay]
    do {
      read = try await DailyAPI.days(from: from, to: to, whole: whole)
    } catch {
      return error.loadMessage
    }
    let span = DailyCalendar.span(from, to)
    let found = Set(read.map(\.date))
    var next = days
    // A date read again with no day has none now.
    for date in span where !found.contains(date) { next[date] = nil }
    for day in read {
      // A day read whole keeps its study and cards when the calendar reads it again without.
      if !whole, readWhole.contains(day.date), next[day.date] != nil { continue }
      next[day.date] = day
    }
    days = next
    asked.formUnion(span)
    if whole { readWhole.formUnion(span) }
    return nil
  }
}

/// The Daily reading (`/quran/daily`): one day for everyone. The calendar leads, a strip of the
/// suras' covers seven at a time (the five days before today, today and tomorrow, scrolled back
/// for the days before; Month to open any in a sheet), each with its date, a day to come locked. Beneath it the day chosen as its cover card,
/// with Cards and Learn. A read that fails says so with Try again; a phone left open moves on to
/// the new day at midnight or on coming back.
struct DailyView: View {
  var day: String?
  @Environment(Session.self) private var session
  @Environment(Router.self) private var router
  @Environment(Player.self) private var player
  @Environment(\.scenePhase) private var scenePhase
  @State private var model = DailyModel()
  @State private var chosen: String
  @State private var monthOpen = false
  /// The first day the strip shows, at its leading edge, which a day picked from the month moves.
  @State private var stripStart: String?
  @State private var studying: QuranDay?
  /// Cards pressed in the study, which opens the deck once the sheet is down.
  @State private var cardsAfterStudy: QuranDay?
  /// The day the phone's calendar says it is, so a phone left open overnight moves on.
  @State private var today = DailyCalendar.today
  private let catalog = Catalog.shared

  init(day: String? = nil) {
    self.day = day
    let today = DailyCalendar.today
    let chosen = day.map { min($0, DailyCalendar.adding(1, to: today)) } ?? today
    _chosen = State(initialValue: chosen)
    _stripStart = State(initialValue: DailyCalendar.strip(around: chosen).first)
  }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
        calendar
        chosenDay
      }
      .pageMargins()
      .padding(.top, WSTokens.Space.sm)
      .padding(.bottom, WSTokens.Space.xl)
    }
    .pageBackground()
    .navigationTitle("Daily reading")
    .navigationBarTitleDisplayMode(.large)
    .sheetSubtitle(DailyCalendar.long(chosen))
    .refreshable { await model.load(around: chosen) }
    .task(id: today) {
      await catalog.load()
      await model.load(around: chosen)
    }
    .onChange(of: chosen) { _, now in Task { await model.choose(now) } }
    .onChange(of: scenePhase) { _, now in
      if now == .active { moveOn() }
    }
    // The system's word that the date changed, at midnight or as the clock or zone is set.
    .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged).receive(on: DispatchQueue.main)) { _ in
      moveOn()
    }
    .sheet(isPresented: $monthOpen) {
      DailyMonthSheet(model: model, chosen: chosen) { picked in
        chosen = picked
        stripStart = DailyCalendar.strip(around: picked).first
        monthOpen = false
      }
      .environment(session)
    }
    .sheet(item: $studying, onDismiss: {
      guard let day = cardsAfterStudy else { return }
      cardsAfterStudy = nil
      router.deck = day
    }) { day in
      StudySheet(day: day, cards: day.hasCards && day.date <= today ? {
        cardsAfterStudy = day
        studying = nil
      } : nil)
      .environment(session)
      .environment(player)
      .environment(router)
    }
  }

  /// A new day on the phone's calendar: today moves on, and the day chosen with it where it was
  /// today, which reads the days in view again.
  private func moveOn() {
    let now = DailyCalendar.today
    guard now != today else { return }
    if chosen == today {
      chosen = now
      stripStart = DailyCalendar.strip(around: now).first
    }
    today = now
  }

  // MARK: The calendar

  /// The strip as one of Practices' modules: on the card surface, headed by the month in the
  /// quiet caption with Month as small glass at the trailing end, as Practices' day card has
  /// Schedule.
  private var calendar: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      HStack(spacing: WSTokens.Space.sm) {
        DailyModuleHead(symbol: "calendar", title: DailyCalendar.month(chosen))
        Spacer(minLength: WSTokens.Space.sm)
        Button("Month") { monthOpen = true }
          .glassAction(size: .small)
          .accessibilityHint(Text("Shows the whole month"))
      }
      // Seven days in view, a whole day to a swipe; the days before scroll in from the leading
      // edge, each read as it comes into view. The margin holds the chosen day's edge, which
      // stands a little outside its tile, inside the scroller's clip.
      ScrollView(.horizontal) {
        LazyHStack(alignment: .top, spacing: WSTokens.Space.xs) {
          ForEach(stripDays, id: \.self) { date in
            VStack(spacing: WSTokens.Space.xs / 2) {
              Text(verbatim: DailyCalendar.weekday(date))
                .role(WSTokens.Role.badge, weight: .semibold)
                .textCase(.uppercase)
                .foregroundStyle(WSTokens.Color.ink3)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .accessibilityHidden(true)
              tile(date)
            }
            .containerRelativeFrame(.horizontal, count: 7, spacing: WSTokens.Space.xs)
            .task { if !model.isAsked(date) { await model.reveal(date) } }
          }
        }
        .padding(.vertical, stripMargin)
        .scrollTargetLayout()
      }
      .contentMargins(.horizontal, stripMargin, for: .scrollContent)
      .scrollIndicators(.hidden)
      .scrollTargetBehavior(.viewAligned)
      .scrollPosition(id: $stripStart, anchor: .leading)
      .padding(.horizontal, -stripMargin)
      .padding(.vertical, -stripMargin)
      .haptic(.selection, trigger: chosen)
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .glassSurface()
  }

  /// Room around the strip for the chosen day's edge (`DailyDayTile`).
  private let stripMargin = WSTokens.Space.xs / 1.5

  /// The days the strip scrolls through: a season back from today, or from the day chosen where
  /// it is earlier, to tomorrow.
  private var stripDays: [String] {
    let first = min(DailyCalendar.adding(-90, to: today), DailyCalendar.strip(around: chosen).first ?? today)
    return DailyCalendar.span(first, DailyCalendar.adding(1, to: today))
  }

  private func tile(_ date: String) -> some View {
    Button {
      withAnimation(.easeOut(duration: WSTokens.Motion.fast)) { chosen = date }
    } label: {
      DailyDayTile(
        date: date, day: model.days[date], isToday: date == today, future: date > today, chosen: date == chosen
      )
    }
    .buttonStyle(.plain)
  }

  // MARK: The day chosen

  /// The day's cover card; where none is held, the failure with Try again while the date was never
  /// read, else the line that none is written.
  @ViewBuilder
  private var chosenDay: some View {
    VStack(spacing: WSTokens.Space.md) {
      if let day = model.days[chosen] {
        DailyCover(
          day: day, kind: kind(day), reference: DailyReference.of(day), future: chosen > today,
          cards: day.hasCards && chosen <= today ? { router.deck = day } : nil,
          study: day.hasStudy ? { studying = day } : nil
        )
        .modifier(DeckZoomSource())
        .id(day.date)
        .transition(.opacity)
      } else if !model.isAsked(chosen), let failure = model.failure {
        LoadState(state: Loadable<Void>.failed(failure), retry: { await model.load(around: chosen) }) { _ in EmptyView() }
      } else if model.isAsked(chosen) {
        EmptyState("No day is written for this date yet.")
      }
    }
    .animation(.easeOut(duration: WSTokens.Motion.settle), value: chosen)
  }

  /// The day's caption: "Passage" or "Topic", and on another day than today, its date.
  private func kind(_ day: QuranDay) -> String {
    var parts: [String] = []
    switch day.kind {
    case .passage:
      parts.append(String(localized: "Passage"))
    case .topic:
      parts.append(String(localized: "Topic"))
    }
    if day.date != today { parts.append(DailyCalendar.long(day.date)) }
    return parts.joined(separator: " · ")
  }
}

/// A day on the calendar, as the site's (`calendar.tsx`): its sura's painting at the cover's
/// shape with its date on a dark chip at the top leading corner; a day with no painting the plain
/// fill, its date in the quiet ink; a date to come a shade apart, and where its day is written,
/// blurred and locked. Today is marked by a dot centered at its foot, the day chosen edged in the
/// accent.
struct DailyDayTile: View {
  let date: String
  let day: QuranDay?
  let isToday: Bool
  let future: Bool
  let chosen: Bool

  private var shape: RoundedRectangle {
    RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous)
  }

  /// The sura whose painting the tile shows; none for a date with no day or a day with no sura.
  private var chapter: Int? { day?.chapter }

  var body: some View {
    (future ? WSTokens.Color.inset : WSTokens.Color.fill)
      .aspectRatio(WSTokens.Aspect.cover, contentMode: .fit)
      .overlay {
        if let chapter {
          DailyArt(chapter: chapter, pixels: 240, shade: .none)
            .modifier(Locked(on: future))
        }
      }
      .overlay {
        if future, day != nil {
          Image(systemName: "lock.fill")
            .font(.caption2)
            .foregroundStyle(WSTokens.Color.accentInk.opacity(0.85))
        }
      }
      .overlay(alignment: .topLeading) { number }
      .overlay(alignment: .bottom) {
        if isToday {
          Circle()
            .fill(WSTokens.Color.accentInk)
            .frame(width: WSTokens.Space.xs + WSTokens.hairline * 3, height: WSTokens.Space.xs + WSTokens.hairline * 3)
            .overlay(Circle().strokeBorder(WSTokens.Color.accent, lineWidth: WSTokens.hairline * 2))
            .padding(.bottom, WSTokens.Space.xs - WSTokens.hairline)
        }
      }
      .clipShape(shape)
      .overlay {
        if chosen {
          RoundedRectangle(cornerRadius: WSTokens.Radius.control + WSTokens.Space.xs / 2, style: .continuous)
            .strokeBorder(WSTokens.Color.accent, lineWidth: WSTokens.hairline * 2.5)
            .padding(-WSTokens.Space.xs / 1.5)
        }
      }
      .contentShape(shape)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(verbatim: spoken))
      .accessibilityAddTraits(chosen ? [.isButton, .isSelected] : .isButton)
  }

  /// The date: white on a dark chip over a painting, the quiet ink on the plain fill.
  @ViewBuilder
  private var number: some View {
    let text = Text(verbatim: DailyCalendar.number(date))
      .role(WSTokens.Role.badge, weight: .semibold)
      .monospacedDigit()
      .padding(.horizontal, WSTokens.Space.xs / 1.5)
    if chapter != nil {
      text
        .foregroundStyle(WSTokens.Color.accentInk)
        .background(Color.black.opacity(0.45), in: RoundedRectangle(cornerRadius: WSTokens.Space.xs, style: .continuous))
        .padding(WSTokens.Space.xs / 2)
    } else {
      text
        .foregroundStyle(WSTokens.Color.ink3)
        .padding(WSTokens.Space.xs / 2)
    }
  }

  private var spoken: String {
    var parts = [DailyCalendar.long(date)]
    if let day { parts.append(day.theme) }
    if future { parts.append(String(localized: "Not open yet")) }
    return parts.joined(separator: ", ")
  }

  /// A day to come: its painting blurred, dimmed and grayed, a little larger than its tile.
  private struct Locked: ViewModifier {
    let on: Bool

    @ViewBuilder
    func body(content: Content) -> some View {
      if on {
        content
          .blur(radius: WSTokens.hairline * 3)
          .saturation(0.4)
          .overlay(Color.black.opacity(0.4))
          .scaleEffect(1.1)
      } else {
        content
      }
    }
  }
}

/// The month in a sheet: its weeks as the phone's calendar begins them, every day a tile, a tap
/// choosing it. The steps in the bar move a month at a time, up to the month tomorrow is in. A
/// month whose read failed says so beneath its days with Try again, never as a month of nothing.
struct DailyMonthSheet: View {
  let model: DailyModel
  let chosen: String
  let choose: (String) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var month: String
  /// Why the month shown could not be read; none once it is.
  @State private var failure: String?

  init(model: DailyModel, chosen: String, choose: @escaping (String) -> Void) {
    self.model = model
    self.chosen = chosen
    self.choose = choose
    _month = State(initialValue: DailyCalendar.monthStart(chosen))
  }

  private var today: String { DailyCalendar.today }
  private var last: String { DailyCalendar.monthStart(DailyCalendar.adding(1, to: today)) }

  private var columns: [GridItem] {
    Array(repeating: GridItem(.flexible(), spacing: WSTokens.Space.xs), count: 7)
  }

  var body: some View {
    NavigationStack {
      ScrollView {
        LazyVGrid(columns: columns, spacing: WSTokens.Space.sm) {
          ForEach(Array(DailyCalendar.weekdays.enumerated()), id: \.offset) { _, initial in
            Text(verbatim: initial)
              .role(WSTokens.Role.badge, weight: .semibold)
              .foregroundStyle(WSTokens.Color.ink3)
              .accessibilityHidden(true)
          }
        }
        .padding(.horizontal, WSTokens.Space.sheetMargin)
        .padding(.top, WSTokens.Space.sm)
        LazyVGrid(columns: columns, spacing: WSTokens.Space.sm) {
          ForEach(0..<DailyCalendar.blanks(month), id: \.self) { _ in
            Color.clear.accessibilityHidden(true)
          }
          ForEach(DailyCalendar.days(inMonthOf: month), id: \.self) { date in
            Button { choose(date) } label: {
              DailyDayTile(
                date: date, day: model.days[date], isToday: date == today, future: date > today, chosen: date == chosen
              )
            }
            .buttonStyle(.plain)
          }
        }
        .padding(.horizontal, WSTokens.Space.sheetMargin)
        .padding(.vertical, WSTokens.Space.sm)
        if let failure {
          LoadState(state: Loadable<Void>.failed(failure), retry: readMonth) { _ in EmptyView() }
            .padding(.horizontal, WSTokens.Space.sheetMargin)
        }
      }
      .pageBackground()
      .navigationTitle(Text(verbatim: DailyCalendar.month(month)))
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) {
          Button("Close", systemImage: "xmark") { dismiss() }
        }
        ToolbarItemGroup(placement: .topBarTrailing) {
          Button("Previous month", systemImage: "chevron.left") { month = DailyCalendar.month(-1, from: month) }
          Button("Next month", systemImage: "chevron.right") { month = DailyCalendar.month(1, from: month) }
            .disabled(month >= last)
        }
      }
      .task(id: month) {
        failure = nil
        await readMonth()
      }
    }
    .presentationDetents([.medium, .large])
  }

  private func readMonth() async {
    let shown = month
    let failed = await model.month(shown)
    // A month stepped past while it was read keeps its own state.
    if shown == month { failure = failed }
  }
}

/// A module's heading, as Practices heads its own (`MidpointCard`, the day card's Today): a glyph
/// and the name in the quiet caption, in capitals, in the third ink.
struct DailyModuleHead: View {
  let symbol: String
  let title: String

  var body: some View {
    HStack(spacing: WSTokens.Space.xs) {
      Image(systemName: symbol).accessibilityHidden(true)
      Text(verbatim: title).textCase(.uppercase)
    }
    .role(WSTokens.Role.caption, weight: .semibold)
    .foregroundStyle(WSTokens.Color.ink3)
    .lineLimit(1)
    .accessibilityAddTraits(.isHeader)
  }
}

#Preview { NavigationStack { DailyView() }.previewEnvironment() }
