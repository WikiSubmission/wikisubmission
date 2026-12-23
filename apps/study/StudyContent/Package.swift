// swift-tools-version:6.0
import PackageDescription

// The phone's copy of the Quran's words: the `quran` offline pack, fetched from the site and kept
// in SQLite, and the reads Quran Study makes of it. The database and the pack's importer are the
// WikiSubmission app's own two files, linked into Sources/StudyContent, so both apps compile one
// source and hold a pack to the contract the same way. It builds on a Mac, so `swift test` runs
// the import and the reads without a simulator.
let package = Package(
  name: "StudyContent",
  platforms: [.iOS(.v17), .macOS(.v14)],
  products: [.library(name: "StudyContent", targets: ["StudyContent"])],
  dependencies: [.package(path: "../StudyKit")],
  targets: [
    .target(name: "StudyContent", dependencies: ["StudyKit"]),
    .testTarget(name: "StudyContentTests", dependencies: ["StudyContent", "StudyKit"]),
  ]
)
