// swift-tools-version:6.0
import PackageDescription

// Reads what the old Quran Study app left on a phone. The old app kept a person's marks inside
// its Realm file of the Quran, so this is the one place Realm is linked, and it goes whole once
// no phone still holds that file. A package of its own, so StudyKit's tests never build Realm.
let package = Package(
  name: "StudyLegacy",
  platforms: [.iOS(.v17), .macOS(.v14)],
  products: [.library(name: "StudyLegacy", targets: ["StudyLegacy"])],
  dependencies: [
    .package(path: "../StudyKit"),
    .package(url: "https://github.com/realm/realm-swift", exact: "20.0.6"),
  ],
  targets: [
    .target(
      name: "StudyLegacy",
      dependencies: [
        "StudyKit",
        .product(name: "RealmSwift", package: "realm-swift"),
      ]
    ),
    .testTarget(
      name: "StudyLegacyTests",
      dependencies: [
        "StudyLegacy",
        "StudyKit",
        .product(name: "RealmSwift", package: "realm-swift"),
      ]
    ),
  ]
)
