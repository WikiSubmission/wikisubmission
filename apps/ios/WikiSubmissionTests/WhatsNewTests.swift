import Foundation
import Testing
@testable import WikiSubmission

/// Which edition rises after an update: the newest published one at or under the build's version
/// and above the one last shown, once.
@MainActor struct WhatsNewTests {
  private func edition(_ version: String, published: Bool = true, features: Int = 1) -> WhatsNewStore.Edition {
    WhatsNewStore.Edition(
      id: version, version: version, title: "", publishedAt: published ? "2026-11-24T00:00:00Z" : nil,
      features: (0..<features).map {
        WhatsNewStore.Feature(id: "\(version)-\($0)", title: "A", body: "B", symbol: "sparkles", imageURL: nil, href: nil)
      }
    )
  }

  @Test func versionsCompareByTheirNumbers() {
    #expect(WhatsNew.isNewer("4.10", than: "4.9"))
    #expect(!WhatsNew.isNewer("4.5", than: "4.5.0"))
    #expect(!WhatsNew.isNewer("4.4", than: "4.5"))
    #expect(WhatsNew.isNewer("4.5", than: nil))
    #expect(WhatsNew.parts("4.5 (2469)") == [4, 5, 0])
    #expect(WhatsNew.parts("beta") == nil)
  }

  /// Three versions skipped: one sheet, the newest.
  @Test func onlyTheNewestRises() {
    let all = [edition("4.5"), edition("4.4"), edition("4.3")]
    #expect(WhatsNew.next(all, build: "4.5", seen: "4.2")?.version == "4.5")
  }

  @Test func nothingRisesTwice() {
    let all = [edition("4.5"), edition("4.4")]
    #expect(WhatsNew.next(all, build: "4.5", seen: "4.5") == nil)
    #expect(WhatsNew.next(all, build: "4.5.1", seen: "4.5") == nil)
  }

  /// An edition for a later version waits for that build, whatever the device kept.
  @Test func aLaterVersionWaits() {
    let all = [edition("4.6"), edition("4.5")]
    #expect(WhatsNew.next(all, build: "4.5", seen: "4.4")?.version == "4.5")
    #expect(WhatsNew.next([edition("4.6")], build: "4.5", seen: nil) == nil)
  }

  @Test func aDraftOrAnEmptyOneNeverRises() {
    #expect(WhatsNew.next([edition("4.5", published: false)], build: "4.5", seen: nil) == nil)
    #expect(WhatsNew.next([edition("4.5", features: 0)], build: "4.5", seen: nil) == nil)
  }

  /// An install from before the app kept what it showed is shown the newest once.
  @Test func anOlderInstallIsShownTheNewest() {
    #expect(WhatsNew.next([edition("4.5"), edition("4.4")], build: "4.5", seen: nil)?.version == "4.5")
  }
}
