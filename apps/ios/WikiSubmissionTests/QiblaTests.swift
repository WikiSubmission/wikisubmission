import CoreLocation
import Foundation
import Testing
import UIKit
@testable import WikiSubmission

/// The Qibla's two methods as the old app worked them out, and its test for North America, which
/// picks the method for a city until the person picks one.
struct QiblaTests {
  let denver = PracticePlace(label: "Denver, CO", latitude: 39.7392, longitude: -104.9903, timeZone: "America/Denver")
  let london = PracticePlace(label: "London, England", latitude: 51.5074, longitude: -0.1278, timeZone: "Europe/London")

  /// The planar angle, kept as the old app had it rather than corrected.
  @Test func northAmericaIsThePlanarAngle() {
    let bearing = Qibla.bearing(for: denver, method: .northAmerica)
    let formula = abs(atan2(39.8261818 - denver.longitude, 21.4225241 - denver.latitude) * 180 / .pi)
    #expect(bearing == formula)
    #expect((90...110).contains(bearing))
  }

  @Test func worldwideIsTheGreatCircle() {
    let bearing = Qibla.bearing(for: london, method: .worldwide)
    #expect(abs(bearing - 119) < 0.5)
  }

  @Test func worldwideStaysWithinACircle() {
    let bearing = Qibla.bearing(for: denver, method: .worldwide)
    #expect((0..<360).contains(bearing))
  }

  /// True north as iOS gives it, and the offset it stands from magnetic, the short way round.
  @Test func trueNorthIsTakenAsGiven() {
    let north = Qibla.north(trueHeading: 5, magneticHeading: 355, declination: nil)
    #expect(north?.heading == 5)
    #expect(north?.declination == 10)
  }

  /// Before the location fix: the magnetic reading turned by the offset last seen, round the
  /// circle, and nothing where no offset has been seen.
  @Test func magneticStandsInUntilTheFix() {
    #expect(Qibla.north(trueHeading: -1, magneticHeading: 355, declination: 10)?.heading == 5)
    #expect(Qibla.north(trueHeading: -1, magneticHeading: 3, declination: -8)?.heading == 355)
    #expect(Qibla.north(trueHeading: -1, magneticHeading: 355, declination: nil) == nil)
  }

  @Test func northAmericaByItsBounds() {
    #expect(Qibla.isInNorthAmerica(latitude: denver.latitude, longitude: denver.longitude))
    #expect(!Qibla.isInNorthAmerica(latitude: london.latitude, longitude: london.longitude))
  }

  @Test func theCityPicksTheMethodUntilThePersonDoes() {
    #expect(Qibla.method(stored: nil, place: denver) == .northAmerica)
    #expect(Qibla.method(stored: nil, place: london) == .worldwide)
    #expect(Qibla.method(stored: "worldwide", place: denver) == .worldwide)
    #expect(Qibla.method(stored: "north_america", place: london) == .northAmerica)
  }

  @Test func theBearingInWords() {
    #expect(Qibla.point(98) == "E")
    #expect(Qibla.point(350) == "N")
    #expect(Qibla.point(119) == "SE")
  }

  @Test func theWayToTurn() {
    #expect(Qibla.difference(heading: 350, qibla: 10) == 20)
    #expect(Qibla.turn(heading: 130, qibla: 100) == .left)
    #expect(Qibla.turn(heading: 70, qibla: 100) == .right)
    #expect(Qibla.standing(4) == .aligned)
    #expect(Qibla.standing(29) == .close)
    #expect(Qibla.standing(30) == .far)
  }

  /// The heading follows the screen: landscape left and right swap between the interface and
  /// the device.
  @Test func theHeadingFollowsTheScreen() {
    #expect(Compass.deviceOrientation(.portrait) == .portrait)
    #expect(Compass.deviceOrientation(.portraitUpsideDown) == .portraitUpsideDown)
    #expect(Compass.deviceOrientation(.landscapeLeft) == .landscapeRight)
    #expect(Compass.deviceOrientation(.landscapeRight) == .landscapeLeft)
  }

  @Test func theTapComesOnlyCloser() {
    #expect(Qibla.taps(from: nil, to: .veryClose))
    #expect(!Qibla.taps(from: nil, to: .close))
    #expect(Qibla.taps(from: .far, to: .close))
    #expect(!Qibla.taps(from: .close, to: .far))
  }

  /// A mark is reached within four degrees of it, held while the heading wavers past that edge,
  /// and north is one mark from either side.
  @Test func theMarksHold() {
    #expect(Qibla.mark(heading: 31, last: nil) == 1)
    #expect(Qibla.mark(heading: 36, last: 1) == 1)
    #expect(Qibla.mark(heading: 45, last: nil) == nil)
    #expect(Qibla.mark(heading: 57, last: 1) == 2)
    #expect(Qibla.mark(heading: 358, last: 11) == 0)
    #expect(Qibla.mark(heading: 2, last: 11) == 0)
  }

}
