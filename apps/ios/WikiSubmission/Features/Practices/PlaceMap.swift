import CoreLocation
import MapKit
import SwiftUI
import WSTokens

/// A place chosen by moving Apple's map under a pin that stands at its center, as Maps marks a
/// spot: the pin lifts while the map moves; once it rests, the geocoder names what lies beneath,
/// and Set beside the name keeps it (or the screen's own button, where `action` is nil). The other
/// ways in, the phone's location (`Locator`) and a city typed (`CityMatches`), hand their place
/// to the map (`shown`), which moves to it and names it under the pin, so it is seen before it is
/// kept; nothing is kept until it is confirmed.
///
/// What a pin on a map can mean, and what it cannot:
/// - The geocoder answers about once a second and refuses past that, so it is asked only once
///   the map has rested a moment, and an earlier question is cancelled when a later one is asked.
/// - Zoomed out past a region, the pin stands over too much to be a city: the bar becomes the way
///   to type one (`search`), or says to zoom in where the field is already on screen.
/// - A place is set only with a time zone, which prayer times are reckoned in: over the sea, or
///   wherever the geocoder names nothing, it asks for land instead.
/// - A question that fails (no connection, the geocoder's limit) says so, with Try again.
/// - VoiceOver cannot drag a map; typing a city stays beside it everywhere it is offered.
struct PlaceMap: View {
  /// Where the map opens: a place already kept, else where the phone is (where that is allowed),
  /// else the whole world.
  var initial: PracticePlace?
  /// A place chosen another way (typed or located): the map moves to it and names it as it was
  /// named there, without asking the geocoder again.
  var shown: PracticePlace?
  /// The words on the bar's button that keeps the place under the pin; nil where the screen
  /// confirms it with its own button (`reads`).
  var action: LocalizedStringKey? = "Set"
  /// Opens a way to type a city, offered where the map stands too wide to name one.
  var search: (() -> Void)?
  /// The kept city where it follows the phone: while the pin rests on it, the bar says so with a
  /// check rather than offering to set what is already set.
  var located: PracticePlace?
  /// Told of the place under the pin as it is read, nil while the map moves or names nothing.
  var reads: (PracticePlace?) -> Void = { _ in }
  var pick: (PracticePlace) -> Void = { _ in }

  /// What lies under the pin, as far as it is known.
  enum Reading: Equatable {
    case moving
    case reading
    case place(PracticePlace)
    case zoomIn
    case nothing
    case failed
  }

  @State private var position: MapCameraPosition
  @State private var region: MKCoordinateRegion?
  @State private var reading: Reading = .moving
  /// Counts the map's rests, so each starts its own question and cancels the one before.
  @State private var rests = 0
  @State private var geocoder = CLGeocoder()
  /// The place `shown` while the map moves to it, so its own motion is not read as the person's.
  @State private var steering: PracticePlace?

  /// Wider than this many degrees of latitude, the pin stands over a region, not a city.
  static let widest: CLLocationDegrees = 2

  init(
    initial: PracticePlace? = nil,
    shown: PracticePlace? = nil,
    action: LocalizedStringKey? = "Set",
    search: (() -> Void)? = nil,
    located: PracticePlace? = nil,
    reads: @escaping (PracticePlace?) -> Void = { _ in },
    pick: @escaping (PracticePlace) -> Void = { _ in }
  ) {
    self.initial = initial
    self.shown = shown
    self.action = action
    self.search = search
    self.located = located
    self.reads = reads
    self.pick = pick
    let allowed = LocationAccess.shared.allowed
    _position = State(initialValue: (shown ?? initial).map { .region(Self.framing($0)) }
      ?? (allowed ? .userLocation(fallback: .automatic) : .automatic))
    if let shown {
      _reading = State(initialValue: .place(shown))
      _steering = State(initialValue: shown)
    }
  }

  /// A city's room on the map: about forty kilometers across.
  private static func framing(_ place: PracticePlace) -> MKCoordinateRegion {
    MKCoordinateRegion(
      center: CLLocationCoordinate2D(latitude: place.latitude, longitude: place.longitude),
      latitudinalMeters: 40_000, longitudinalMeters: 40_000
    )
  }

  /// Whether the map has come to rest on a place, within a kilometer of it.
  private static func rests(_ region: MKCoordinateRegion, on place: PracticePlace) -> Bool {
    CLLocation(latitude: region.center.latitude, longitude: region.center.longitude)
      .distance(from: CLLocation(latitude: place.latitude, longitude: place.longitude)) < 1000
  }

