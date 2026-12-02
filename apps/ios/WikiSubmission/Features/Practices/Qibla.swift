import CoreLocation
import MapKit
import SwiftUI
import WSTokens

/// The way to the Kaaba from a city, worked out as the old app worked it out (its
/// `QiblaManager`), from the kept city's coordinates rather than its fixed center of the United
/// States. Two methods: North America, the old app's own planar angle, kept as it was and not
/// corrected, and Worldwide, the great circle's initial bearing.
enum Qibla {
  static let kaabaLatitude = 21.4225241
  static let kaabaLongitude = 39.8261818

  /// Worldwide first, as the choice is offered: it is the way for most of the world.
  enum Method: String, CaseIterable, Identifiable {
    case worldwide
    case northAmerica = "north_america"

    var id: String { rawValue }

    var label: String {
      switch self {
      case .northAmerica: String(localized: "North America")
      case .worldwide: String(localized: "Worldwide")
      }
    }
  }

  /// Degrees clockwise from north toward the Kaaba.
  static func bearing(latitude: Double, longitude: Double, method: Method) -> Double {
    switch method {
    case .northAmerica:
      let latDifference = kaabaLatitude - latitude
      let lonDifference = kaabaLongitude - longitude
      return abs(atan2(lonDifference, latDifference) * 180 / .pi)
    case .worldwide:
      let kaabaLat = kaabaLatitude * .pi / 180
      let kaabaLon = kaabaLongitude * .pi / 180
      let lat = latitude * .pi / 180
      let lon = longitude * .pi / 180
      let deltaLon = kaabaLon - lon
      let y = sin(deltaLon)
      let x = cos(lat) * tan(kaabaLat) - sin(lat) * cos(deltaLon)
      let bearing = atan2(y, x) * 180 / .pi
      return (bearing + 360).truncatingRemainder(dividingBy: 360)
    }
  }

  static func bearing(for place: PracticePlace, method: Method) -> Double {
    bearing(latitude: place.latitude, longitude: place.longitude, method: method)
  }

  /// The old app's test for North America and the land near it. Its country codes need a code
  /// the kept city does not carry, so the coordinate bounds it fell back on decide.
  static func isInNorthAmerica(latitude: Double, longitude: Double) -> Bool {
    (5...83).contains(latitude) && (-170...(-50)).contains(longitude)
  }

  /// The method the person picked, else North America for a city there and Worldwide elsewhere.
  static func method(stored: String?, place: PracticePlace) -> Method {
    if let stored, let picked = Method(rawValue: stored) { return picked }
    return isInNorthAmerica(latitude: place.latitude, longitude: place.longitude) ? .northAmerica : .worldwide
  }

  /// The eight points of the compass: "E" for 98 degrees.
  static func point(_ degrees: Double) -> String {
    let points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
    return points[Int((degrees + 22.5) / 45) & 7]
  }

  /// The way the bearing points, in words: "East" for 98 degrees.
  static func pointName(_ degrees: Double) -> String {
    switch point(degrees) {
    case "N": String(localized: "North")
    case "NE": String(localized: "Northeast")
    case "E": String(localized: "East")
    case "SE": String(localized: "Southeast")
    case "S": String(localized: "South")
    case "SW": String(localized: "Southwest")
    case "W": String(localized: "West")
    default: String(localized: "Northwest")
    }
  }

  /// "98° East", the Practices card, a place's row and the compass's heading (the site's `QIBLA.short`).
  static func direction(_ degrees: Double) -> String {
    "\(Int(degrees))° \(pointName(degrees))"
  }

  /// The smaller angle between where the phone points and the Qibla.
  static func difference(heading: Double, qibla: Double) -> Double {
    let difference = abs(heading - qibla)
    return min(difference, 360 - difference)
  }

  enum Turn { case left, right, none }

  /// Which way to turn: a heading clockwise of the Qibla turns left, as the old app has it.
  static func turn(heading: Double, qibla: Double) -> Turn {
    let offset = (heading - qibla + 360).truncatingRemainder(dividingBy: 360)
    if offset == 0 { return .none }
    return offset < 180 ? .left : .right
  }

  /// How near the heading stands, the old app's four zones.
  enum Standing: Int, Comparable {
    case aligned, veryClose, close, far
    static func < (a: Standing, b: Standing) -> Bool { a.rawValue < b.rawValue }
  }

