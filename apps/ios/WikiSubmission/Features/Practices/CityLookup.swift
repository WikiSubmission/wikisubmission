import CoreLocation
import MapKit
import SwiftUI
import WSTokens

/// When the phone's location last set the city, said loosely, since the minute never matters:
/// "updated recently" within the hour, "updated today", "updated yesterday", else "updated a
/// while ago".
func locatedPhrase(_ at: Date, now: Date = .now) -> String {
  let calendar = Calendar.current
  if now.timeIntervalSince(at) < 3600 { return String(localized: "updated recently") }
  if calendar.isDate(at, inSameDayAs: now) { return String(localized: "updated today") }
  if let yesterday = calendar.date(byAdding: .day, value: -1, to: now), calendar.isDate(at, inSameDayAs: yesterday) {
    return String(localized: "updated yesterday")
  }
  return String(localized: "updated a while ago")
}

/// One location fix and its place name and time zone, then it stops listening. On a first use it
/// asks iOS and waits for the answer before looking, since a look made while the question is up
/// fails at once and read as "location is off" to someone about to allow it. Looks made while one
/// is under way wait for the same answer and the same fix (a sign-in while Practices looks).
/// It listens until a fix taken now arrives, not the first one iOS hands over: a one-off request
/// may be answered from what the phone last knew, which for someone who has driven since is the
/// city they left. Past `patience` it settles for the latest fix it heard, else none.
/// Whether location is allowed for the app, kept from one location manager's word to its delegate.
/// A view never makes a manager to ask: `CLLocationManager().authorizationStatus` in a view's
/// initializer or body asked the location service synchronously while SwiftUI was mid-update, and
/// the onboarding's Your city froze on it, the main thread waiting for an answer that never came.
/// The manager is made once, at launch (`start`), outside any view's update.
@MainActor @Observable
final class LocationAccess: NSObject, CLLocationManagerDelegate {
  static let shared = LocationAccess()
  private(set) var status: CLAuthorizationStatus = .notDetermined
  @ObservationIgnored private var manager: CLLocationManager?

  var allowed: Bool { status == .authorizedWhenInUse || status == .authorizedAlways }

  /// Whether the kept city moves with the phone: it came from the phone's location, and iOS still
  /// allows it. The choice outlives the permission, so a screen that says live asks this.
  var following: Bool {
    let kept = LocalStore.shared.contents
    return allowed && kept.followsLocation && kept.place != nil
  }

  /// Whether a first launch asks for the city. Always without one; and with one, unless it follows
  /// this phone already or location was refused here. An account brings back its city after a
  /// reinstall, never that the city followed the phone, which is each phone's own, and iOS forgets
  /// the permission with the app.
  nonisolated static func asksCity(place: PracticePlace?, follows: Bool, status: CLAuthorizationStatus) -> Bool {
    guard place != nil else { return true }
    switch status {
    case .denied, .restricted: return false
    case .authorizedWhenInUse, .authorizedAlways: return !follows
    default: return true
    }
  }

  /// Makes the one manager and listens to it; its delegate is told the status at once.
  func start() {
    guard manager == nil else { return }
    let manager = CLLocationManager()
    manager.delegate = self
    self.manager = manager
  }

  nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    let status = manager.authorizationStatus
    Task { @MainActor in self.status = status }
  }
}

@MainActor @Observable
final class Locator: NSObject, CLLocationManagerDelegate {
  /// Why the last look found nothing: location is off for the app, or no fix came.
  enum Problem { case off, unfound }

  /// Looks under way; locating while any is.
  private var looking = 0
  var isLocating: Bool { looking > 0 }
  private(set) var problem: Problem?
  /// Made at the first look rather than with the locator, which views make as they are built:
  /// a manager made during a view's update asks the location service synchronously
  /// (`LocationAccess`).
  @ObservationIgnored private lazy var manager: CLLocationManager = {
    let manager = CLLocationManager()
    manager.delegate = self
    // The city alone is wanted, so an approximate fix is asked for, never a precise one.
    manager.desiredAccuracy = kCLLocationAccuracyReduced
    return manager
  }()
  /// Every look waiting for the fix, each resumed once with it.
  private var waiting: [CheckedContinuation<CLLocation?, Never>] = []
  /// Every look waiting for the person's answer to the question.
  private var answers: [CheckedContinuation<CLAuthorizationStatus, Never>] = []
  /// The latest fix heard while looking, kept in case no newer one comes.
  private var latest: CLLocation?
  /// Ends a look that has waited past `patience`.
  private var deadline: Task<Void, Never>?
  /// How old a fix may be and still be where the phone is now.
  private static let fresh: TimeInterval = 120
  /// How long a look waits for a fresh fix.
  private static let patience: Duration = .seconds(15)


