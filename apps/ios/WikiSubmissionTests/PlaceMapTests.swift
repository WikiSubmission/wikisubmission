import Testing
@testable import WikiSubmission

/// How a place under the map's pin is named, and when it cannot be kept.
struct PlaceMapTests {
  @Test func namesTheCityAndItsRegion() {
    #expect(PlaceMap.name(locality: "Thousand Oaks", district: "Ventura County", region: "California", country: "United States", ocean: nil) == "Thousand Oaks, California")
  }

  @Test func takesTheDistrictWhereThereIsNoCity() {
    #expect(PlaceMap.name(locality: nil, district: "Ventura County", region: "California", country: "United States", ocean: nil) == "Ventura County, California")
  }

  @Test func takesTheCountryBesideARegionAlone() {
    #expect(PlaceMap.name(locality: nil, district: nil, region: "Nunavut", country: "Canada", ocean: nil) == "Nunavut, Canada")
  }

  @Test func saysACityOnceWhereItIsItsOwnRegion() {
    #expect(PlaceMap.name(locality: "Singapore", district: nil, region: "Singapore", country: "Singapore", ocean: nil) == "Singapore")
  }

  /// Over the sea, or where nothing is named, there is no place to keep.
  @Test func namesNothingOverTheSea() {
    #expect(PlaceMap.name(locality: nil, district: nil, region: nil, country: nil, ocean: "Pacific Ocean") == nil)
    #expect(PlaceMap.name(locality: "", district: nil, region: "", country: "", ocean: nil) == nil)
  }
}
