import CoreLocation
import Testing
@testable import WikiSubmission

/// When a first launch asks for the city (`LocationAccess.asksCity`).
struct CityAskedTests {
  private let place = PracticePlace(label: "Tucson, AZ", latitude: 32.2, longitude: -110.9, timeZone: "America/Phoenix")

  @Test func asksWhereThereIsNone() {
    #expect(LocationAccess.asksCity(place: nil, follows: false, status: .denied))
  }

  /// A reinstall: the account brings the city back, and iOS has forgotten the permission.
  @Test func asksWhereTheAccountBroughtOneBack() {
    #expect(LocationAccess.asksCity(place: place, follows: false, status: .notDetermined))
    #expect(LocationAccess.asksCity(place: place, follows: false, status: .authorizedWhenInUse))
  }

  @Test func leavesOneThatFollowsThePhoneOrWasRefused() {
    #expect(!LocationAccess.asksCity(place: place, follows: true, status: .authorizedWhenInUse))
    #expect(!LocationAccess.asksCity(place: place, follows: false, status: .denied))
  }
}