  func locate() async -> PracticePlace? {
    looking += 1
    problem = nil
    defer { looking -= 1 }
    var status = manager.authorizationStatus
    if status == .notDetermined {
      status = await withCheckedContinuation {
        answers.append($0)
        if answers.count == 1 { manager.requestWhenInUseAuthorization() }
      }
    }
    guard status == .authorizedWhenInUse || status == .authorizedAlways else {
      problem = .off
      return nil
    }
    let location = await withCheckedContinuation {
      waiting.append($0)
      if waiting.count == 1 { listen() }
    }
    guard let location else {
      problem = .unfound
      return nil
    }
    let mark = try? await CLGeocoder().reverseGeocodeLocation(location).first
    return PracticePlace(
      label: mark.map(Self.label) ?? String(localized: "Your location"),
      latitude: location.coordinate.latitude,
      longitude: location.coordinate.longitude,
      timeZone: (mark?.timeZone ?? .current).identifier
    )
  }

  /// A located city as it is named: the city and its state or region, "Thousand Oaks, CA", or the
  /// region alone where there is no city.
  static func label(_ mark: CLPlacemark) -> String {
    let parts = [mark.locality, mark.administrativeArea].compactMap { $0 }.filter { !$0.isEmpty }
    let unique = parts.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
    return unique.isEmpty ? String(localized: "Your location") : unique.joined(separator: ", ")
  }

  /// Starts listening for fixes, with the deadline that ends the look if no fresh one comes.
  private func listen() {
    latest = nil
    manager.startUpdatingLocation()
    deadline?.cancel()
    deadline = Task { [weak self] in
      try? await Task.sleep(for: Self.patience)
      guard !Task.isCancelled, let self else { return }
      self.finish(self.latest)
    }
  }

  /// A fix heard: kept, and the end of the look where it was taken just now.
  private func heard(_ location: CLLocation?) {
    guard let location, !waiting.isEmpty else { return }
    latest = location
    if -location.timestamp.timeIntervalSinceNow < Self.fresh { finish(location) }
  }

  nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    let last = locations.last
    Task { @MainActor in heard(last) }
  }

  nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    // No fix yet is passing while the phone keeps listening; the deadline ends that wait.
    if (error as? CLError)?.code == .locationUnknown { return }
    Task { @MainActor in finish(latest) }
  }

  nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    let status = manager.authorizationStatus
    Task { @MainActor in
      // The person's answer, once they give one; the call made as the manager is set up, before
      // anything was asked, is not one.
      guard status != .notDetermined else { return }
      let asked = answers
      answers = []
      for answer in asked { answer.resume(returning: status) }
      if status == .denied || status == .restricted { finish(nil) }
    }
  }

  /// Hands the fix, or none, to every look waiting, and lets them go so none is resumed twice.
  private func finish(_ location: CLLocation?) {
    manager.stopUpdatingLocation()
    deadline?.cancel()
    deadline = nil
    latest = nil
    let looks = waiting
    waiting = []
    for look in looks { look.resume(returning: location) }
  }
}

/// Cities offered as they are typed: the system's completer first, and where it has nothing for
/// the words (the simulator, a region it does not complete) the geocoder's own places, so a city
/// typed whole is always found. Each is placed and given its clock when chosen.
@MainActor @Observable
final class CitySuggestions: NSObject, MKLocalSearchCompleterDelegate {
  /// One city offered: its name, where it is, and what found it.
  struct Suggestion: Identifiable, Hashable {
    let title: String
    let subtitle: String
    let completion: MKLocalSearchCompletion?
    let placemark: CLPlacemark?
    var id: String { title + "|" + subtitle }
  }

  private(set) var results: [Suggestion] = []
  private let completer = MKLocalSearchCompleter()
  private var lookup: Task<Void, Never>?

  override init() {
    super.init()
    completer.delegate = self
    completer.resultTypes = .address
    completer.region = MKCoordinateRegion(.world)
  }