  static func standing(_ difference: Double) -> Standing {
    if difference < 5 { return .aligned }
    if difference < 15 { return .veryClose }
    if difference < 30 { return .close }
    return .far
  }

  static func status(_ difference: Double) -> String {
    switch standing(difference) {
    case .aligned: String(localized: "Facing the Kaaba")
    case .veryClose, .close: String(localized: "Close")
    case .far: String(localized: "Keep turning")
    }
  }

  /// The success tap: on entering a closer zone, and once at first where the first heading is
  /// aligned or very close.
  static func taps(from old: Standing?, to new: Standing?) -> Bool {
    guard let new else { return false }
    guard let old else { return new <= .veryClose }
    return new < old
  }

  /// Off by more than this, the screen says by how much and which way to turn.
  static func saysTurn(_ difference: Double) -> Bool { Int(difference) > 10 }

  /// How near a mark the heading must come to stand on it.
  static let markReach = 4.0

  /// The mark the heading stands on, one every thirty degrees from north (0 to 11), felt as each
  /// is reached. The last mark holds until the heading comes within `markReach` of another,
  /// so a phone held still at a mark's edge does not tick on and off it.
  static func mark(heading: Double, last: Int?) -> Int? {
    let rounded = (heading / 30).rounded()
    guard abs(heading - rounded * 30) <= markReach else { return last }
    return Int(rounded) % 12
  }

  /// A reading less sure than this many degrees is still shown, with a word that it is rough.
  /// A phone indoors seldom reads surer than ten, so asking for that hid the dial until the
  /// phone had been waved about, and again whenever it passed something metal.
  static let roughPast = 30.0

  /// True north from a reading, and the offset of true from magnetic it was worked with. iOS
  /// gives true north only once it has a location fix (`trueHeading` is negative until then), so
  /// a reading before the fix is the magnetic one turned by the offset last seen, and nothing
  /// where none has been seen yet.
  static func north(trueHeading: Double, magneticHeading: Double, declination: Double?) -> (heading: Double, declination: Double)? {
    if trueHeading >= 0 {
      return (trueHeading, (trueHeading - magneticHeading + 540).truncatingRemainder(dividingBy: 360) - 180)
    }
    guard let declination, magneticHeading >= 0 else { return nil }
    return ((magneticHeading + declination + 360).truncatingRemainder(dividingBy: 360), declination)
  }
}

/// Where the phone points, from any valid reading (`Qibla.north`, a rough one said to be rough)
/// and a coarse location fix, each reading given as it comes: the dial and the map are set to it at once, with nothing easing
/// between readings, since an easing begun again at every reading kept both behind the phone.
@MainActor @Observable
final class Compass: NSObject, CLLocationManagerDelegate {
  let available = CLLocationManager.headingAvailable()
  private(set) var heading: Double?
  private(set) var guidance = String(localized: "Finding true north")
  /// What to do about it, a short line where the heading or the turn stands, so the card holds
  /// one height whatever it says: before north is found, and while the reading is rough.
  private(set) var advice: String?
  private let manager = CLLocationManager()
  private var running = false
  /// The offset of true north from magnetic as last read, kept between launches so the dial
  /// turns from the first reading rather than after the location fix.
  private var declination = UserDefaults.standard.object(forKey: Preferences.Key.qiblaDeclination) as? Double

  override init() {
    super.init()
    manager.delegate = self
  }

  func start() {
    running = true
    guard available else { return }
    manager.desiredAccuracy = kCLLocationAccuracyKilometer
    switch manager.authorizationStatus {
    case .notDetermined:
      manager.requestWhenInUseAuthorization()
    case .authorizedWhenInUse, .authorizedAlways:
      // Every reading rather than each whole degree, so what follows the heading turns evenly.
      manager.headingFilter = kCLHeadingFilterNone
      manager.startUpdatingLocation()
      manager.startUpdatingHeading()
    default:
      heading = nil
      guidance = String(localized: "Location is off")
      advice = String(localized: "Allow location in Settings to find north.")
    }
  }

  func stop() {
    running = false
    manager.stopUpdatingHeading()
    manager.stopUpdatingLocation()
  }

  nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    Task { @MainActor in if self.running { self.start() } }
  }

  /// Reads the heading as the top of the screen points, so an iPad turned on its side still
  /// faces the right way: the scene's interface orientation, as it stands now.
  func orient() {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    guard let scene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first else { return }
    let interface: UIInterfaceOrientation
    if #available(iOS 26, *) {
      interface = scene.effectiveGeometry.interfaceOrientation
    } else {
      interface = scene.interfaceOrientation
    }
    manager.headingOrientation = Self.deviceOrientation(interface)
  }

  /// The device orientation an interface orientation stands for. Landscape left and right are
  /// swapped between the two: the interface turned left is the device turned right.
  nonisolated static func deviceOrientation(_ interface: UIInterfaceOrientation) -> CLDeviceOrientation {
    switch interface {
    case .portraitUpsideDown: .portraitUpsideDown
    case .landscapeLeft: .landscapeRight
    case .landscapeRight: .landscapeLeft
    default: .portrait
    }
  }

  nonisolated func locationManager(_ manager: CLLocationManager, didUpdateHeading newHeading: CLHeading) {
    let trueHeading = newHeading.trueHeading
    let magneticHeading = newHeading.magneticHeading
    let accuracy = newHeading.headingAccuracy
    // The manager was made on the main thread and calls its delegate there, so the reading is
    // taken now rather than a turn of the run loop later.
    MainActor.assumeIsolated {
      guard accuracy >= 0,
        let north = Qibla.north(trueHeading: trueHeading, magneticHeading: magneticHeading, declination: declination)
      else {
        heading = nil
        guidance = String(localized: "Finding true north")
        advice = String(localized: "Turn the phone slowly, away from magnets.")
        return
      }
      // Kept when it moves by half a degree, not at every reading.
      if abs(north.declination - (declination ?? .infinity)) >= 0.5 {
        declination = north.declination
        UserDefaults.standard.set(north.declination, forKey: Preferences.Key.qiblaDeclination)
      }
      heading = north.heading
      let rough = accuracy > Qibla.roughPast ? String(localized: "Low accuracy. Move away from metal.") : nil
      if advice != rough { advice = rough }
    }
  }

  nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}
}

/// Prayer direction, as a person sees it named: the qibla from the kept city, where it lies and the
/// method that works it out; then where the phone stands, a dial whose dot is the Kaaba and whose
/// notch is where the phone points (the two meeting, in the accent, while the phone faces it),
/// beside the status and the heading or how far off; then Apple's map to the foot of the screen, turned as the phone is
/// so its top is where the phone points: the city's pin at the middle, the way drawn from it to the
/// Kaaba's marker (straight on the map for North America, whose angle is the flat map's, a great
/// circle for Worldwide), and the phone's heading as a beam straight up from the city. The dial's
/// dot and the way on the map lie the same way, as the Kaaba lies in the room. Each thirty degrees
/// turned is felt, and each closer zone.
struct QiblaView: View {
  let place: PracticePlace
  @State private var compass = Compass()
  /// The mark the heading last stood on (`Qibla.mark`).
  @State private var mark: Int?
  @State private var camera: MapCameraPosition
  /// How high the map's camera stands over the city, as the reader has zoomed it, which the
  /// camera keeps as it turns with the phone. Known from the start, so the first heading turns the
  /// map before the camera has reported anything.
  @State private var altitude: CLLocationDistance = QiblaView.altitude
  /// Where the map's top actually points, as the map reports it. MapKit may hold the map north up
  /// whatever heading it is given (it will not turn a flat map zoomed out far), so the beam turns
  /// by what the map has not, and points where the phone does either way.
  @State private var mapHeading: Double = 0
  /// Where the map is centered, as the reader has panned it, which the camera keeps as it turns
  /// with the phone; the city until the map reports.
  @State private var center: CLLocationCoordinate2D?
  /// Whether the map turns with the phone. A pinch or a pan by hand stops it, as Maps stops
  /// following, since the camera set at every heading fought the hand and the map could not be
  /// zoomed out to see the way to the Kaaba; the city's button starts it again.
  @State private var following = true
  /// The method picked here; until one is, the city decides.
  @AppStorage(Preferences.Key.qiblaMethod) private var stored: String?
  @Environment(\.pageMargin) private var margin

