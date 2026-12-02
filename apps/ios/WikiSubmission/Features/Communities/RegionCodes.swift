import Foundation

extension Community {
  /// The postal codes of the states and provinces a community's region names, where the country
  /// has ones people say after a city ("Columbus, OH", "Toronto, ON", "Melbourne, VIC"), as the
  /// site holds them (`apps/web/lib/communities/regions.ts`). A region with none here is said in
  /// full.
  static let regionCodes: [String: [String: String]] = [
    "US": ["Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA", "Colorado": "CO", "Connecticut": "CT", "Delaware": "DE", "District of Columbia": "DC", "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID", "Illinois": "IL", "Indiana": "IN", "Iowa": "IA", "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME", "Maryland": "MD", "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN", "Mississippi": "MS", "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK", "Oregon": "OR", "Pennsylvania": "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", "Tennessee": "TN", "Texas": "TX", "Utah": "UT", "Vermont": "VT", "Virginia": "VA", "Washington": "WA", "West Virginia": "WV", "Wisconsin": "WI", "Wyoming": "WY"],
    "CA": ["Alberta": "AB", "British Columbia": "BC", "Manitoba": "MB", "New Brunswick": "NB", "Newfoundland and Labrador": "NL", "Northwest Territories": "NT", "Nova Scotia": "NS", "Nunavut": "NU", "Ontario": "ON", "Prince Edward Island": "PE", "Quebec": "QC", "Québec": "QC", "Saskatchewan": "SK", "Yukon": "YT"],
    "AU": ["Australian Capital Territory": "ACT", "New South Wales": "NSW", "Northern Territory": "NT", "Queensland": "QLD", "South Australia": "SA", "Tasmania": "TAS", "Victoria": "VIC", "Western Australia": "WA"],
  ]

  /// The region's postal code in its country ("OH" for Ohio), or "" where it has none.
  var regionCode: String { Self.regionCodes[country.uppercased()]?[region.trimmingCharacters(in: .whitespaces)] ?? "" }

  /// The community as the dashboard's table names it: the city with its state's code, or its
  /// state in full where it has no code ("Columbus, OH", "Dubai"), never the city twice.
  var titled: String {
    let after = regionCode.isEmpty ? state : regionCode
    return after.isEmpty ? city : "\(city), \(after)"
  }

  /// Its state in full, or its country where it has none, with the vicinity it is read with
  /// after it, as the dashboard's table sets it: "California (Greater Los Angeles)".
  @MainActor var listedPlace: String {
    let named = region.isEmpty ? countryName : region
    guard let vicinity = Self.vicinities.first(where: { $0.id == self.vicinity }) else { return named }
    return "\(named) (\(vicinity.title))"
  }

  /// Its state as a line says it after its city: its postal code, else its name in full.
  var stateShort: String { regionCode.isEmpty ? state : regionCode }

  /// Where a vicinity's places are, in one line beneath its name, as the site says it
  /// (`vicinityWhere`): the cities and the state they share by its code ("Salt Lake City, UT",
  /// "Los Angeles and Orange County, CA"), and across states each city with its own.
  static func vicinityWhere(_ members: [Community]) -> String {
    let states = members.map(\.stateShort).reduce(into: [String]()) { kept, s in
      if !kept.contains(s) { kept.append(s) }
    }
    if states.count > 1 {
      return Meetup.listed(members.map { $0.stateShort.isEmpty ? $0.city : "\($0.city), \($0.stateShort)" })
    }
    let cities = Meetup.listed(members.map(\.city))
    guard let state = states.first, !state.isEmpty else { return cities }
    return "\(cities), \(state)"
  }
}