  /// Whether the map has moved further than a following map's drift: its center past a hundred
  /// meters, or its zoom by a tenth. With nothing rested on yet, any change is a move.
  private static func moved(from before: MKCoordinateRegion?, to after: MKCoordinateRegion) -> Bool {
    guard let before else { return true }
    let shift = CLLocation(latitude: before.center.latitude, longitude: before.center.longitude)
      .distance(from: CLLocation(latitude: after.center.latitude, longitude: after.center.longitude))
    let zoom = abs(after.span.latitudeDelta - before.span.latitudeDelta) / max(before.span.latitudeDelta, .ulpOfOne)
    return shift > 100 || zoom > 0.1
  }

  /// Whether the pin rests on the city the phone's location set.
  private func isLocated(_ place: PracticePlace) -> Bool {
    guard let located else { return false }
    return Self.near(place, located)
  }

  /// Whether two places are one, within a kilometer.
  private static func near(_ a: PracticePlace, _ b: PracticePlace) -> Bool {
    CLLocation(latitude: a.latitude, longitude: a.longitude)
      .distance(from: CLLocation(latitude: b.latitude, longitude: b.longitude)) < 1000
  }

  /// Whether location is allowed for the app (`LocationAccess`), never asked by making a manager.
  private var allowed: Bool { LocationAccess.shared.allowed }