  private var method: Qibla.Method { Qibla.method(stored: stored, place: place) }
  private var qibla: Double { Qibla.bearing(for: place, method: method) }
  private var difference: Double? { compass.heading.map { Qibla.difference(heading: $0, qibla: qibla) } }
  private var standing: Qibla.Standing? { difference.map(Qibla.standing) }
  private var city: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: place.latitude, longitude: place.longitude) }

  init(place: PracticePlace) {
    self.place = place
    let city = CLLocationCoordinate2D(latitude: place.latitude, longitude: place.longitude)
    // A camera from the first, over the city at a known height, rather than a region: the heading
    // then has a camera to turn.
    _camera = State(initialValue: .camera(MapCamera(centerCoordinate: city, distance: Self.altitude, heading: 0, pitch: 0)))
  }

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        VStack(alignment: .leading, spacing: 2) {
          Text(Qibla.direction(qibla)).role(WSTokens.Role.heading).foregroundStyle(WSTokens.Color.ink1)
          Text(place.label).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
        }
        // The method, chosen in place as the app's views are, Worldwide first.
        Segmented(
          choices: Qibla.Method.allCases.map { RowChoice(id: $0, title: $0.label) },
          chosen: method,
          choose: { stored = $0.rawValue }
        )
      }
      if compass.available {
        pointer
      } else {
        EmptyState("This device has no compass.")
      }
      map
    }
    .padding(.horizontal, margin)
    .padding(.top, WSTokens.Space.sm)
    .padding(.bottom, WSTokens.Space.md)
    .frame(maxWidth: WSTokens.Screen.reading, maxHeight: .infinity, alignment: .top)
    .frame(maxWidth: .infinity)
    .pageBackground()
    .navigationTitle("Prayer direction")
    .navigationBarTitleDisplayMode(.inline)
    .onAppear {
      compass.orient()
      compass.start()
    }
    .onDisappear { compass.stop() }
    // A turn of the screen: a size change for a quarter turn, the device's notice for a half.
    .onGeometryChange(for: CGSize.self, of: { $0.size }) { _ in compass.orient() }
    .onReceive(NotificationCenter.default.publisher(for: UIDevice.orientationDidChangeNotification)) { _ in compass.orient() }
    .onChange(of: compass.heading) { _, heading in
      if let heading { mark = Qibla.mark(heading: heading, last: mark) }
      follow()
    }
    .haptic(.selection, trigger: mark) { _, new in new != nil }
    .haptic(.success, trigger: standing) { Qibla.taps(from: $0, to: $1) }
  }

  // MARK: The pointer

  /// Where the phone stands: a dial whose notch at the top is where the phone points and whose
  /// dot is the Kaaba, going round the ring as the phone turns and meeting the notch, in the
  /// accent, while the phone faces it (`QiblaDial`). Beside it the status, and beneath that the
  /// heading or, past ten degrees, which way to turn and how far.
  /// VoiceOver reads it as one element.
  private var pointer: some View {
    let aligned = standing == .aligned
    return HStack(spacing: WSTokens.Space.md) {
      QiblaDial(offset: compass.heading.map { qibla - $0 }, aligned: aligned)
      VStack(alignment: .leading, spacing: 2) {
        Text(status)
          .role(WSTokens.Role.heading)
          .lineLimit(1).minimumScaleFactor(0.75)
          .foregroundStyle(aligned ? WSTokens.Color.accent : WSTokens.Color.ink1)
        // Always drawn, on one line, so the card keeps its height as north is lost and found.
        Text(detail ?? " ")
          .role(WSTokens.Role.subhead).monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
          .lineLimit(1).minimumScaleFactor(0.75)
      }
      Spacer(minLength: 0)
    }
    .padding(WSTokens.Space.md)
    .glassSurface()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Prayer direction")
    .accessibilityValue(spoken)
    .accessibilityAddTraits(.updatesFrequently)
  }

  // MARK: The map

  /// The height the map opens at, a few hundred kilometers across a phone's map: near enough that
  /// MapKit turns its flat map with the phone, which it will not do zoomed out to a continent, and
  /// far enough that the way reads as a direction from the city.
  fileprivate static let altitude: CLLocationDistance = 1_000_000

  /// The map turned as the phone is held, as Maps turns with its compass: the city at the middle,
  /// the top of the map where the phone points, so the way to the Kaaba lies on the screen as it
  /// lies in the room and turns as the room does. The city's pin in the accent as on the city's
  /// card, the Kaaba's marker, the way between them in the first ink (the accent while the phone
  /// faces it), and the phone's heading as a beam from the city, straight up while the map turns
  /// with the phone and turned to the heading where MapKit holds the map still, a live state.
  /// Zoomed and panned by hand (a turn by hand gives way to the next heading), the beam staying on
  /// the city wherever the map puts it; the compass shows where north is. Before the compass
  /// answers it stands north up.
  private var map: some View {
    let kaaba = CLLocationCoordinate2D(latitude: Qibla.kaabaLatitude, longitude: Qibla.kaabaLongitude)
    let aligned = standing == .aligned
    return MapReader { proxy in
      // Rotation stays among the map's modes: without it MapKit holds the map north up whatever
      // heading the camera is given, which left the map still while the dial turned. Pan too, the
      // heading's camera keeping the center the reader moved it to (`center`) rather than putting
      // the city back at the middle on every reading.
      Map(position: $camera, interactionModes: [.pan, .zoom, .rotate]) {
        MapPolyline(coordinates: [city, kaaba], contourStyle: method == .northAmerica ? .straight : .geodesic)
          .stroke(aligned ? WSTokens.Color.accent : WSTokens.Color.ink1, style: StrokeStyle(lineWidth: WSTokens.hairline * 3, lineCap: .round))
        Marker(place.label, systemImage: "mappin", coordinate: city).tint(WSTokens.Color.accent)
        Marker("Kaaba", systemImage: "cube.fill", coordinate: kaaba).tint(WSTokens.Color.ink1)
      }
      .mapStyle(.standard(pointsOfInterest: .excludingAll))
      .mapControls { MapCompass() }
      // A hand on the map stops it turning with the phone, so a pinch or a pan holds.
      .simultaneousGesture(MagnifyGesture().onChanged { _ in following = false })
      .simultaneousGesture(DragGesture(minimumDistance: WSTokens.Space.sm).onChanged { _ in following = false })
      // The zoom and the center as they stand, kept as the camera turns with the phone.
      .onMapCameraChange(frequency: .continuous) { context in
        altitude = context.camera.distance
        mapHeading = context.camera.heading
        center = context.camera.centerCoordinate
      }
      // The beam drawn over the map rather than on it, from the city wherever the map puts it:
      // straight up while the map turns with the phone, and turned by whatever the map has not.
      .overlay {
        if let heading = compass.heading {
          GeometryReader { frame in
            let middle = CGPoint(x: frame.size.width / 2, y: frame.size.height / 2)
            let at = proxy.convert(city, to: .local) ?? middle
            Beam()
              .rotationEffect(.degrees(Self.short(heading - mapHeading)))
              .offset(x: at.x - middle.x, y: at.y - middle.y)
          }
          .allowsHitTesting(false)
        }
      }
    }
    // The whole way, from the city to the Kaaba, in one view; and once the map stands still, the
    // city again, turning with the phone.
    .overlay(alignment: .bottomTrailing) {
      HStack(spacing: WSTokens.Space.xs) {
        Button("Whole way", systemImage: "arrow.up.left.and.arrow.down.right") { wholeWay() }
          .labelStyle(.iconOnly)
          .floatingControl(round: true)
        if !following {
          Button("Back to \(place.label)", systemImage: "location.fill") { recenter() }
            .labelStyle(.iconOnly)
            .floatingControl(round: true)
        }
      }
      .padding(WSTokens.Space.sm)
    }
    .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .glassSurface()
    .frame(maxHeight: .infinity)
    .accessibilityLabel("Map of the way from \(place.label) to the Kaaba, turned to where the phone points")
  }

  /// The city and the Kaaba both in view, the map held still and north up.
  private func wholeWay() {
    following = false
    let kaaba = MKMapPoint(CLLocationCoordinate2D(latitude: Qibla.kaabaLatitude, longitude: Qibla.kaabaLongitude))
    let here = MKMapPoint(city)
    let both = MKMapRect(x: min(kaaba.x, here.x), y: min(kaaba.y, here.y), width: abs(kaaba.x - here.x), height: abs(kaaba.y - here.y))
    let room = max(both.width, both.height) * 0.15
    withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) {
      camera = .rect(both.insetBy(dx: -room, dy: -room))
    }
  }

  /// Back to the city at the opening height, turning with the phone again.
  private func recenter() {
    center = nil
    altitude = Self.altitude
    following = true
    follow()
  }

  /// An angle as the short way round, -180 to 180.
  private static func short(_ degrees: Double) -> Double {
    let d = (degrees + 540).truncatingRemainder(dividingBy: 360) - 180
    return d
  }

  /// The camera set to the phone's heading over where the reader left the map (the city until it
  /// is panned), at the reader's zoom, at each reading
  /// and with no easing: an animation begun again at every reading never finished, so the map
  /// stood behind the phone by most of one.
  private func follow() {
    guard following, let heading = compass.heading else { return }
    camera = .camera(MapCamera(centerCoordinate: center ?? city, distance: altitude, heading: heading, pitch: 0))
  }

  // MARK: Words

  private var status: String {
    guard let difference else { return compass.guidance }
    return Qibla.status(difference)
  }

  private var turnWords: String? {
    guard let heading = compass.heading else { return nil }
    switch Qibla.turn(heading: heading, qibla: qibla) {
    case .left: return String(localized: "Turn left")
    case .right: return String(localized: "Turn right")
    case .none: return nil
    }
  }

  /// Past ten degrees, which way to turn and how far ("Turn left, 40° off"); else the heading;
  /// before north is found and while the reading is rough, what to do about it.
  private var detail: String? {
    if let advice = compass.advice { return advice }
    guard let heading = compass.heading, let difference else { return nil }
    if Qibla.saysTurn(difference), let turnWords { return String(localized: "\(turnWords), \(Int(difference))° off") }
    return String(localized: "Heading \(Int(heading))°")
  }

  /// What VoiceOver says of the pointer: the status, and past ten degrees, how far off and which way.
  private var spoken: String {
    guard let difference else { return [status, compass.advice].compactMap { $0 }.joined(separator: ". ") }
    let words = Qibla.saysTurn(difference) && turnWords != nil
      ? String(localized: "\(status), \(Int(difference)) degrees off. \(turnWords ?? "").")
      : status
    return [words, compass.advice].compactMap { $0 }.joined(separator: " ")
  }
}

