import Foundation
import Testing
@testable import WikiSubmission

/// A visit in reading history reopens where the site's row opens it, from the list both clients
/// test (`packages/site/src/resume-places.json`): the visit's route is the route of the address
/// the site opens.
@MainActor
struct ResumeTests {
  private struct Places: Decodable {
    struct Place: Decodable {
      let kind: HistoryKind
      let ref: String
      let reached: String?
      let progress: Double?
      let opens: String
    }
    let visits: [Place]
  }

  @Test func aVisitReopensWhereTheSiteDoes() throws {
    let file = URL(fileURLWithPath: #filePath)
      .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
      .appending(path: "packages/site/src/resume-places.json")
    let places = try JSONDecoder().decode(Places.self, from: Data(contentsOf: file))
    #expect(!places.visits.isEmpty)
    for p in places.visits {
      var visit = Visit(id: UUID(), kind: p.kind, ref: p.ref, startedAt: .now, lastAt: .now, seconds: 60)
      visit.reached = p.reached
      visit.progress = p.progress
      let route = try #require(Route(path: p.opens), "\(p.opens) opens in the app")
      #expect(visit.route(Catalog.shared) == route, "\(p.kind) \(p.ref) \(p.reached ?? "")")
    }
  }
}
