import Foundation
import Testing
@testable import WikiSubmission

/// The month of fasting held to the days the site names (`packages/practices/src/first-fasts.json`,
/// written from its `astronomy-engine` rule), read from the repository as `RouteTests` reads the
/// link list: the app finds the new moon by Meeus, so a case near the new moon at sunset is where
/// the two could part.
struct FastingMonthTests {
  struct Fixture: Decodable {
    struct City: Decodable {
      let label: String
      let latitude: Double
      let longitude: Double
      let timeZone: String
    }

    struct Case: Decodable {
      let city: String
      let years: Int
      let first: String
      let last: String
      let nearSunset: [Double]?
    }

    let cities: [City]
    let cases: [Case]
  }

  private func fixture() throws -> Fixture {
    let file = URL(fileURLWithPath: #filePath)
      .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
      .appending(path: "packages/practices/src/first-fasts.json")
    return try JSONDecoder().decode(Fixture.self, from: Data(contentsOf: file))
  }

  @Test func theFirstAndLastFastsAreTheSites() throws {
    let fixture = try fixture()
    #expect(!fixture.cases.isEmpty)
    for each in fixture.cases {
      let city = try #require(fixture.cities.first { $0.label == each.city }, "\(each.city)")
      let place = PracticePlace(label: city.label, latitude: city.latitude, longitude: city.longitude, timeZone: city.timeZone)
      let month = FastingMonth.of(place, years: each.years)
      #expect(month?.first == each.first, "\(each.city), \(each.years): first fast")
      #expect(month?.last == each.last, "\(each.city), \(each.years): last fast")
    }
  }

  @Test func theFixtureHoldsANewMoonAtSunset() throws {
    #expect(try fixture().cases.contains { $0.nearSunset?.contains { abs($0) < 1 } ?? false })
  }
}