/// The way to the Kaaba as a dial, read as a compass is: the notch at the top is where the phone
/// points, and the dot on the ring is the Kaaba, to the right while the phone must turn right and
/// to the left while it must turn left, meeting the notch as the phone faces it, when the ring
/// and the dot take the accent. An arrow turning in place said less: which end led and how far
/// was left were both hard to read at its size. Before north is found the ring stands empty.
private struct QiblaDial: View {
  /// Degrees clockwise from where the phone points to the Kaaba; nil before north is found.
  let offset: Double?
  let aligned: Bool

  private static let side = WSTokens.Space.hit
  private static let line = WSTokens.hairline * 3
  private static let dot = side * 0.24
  private static let notch = side * 0.16

  var body: some View {
    let tone = aligned ? WSTokens.Color.accent : WSTokens.Color.ink1
    ZStack {
      Circle()
        .strokeBorder(aligned ? WSTokens.Color.accent : WSTokens.Color.hairline2, lineWidth: Self.line)
        .padding(Self.dot / 2 - Self.line / 2)
      // Where the phone points: fixed at the top, reaching in from the ring.
      Capsule()
        .fill(tone)
        .frame(width: Self.line, height: Self.notch)
        .offset(y: -(Self.side / 2 - Self.dot / 2 - Self.notch / 2))
      if let offset {
        Circle()
          .fill(tone)
          .frame(width: Self.dot, height: Self.dot)
          .offset(y: -(Self.side / 2 - Self.dot / 2))
          .rotationEffect(.degrees(offset))
      }
    }
    .frame(width: Self.side, height: Self.side)
  }
}

/// Where the phone points, over the map: a beam 24 degrees wide straight up from the middle,
/// where the city stands, a third of the map's height long.
private struct Beam: View {
  var body: some View {
    Canvas { context, size in
      let middle = CGPoint(x: size.width / 2, y: size.height / 2)
      let reach = size.height / 3
      let half = 12.0 * .pi / 180
      var cone = Path()
      cone.move(to: middle)
      cone.addLine(to: CGPoint(x: middle.x - reach * sin(half), y: middle.y - reach * cos(half)))
      cone.addLine(to: CGPoint(x: middle.x + reach * sin(half), y: middle.y - reach * cos(half)))
      cone.closeSubpath()
      context.fill(cone, with: .color(WSTokens.Color.accent.opacity(0.3)))
    }
  }
}

#Preview {
  NavigationStack {
    QiblaView(place: PracticePlace(label: "Denver, CO", latitude: 39.7392, longitude: -104.9903, timeZone: "America/Denver"))
  }
  .previewEnvironment()
}
