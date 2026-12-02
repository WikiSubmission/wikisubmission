import Testing
@testable import WikiSubmission

/// How Explore's communities row orders its areas and what each holds, the person's own first.
@MainActor struct CommunityOrderTests {
  private static func community(_ id: String, _ country: String, _ area: String, at: (Double, Double)? = nil) -> Community {
    Community(
      id: id, name: id, locality: id, region: "", country: country, area: area, description: "", imageUrl: "",
      latitude: at?.0, longitude: at?.1, meetups: [], disclaimer: nil
    )
  }

  private static let toronto = community("toronto", "CA", "canada", at: (43.65, -79.38))
  private static let vancouver = community("vancouver", "CA", "canada", at: (49.28, -123.12))
  private static let tucson = community("tucson", "US", "united_states", at: (32.22, -110.97))
  private static let chicago = community("chicago", "US", "united_states", at: (41.88, -87.63))
  private static let all = [toronto, vancouver, tucson, chicago]

  private static func place(_ latitude: Double, _ longitude: Double) -> PracticePlace {
    PracticePlace(label: "Here", latitude: latitude, longitude: longitude, timeZone: "UTC")
  }

  @Test func keepsTheAreasOrderWhereNothingPlacesThePerson() {
    let areas = Community.byNearness(Self.all, to: nil, own: nil, country: nil)
    #expect(areas.map(\.title) == ["United States", "Canada"])
  }

  @Test func leadsWithTheAreaOfThePhonesRegion() {
    let areas = Community.byNearness(Self.all, to: nil, own: nil, country: "ca")
    #expect(areas.map(\.title) == ["Canada", "United States"])
  }

  /// Near Detroit, Toronto stands nearer than Chicago: Canada leads, its nearest first.
  @Test func leadsWithTheAreaNearestTheKeptCity() {
    let areas = Community.byNearness(Self.all, to: Self.place(42.33, -83.05), own: nil, country: "US")
    #expect(areas.map(\.title) == ["Canada", "United States"])
    #expect(areas[0].items.map(\.id) == ["toronto", "vancouver"])
    #expect(areas[1].items.map(\.id) == ["chicago", "tucson"])
  }

  @Test func leadsWithThePersonsOwnCommunityWhereverTheyAre() {
    let areas = Community.byNearness(Self.all, to: Self.place(42.33, -83.05), own: "tucson", country: "CA")
    #expect(areas.map(\.title) == ["United States", "Canada"])
    #expect(areas[0].items.map(\.id) == ["tucson", "chicago"])
  }
}
