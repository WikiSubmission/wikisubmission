// swift-tools-version:6.0
import PackageDescription

// What Quran Study knows with no screen in front of it: the words studied, the decks and questions
// made of them, what a person has marked, and what they hold of the app's products. It builds on a
// Mac, so `swift test` runs its tests without a simulator.
let package = Package(
  name: "StudyKit",
  platforms: [.iOS(.v17), .macOS(.v14)],
  products: [.library(name: "StudyKit", targets: ["StudyKit"])],
  targets: [
    .target(name: "StudyKit"),
    .testTarget(name: "StudyKitTests", dependencies: ["StudyKit"]),
  ]
)