  func search(_ text: String) {
    let q = text.trimmingCharacters(in: .whitespaces)
    lookup?.cancel()
    guard !q.isEmpty else {
      results = []
      return
    }
    completer.queryFragment = q
    // The geocoder, a moment later, where the completer has not answered.
    lookup = Task { [weak self] in
      try? await Task.sleep(for: .milliseconds(600))
      guard let self, !Task.isCancelled, self.results.isEmpty else { return }
      let marks = (try? await CLGeocoder().geocodeAddressString(q)) ?? []
      guard !Task.isCancelled, self.results.isEmpty else { return }
      self.results = marks.compactMap { mark in
        guard let name = mark.locality ?? mark.administrativeArea ?? mark.name else { return nil }
        let where_ = [mark.administrativeArea, mark.country].compactMap { $0 }.filter { $0 != name }.joined(separator: ", ")
        return Suggestion(title: name, subtitle: where_, completion: nil, placemark: mark)
      }
    }
  }

  nonisolated func completer(_ completer: MKLocalSearchCompleter, didUpdateResults results: [MKLocalSearchCompletion]) {
    // Cities and regions, not street addresses: a result with no figures in its title. The
    // completer calls on the main thread, so the suggestions are kept there; the checker cannot
    // see that, hence the unsafe mark.
    nonisolated(unsafe) let found = results.filter { !$0.title.contains { $0.isNumber } }
    MainActor.assumeIsolated {
      self.results = found.map { Suggestion(title: $0.title, subtitle: $0.subtitle, completion: $0, placemark: nil) }
    }
  }

/// The place a suggestion names: its coordinates and its clock, named as it was shown.
  static func place(for suggestion: Suggestion) async -> PracticePlace? {
    let label = [suggestion.title, suggestion.subtitle].filter { !$0.isEmpty }.joined(separator: ", ")
    if let mark = suggestion.placemark, let location = mark.location {
      let clock = mark.timeZone ?? TimeZone.current
      return PracticePlace(label: label, latitude: location.coordinate.latitude, longitude: location.coordinate.longitude, timeZone: clock.identifier)
    }
    guard let completion = suggestion.completion else { return nil }
    let search = MKLocalSearch(request: MKLocalSearch.Request(completion: completion))
    guard let item = try? await search.start().mapItems.first else { return nil }
    let coordinate = item.placemark.coordinate
    var zone = item.timeZone
    if zone == nil {
      let location = item.placemark.location ?? CLLocation(latitude: coordinate.latitude, longitude: coordinate.longitude)
      zone = try? await CLGeocoder().reverseGeocodeLocation(location).first?.timeZone
    }
    let clock = zone ?? TimeZone.current
    return PracticePlace(label: label, latitude: coordinate.latitude, longitude: coordinate.longitude, timeZone: clock.identifier)
  }
}

/// Your city, as the site's dialog has it: a field that suggests cities as they are typed, Use my
/// location, and Remove once there is a city; and before anything is typed, the map, which sets a
/// place by moving it under its pin (`PlaceMap`). A city typed is shown on the map first, and Set
/// there keeps it; the phone's own location is the place itself, so it is kept at once. `chosen`
/// is what the choice does, and the sheet lowers with it.
struct CitySheet: View {
  let chosen: (PracticePlace?) -> Void
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss
  @Environment(\.openURL) private var openURL
  @State private var query = ""
  @State private var suggestions = CitySuggestions()
  @State private var locator = Locator()
  /// A city typed, shown on the map to be confirmed.
  @State private var shown: PracticePlace?
  @State private var confirmsRemoval = false
  /// The kept city's address as the geocoder reads its point, for the map's footnote.
  @State private var address: String?
  private let store = LocalStore.shared

  /// The kept city already moves with the phone (`PlaceFollower`), so asking for the location
  /// again would change nothing.
  private var following: Bool { LocationAccess.shared.following }