  var body: some View {
    Map(position: $position) {
      if allowed { UserAnnotation() }
    }
    .mapStyle(.standard(pointsOfInterest: .excludingAll))
    // The location button is always there: where location is not allowed yet, a tap asks.
    .mapControls {
      MapUserLocationButton()
      MapCompass()
    }
    // A map following the phone (its location button pressed) moves a few meters with each fix;
    // that is no move of the person's, so it neither lifts the pin nor reads the place again,
    // where it had the bar flicker between the place and "Move the map".
    .onMapCameraChange(frequency: .continuous) { context in
      if steering == nil, reading != .moving, Self.moved(from: region, to: context.region) { reading = .moving }
    }
    .onMapCameraChange(frequency: .onEnd) { context in
      let before = region
      region = context.region
      // The map came to the place handed to it: it keeps the name it came with. Moved away
      // before it got there, the map is the person's again.
      if let place = steering {
        steering = nil
        if Self.rests(context.region, on: place) { return }
      }
      if reading != .moving, !Self.moved(from: before, to: context.region) { return }
      rests += 1
    }
    .onChange(of: shown) { _, place in
      guard let place else { return }
      reading = .place(place)
      if let region, Self.rests(region, on: place) { return }
      steering = place
      withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.turn)) { position = .region(Self.framing(place)) }
    }
    .onChange(of: readPlace) { _, place in reads(place) }
    .overlay { pin.allowsHitTesting(false) }
    .overlay(alignment: .bottom) { bar.padding(WSTokens.Space.sm) }
    .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .task(id: rests) { await read() }
    .haptic(.selection, trigger: readPlace)
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast), value: reading)
    .accessibilityElement(children: .contain)
    .accessibilityLabel("Map. Move it to put the pin on your city")
  }

  /// The place read, alone, so the tap of a found place is felt once.
  private var readPlace: PracticePlace? {
    if case .place(let place) = reading { place } else { nil }
  }

  /// The pin at the map's center, its point on the center, lifted a little while the map moves.
  private var pin: some View {
    VStack(spacing: 0) {
      Image(systemName: "mappin")
        .font(.system(size: WSTokens.Icon.lg, weight: .semibold))
        .foregroundStyle(WSTokens.Color.accent)
        .offset(y: reading == .moving ? -WSTokens.Space.xs : 0)
      Circle()
        .fill(WSTokens.Color.ink1.opacity(0.35))
        .frame(width: 4, height: 4)
    }
    // The point, not the glyph's middle, on the center.
    .offset(y: -WSTokens.Icon.lg / 2)
    .accessibilityHidden(true)
  }

  /// What lies under the pin, and Set where it can be kept, on glass at the map's foot.
  private var bar: some View {
    HStack(spacing: WSTokens.Space.sm) {
      switch reading {
      case .moving:
        Text("Move the map to place the pin").foregroundStyle(WSTokens.Color.ink2)
      case .reading:
        ThinkingStar(color: nil)
        Text("Finding this place").foregroundStyle(WSTokens.Color.ink2)
      case .zoomIn:
        if let search {
          // Too wide to name a city: the bar is where one is typed instead, set as a field.
          Button(action: search) {
            Label("Enter a city", systemImage: "magnifyingglass")
              .foregroundStyle(WSTokens.Color.ink3)
              .frame(maxWidth: .infinity, alignment: .leading)
              .contentShape(Rectangle())
          }
          .buttonStyle(.plain)
        } else {
          Text("Zoom in, or type a city above").foregroundStyle(WSTokens.Color.ink2)
        }
      case .nothing:
        Text("Move the pin onto land").foregroundStyle(WSTokens.Color.ink2)
      case .failed:
        Text("Could not name this place").foregroundStyle(WSTokens.Color.ink2)
        Spacer(minLength: WSTokens.Space.sm)
        Button("Try again") { rests += 1 }
          .glassAction(size: .small)
      case .place(let place) where isLocated(place):
        Label(place.label, systemImage: "location.fill")
          .foregroundStyle(WSTokens.Color.ink1)
          .lineLimit(1)
        Spacer(minLength: WSTokens.Space.sm)
        Image(systemName: "checkmark.circle.fill")
          .foregroundStyle(WSTokens.Color.success)
          .accessibilityLabel("Your device's location")
      case .place(let place):
        Label(place.label, systemImage: "mappin.and.ellipse")
          .foregroundStyle(WSTokens.Color.ink1)
          .lineLimit(1)
        Spacer(minLength: WSTokens.Space.sm)
        if let action {
          Button(action) { pick(place) }
            .glassAction(size: .small)
        }
      }
      // Wherever the bar is not already the field, the way to type a city stays at its end.
      if let search, reading != .zoomIn {
        Button("Enter a city", systemImage: "magnifyingglass", action: search)
          .labelStyle(.iconOnly)
          .foregroundStyle(WSTokens.Color.ink2)
          .frame(width: WSTokens.Space.hitSm, height: WSTokens.Space.hitSm)
          .contentShape(Rectangle())
          .buttonStyle(.plain)
      }
    }
    .role(WSTokens.Role.subhead)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, WSTokens.Space.md)
    .padding(.vertical, WSTokens.Space.sm)
    .glassSurface(radius: WSTokens.Radius.card)
  }

  /// Names what lies under the pin, once the map has rested a moment; a newer rest cancels this.
  private func read() async {
    guard let region else { return }
    if region.span.latitudeDelta > Self.widest {
      reading = .zoomIn
      return
    }
    try? await Task.sleep(for: .milliseconds(450))
    guard !Task.isCancelled else { return }
    reading = .reading
    geocoder.cancelGeocode()
    let center = CLLocation(latitude: region.center.latitude, longitude: region.center.longitude)
    do {
      let mark = try await geocoder.reverseGeocodeLocation(center).first
      guard !Task.isCancelled else { return }
      let name = mark.flatMap {
        Self.name(locality: $0.locality, district: $0.subAdministrativeArea, region: $0.administrativeArea, country: $0.country, ocean: $0.ocean)
      }
      if let name, let zone = mark?.timeZone {
        reading = .place(PracticePlace(label: name, latitude: center.coordinate.latitude, longitude: center.coordinate.longitude, timeZone: zone.identifier))
      } else {
        reading = .nothing
      }
    } catch {
      guard !Task.isCancelled else { return }
      // A question cancelled by a newer one is not a failure.
      if (error as? CLError)?.code == .geocodeCanceled { return }
      reading = (error as? CLError)?.code == .geocodeFoundNoResult ? .nothing : .failed
    }
  }

  /// A place under the pin as it is named, as a located city is (`Locator.label`): the city and
  /// its state or region, "Thousand Oaks, California"; a district or the region where there is no
  /// city, with the country where nothing narrower stands beside it. Nil over the sea, or where
  /// the geocoder names nothing, which cannot be kept. Pure, so it is tested without a geocoder,
  /// and nonisolated so a test may call it off the main actor, where a view's members live.
  nonisolated static func name(locality: String?, district: String?, region: String?, country: String?, ocean: String?) -> String? {
    if ocean?.isEmpty == false, locality == nil, region == nil { return nil }
    let clean = { (s: String?) in s.flatMap { $0.isEmpty ? nil : $0 } }
    let place = clean(locality) ?? clean(district)
    let parts = [place, clean(region), place == nil ? clean(country) : nil].compactMap { $0 }
    let unique = parts.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
    return unique.isEmpty ? nil : unique.joined(separator: ", ")
  }
}

#Preview { PlaceMap(pick: { _ in }).frame(height: 360).padding().previewEnvironment() }
