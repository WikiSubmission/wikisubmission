import Testing
@testable import WikiSubmission

/// How Explore's communities row orders its areas and what each holds, the person's own first.
@MainActor struct CommunityOrderTests {
  private static func community(
    _ id: String, _ country: String, _ area: String, at: (Double, Double)? = nil, vicinity: String? = nil
  ) -> Community {
    Community(
      id: id, name: id, locality: id, region: "", country: country, area: area, description: "", imageUrl: "",
      latitude: at?.0, longitude: at?.1, meetups: [], disclaimer: nil,
      vicinity: vicinity, timeZone: nil, position: nil, aliases: nil
    )
  }

  private static let regions = [
    Community.Area(id: "united_states", title: "United States", position: 0, countries: ["US"]),
    Community.Area(id: "canada", title: "Canada", position: 1, countries: ["CA"]),
  ]
  private static let toronto = community("toronto", "CA", "canada", at: (43.65, -79.38))
  private static let vancouver = community("vancouver", "CA", "canada", at: (49.28, -123.12))
  private static let tucson = community("tucson", "US", "united_states", at: (32.22, -110.97))
  private static let chicago = community("chicago", "US", "united_states", at: (41.88, -87.63))
  private static let all = [toronto, vancouver, tucson, chicago]

  private static func place(_ latitude: Double, _ longitude: Double) -> PracticePlace {
    PracticePlace(label: "Here", latitude: latitude, longitude: longitude, timeZone: "UTC")
  }

  /// A community's id may hold a hyphen as a vicinity's does, so the rows tell the two apart.
  @Test func tellsAVicinityFromACommunityByTheRows() {
    let greater = Community.Vicinity(id: "greater-toronto", title: "Greater Toronto", position: 0, imageURL: nil)
    let upstate = Self.community("upstate-new-york", "US", "united_states")
    let vaughan = Self.community("vaughan", "CA", "canada", vicinity: "greater-toronto")
    #expect(Community.isVicinity("greater-toronto", vicinities: [greater]))
    #expect(Community.isVicinity("greater-toronto", vicinities: [], in: [upstate, vaughan]))
    #expect(!Community.isVicinity("upstate-new-york", vicinities: [greater], in: [upstate, vaughan]))
  }

  /// A vicinity's foot is read from the nearest of its places and names none of them.
  @Test func namesTheCommunitiesAroundAVicinity() {
    let boston = Self.community("boston", "US", "united_states", at: (42.36, -71.06))
    let near = Community.alsoNear([Self.tucson, Self.chicago], in: Self.all + [boston])
    #expect(near.map(\.id) == ["boston"])
    #expect(Community.alsoNear([Self.tucson], in: Self.all + [boston]).map(\.id) == ["chicago", "boston"])
    #expect(Community.alsoNear([Self.community("unplaced", "US", "united_states")], in: Self.all).isEmpty)
  }

  @Test func keepsTheAreasOrderWhereNothingPlacesThePerson() {
    let areas = Community.byNearness(Self.all, areas: Self.regions, to: nil, own: nil, country: nil)
    #expect(areas.map(\.title) == ["United States", "Canada"])
  }

  @Test func leadsWithTheAreaOfThePhonesRegion() {
    let areas = Community.byNearness(Self.all, areas: Self.regions, to: nil, own: nil, country: "ca")
    #expect(areas.map(\.title) == ["Canada", "United States"])
  }

  /// Near Detroit, Toronto stands nearer than Chicago: Canada leads, its nearest first.
  @Test func leadsWithTheAreaNearestTheKeptCity() {
    let areas = Community.byNearness(Self.all, areas: Self.regions, to: Self.place(42.33, -83.05), own: nil, country: "US")
    #expect(areas.map(\.title) == ["Canada", "United States"])
    #expect(areas.first?.items.map(\.id) == ["toronto", "vancouver"])
    #expect(areas.last?.items.map(\.id) == ["chicago", "tucson"])
  }

  @Test func leadsWithThePersonsOwnCommunityWhereverTheyAre() {
    let areas = Community.byNearness(Self.all, areas: Self.regions, to: Self.place(42.33, -83.05), own: "tucson", country: "CA")
    #expect(areas.map(\.title) == ["United States", "Canada"])
    #expect(areas.first?.items.map(\.id) == ["tucson", "chicago"])
  }

  /// The area that starts open is the one nearest the kept city, whatever the phone's region.
  @Test func opensTheAreaThatLeads() {
    func home(to place: PracticePlace?, own: String? = nil, country: String?) -> String? {
      let ordered = Community.byNearness(Self.all, areas: Self.regions, to: place, own: own, country: country)
      return Community.homeArea(of: ordered, areas: Self.regions, to: place, own: own, country: country)
    }
    #expect(home(to: Self.place(43.7, -79.4), country: "US") == "canada")
    #expect(home(to: Self.place(43.7, -79.4), own: "tucson", country: "CA") == "united_states")
    #expect(home(to: nil, country: "us") == "united_states")
    #expect(home(to: nil, country: "FR") == nil)
  }

  /// The sheet of every community opens on its caller's region, or All, and narrows by the words
  /// typed within it, leaving out a region with nothing found.
  @Test func theDirectoryShowsTheRegionChosen() {
    let regions: [CommunitySearch.Region] = [
      (id: "united_states", title: "United States", items: [Self.tucson, Self.chicago]),
      (id: "canada", title: "Canada", items: [Self.toronto, Self.vancouver]),
    ]
    #expect(CommunitySearch.shown(regions, chosen: nil, words: []).map(\.id) == ["united_states", "canada"])
    #expect(CommunitySearch.shown(regions, chosen: "canada", words: []).map(\.id) == ["canada"])
    let found = CommunitySearch.shown(regions, chosen: nil, words: ["tucson"])
    #expect(found.map(\.id) == ["united_states"])
    #expect(found.first?.items.map(\.id) == ["tucson"])
    #expect(CommunitySearch.shown(regions, chosen: "canada", words: ["tucson"]).isEmpty)
  }

  /// A region's flag stands beside its title where it is one country's own, never on each row.
  @Test func anAreaOfOneCountryCarriesItsFlag() {
    #expect(Community.Area(id: "united_states", title: "United States", position: 0, countries: ["US", "PR"]).flagCountry == "US")
    #expect(Community.Area(id: "turkey", title: "Türkiye", position: 1, countries: ["TR"]).flagCountry == "TR")
    #expect(Community.Area(id: "europe", title: "Europe", position: 2, countries: ["SE", "GB"]).flagCountry == nil)
  }
}