  var body: some View {
    NavigationStack {
      Group {
        if query.isEmpty {
          map
        } else {
          CityMatches(suggestions: suggestions, query: query) { place in
            query = ""
            shown = place
          }
        }
      }
      // The sheet's actions stand together at its foot, where the thumb is, a control's gap apart,
      // until a city is typed and the matches take the sheet.
      .safeAreaInset(edge: .bottom) { if query.isEmpty { actions } }
      .appSearchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "City")
      .onChange(of: query) { _, text in suggestions.search(text) }
      .navigationTitle("Your city")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
      }
      // A city that follows the phone is looked at again as the sheet opens, so the map, its
      // address and "Using your live location" speak of where the phone is now.
      // Where that moved it, the map goes there too.
      .task {
        guard following else { return }
        let before = store.contents.place
        await PlaceFollower.refresh(session: session, now: true)
        if let now = store.contents.place, now != before, query.isEmpty, shown == nil { shown = now }
      }
      .confirmationDialog("Remove \(store.contents.place?.label ?? "")?", isPresented: $confirmsRemoval, titleVisibility: .visible) {
        Button("Remove", role: .destructive) {
          LocalStore.shared.update { $0.followsLocation = false }
          chosen(nil)
          dismiss()
        }
      }
    }
  }

  /// Before anything is typed, Apple's map in the top half of the sheet's room, to set a place by
  /// moving it under its pin: framed on the kept city, its address in a footnote beneath, or with
  /// none kept, where the phone is where that is allowed.
  private var map: some View {
    let place = store.contents.place
    return GeometryReader { room in
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        PlaceMap(initial: place, shown: shown, action: "Set", located: following ? place : nil, pick: { finish($0, located: false) })
          .frame(height: room.size.height / 2)
        if place != nil, let address {
          Text(address)
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink3)
            .padding(.horizontal, WSTokens.Space.xs)
            .transition(.opacity)
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: address)
    }
    .pageMargins()
    .padding(.vertical, WSTokens.Space.sm)
    .background(WSTokens.Color.page.ignoresSafeArea())
    .task(id: place) {
      if let place { address = await Self.address(of: place) } else { address = nil }
    }
  }

  /// A point's address in one line: its town, region, postal code and country.
  private static func address(of place: PracticePlace) async -> String? {
    let point = CLLocation(latitude: place.latitude, longitude: place.longitude)
    guard let mark = try? await CLGeocoder().reverseGeocodeLocation(point).first else { return nil }
    let region = [mark.administrativeArea, mark.postalCode].compactMap { $0 }.joined(separator: " ")
    let parts = [mark.locality, region.isEmpty ? nil : region, mark.country].compactMap { $0 }
    return parts.isEmpty ? nil : parts.joined(separator: ", ")
  }

  private var actions: some View {
    VStack(spacing: WSTokens.Space.sm) {
      switch locator.problem {
      case .off:
        // Not an error to be scolded for: a setting, and the way to it.
        Text("Location is off for WikiSubmission. Turn it on in Settings, or type your city above.")
          .role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2).multilineTextAlignment(.center)
        Button {
          if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
        } label: {
          Label("Open Settings", systemImage: "gear").frame(maxWidth: .infinity)
        }
        .primaryAction(size: .large)
      case .unfound:
        Text("Your location could not be found just now. Try again, or type your city above.")
          .role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2).multilineTextAlignment(.center)
      case nil:
        EmptyView()
      }
      if following {
        // Already moving with the phone: nothing to ask for, so the state is said instead.
        Label("Using your live location", systemImage: "location.fill")
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink2)
      } else if locator.problem != .off {
      Button {
        // Where the phone is needs no second look on the map: it is kept as found.
        Task { if let place = await locator.locate() { finish(place, located: true) } }
      } label: {
        ZStack {
          Label("Use my location", systemImage: "location.fill").opacity(locator.isLocating ? 0 : 1)
          if locator.isLocating { ThinkingStar(color: nil) }
        }
        .frame(maxWidth: .infinity)
      }
      .primaryAction(size: .large)
      .disabled(locator.isLocating)
      }
      if store.contents.place != nil {
        Button(role: .destructive) { confirmsRemoval = true } label: {
          Label("Remove", systemImage: "trash").frame(maxWidth: .infinity)
        }
        .glassAction(size: .large, destructive: true)
      }
    }
    .pageMargins()
    .padding(.bottom, WSTokens.Space.sm)
  }

  /// Hands the place on; kept as the person's city, it follows them only when it came from where
  /// they are.
  private func finish(_ place: PracticePlace, located: Bool) {
    LocalStore.shared.update {
      $0.followsLocation = located
      $0.locatedAt = located ? .now : nil
    }
    chosen(place)
    dismiss()
  }
}

/// The places the words typed match, as rows; a tap places the city (its point and its clock)
/// and hands it on. A city that cannot be placed says so in one line above the rows, rather than
/// the tap coming to nothing. Scrolling the rows lowers the keyboard.
struct CityMatches: View {
  let suggestions: CitySuggestions
  let query: String
  let chosen: (PracticePlace) -> Void
  @State private var placing = false
  /// The city last tapped that could not be placed.
  @State private var missed: String?

  var body: some View {
    List {
      // Every row on the panel's tone, alike at every height of the sheet (`panelRows`).
      Group {
        if !query.isEmpty {
          if let missed {
            Text("\(missed) could not be found.")
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink2)
              .listRowBackground(Color.clear)
              .listRowSeparator(.hidden)
          }
          ForEach(suggestions.results) { suggestion in
            Button {
              placing = true
              missed = nil
              Task {
                let place = await CitySuggestions.place(for: suggestion)
                placing = false
                if let place { chosen(place) } else { missed = suggestion.title }
              }
            } label: {
              VStack(alignment: .leading, spacing: 2) {
                Text(suggestion.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
                if !suggestion.subtitle.isEmpty {
                  Text(suggestion.subtitle).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
                }
              }
            }
            .disabled(placing)
          }
        }
      }
      .panelRows()
    }
    .listStyle(.insetGrouped)
    .groupedBackground()
    .scrollDismissesKeyboard(.immediately)
    .overlay { if placing { ThinkingStar(size: .large) } }
    .onChange(of: query) { missed = nil }
  }
}

/// A city typed, alone: the field, focused, and its matches, for a screen whose own map shows the
/// city chosen (`CityStep`).
struct CitySearch: View {
  let chosen: (PracticePlace) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var query = ""
  @State private var searching = true
  @State private var suggestions = CitySuggestions()

  var body: some View {
    NavigationStack {
      CityMatches(suggestions: suggestions, query: query) { place in
        chosen(place)
        dismiss()
      }
      .appSearchable(text: $query, isPresented: $searching, placement: .navigationBarDrawer(displayMode: .always), prompt: "City")
      .onChange(of: query) { _, text in suggestions.search(text) }
      .navigationTitle("Enter a city")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
      }
    }
  }
}

/// Keeps a city that came from where the phone is in step with where the person now is, for
/// someone who travels or moves, at the moments the city matters: a sign-in (`look()`, from
/// `Session`) and the app brought to the front, at most every five minutes, and Practices or Your
/// city opened, at once (`refresh`), as `Packs.engaged` checks the packs: the person looking is
/// the one the city should be right for, and the five minutes then count from that look.
/// Only where location is already allowed (it never asks), one approximate fix; a move past
/// `moved` becomes the city, kept with the account and, for a guest, on the device's notification
/// record (`Session.placeChanged`). A city chosen by name is left alone.
@MainActor
enum PlaceFollower {
  private static let checkedKey = Preferences.Key.placeChecked
  /// How often a look may be taken as the app comes to the front: often enough that a drive to
  /// the next city is caught soon after, where half an hour kept the one left.
  static let every: TimeInterval = 5 * 60
  /// How far counts as a move rather than a drift within the same place.
  private static let moved: CLLocationDistance = 20_000
  private static let locator = Locator()
  /// The look under way. The app coming to the front and Practices opening ask together, and
  /// a sign-in may ask too; they share one look, so a move is told to the account once.
  private static var under: Task<PracticePlace?, Never>?

  /// The look as the app comes to the front, at most every five minutes, or at once where `now`
  /// (Practices or Your city opened); a move goes to the account, or for a guest, to the
  /// device's notification record. A look already under way answers for this one, and whoever
  /// asked for it tells the account.
  static func refresh(session: Session, now: Bool = false) async {
    if let under {
      _ = await under.value
      return
    }
    let last = UserDefaults.standard.double(forKey: checkedKey)
    guard now || Date.now.timeIntervalSince1970 - last > every else { return }
    let kept = LocalStore.shared.contents.place
    guard let place = await look(), place != kept else { return }
    await session.placeChanged()
  }

  /// Looks where the phone is now when the kept city follows it, and keeps the place when it
  /// moved or is named better. The kept place after a look; nil when none was taken.
  @discardableResult
  static func look() async -> PracticePlace? {
    if let under { return await under.value }
    let taking = Task { await take() }
    under = taking
    defer { under = nil }
    return await taking.value
  }

  private static func take() async -> PracticePlace? {
    let store = LocalStore.shared
    guard store.contents.followsLocation, let kept = store.contents.place else { return nil }
    guard LocationAccess.shared.allowed else { return nil }
    guard let place = await locator.locate() else { return nil }
    // The five minutes count from a look that found the phone; one that found nothing is taken
    // again the next time the app or Practices comes to the front.
    UserDefaults.standard.set(Date.now.timeIntervalSince1970, forKey: checkedKey)
    store.update { $0.locatedAt = .now }
    let distance = CLLocation(latitude: kept.latitude, longitude: kept.longitude)
      .distance(from: CLLocation(latitude: place.latitude, longitude: place.longitude))
    // A move, or the same place named better (a city kept before its state was named with it).
    guard distance > moved || place.label != kept.label else { return kept }
    store.update { $0.place = place }
    return place
  }
}
