// swift-tools-version:5.9
import PackageDescription

let package = Package(
  name: "WSTokens",
  platforms: [.iOS(.v16), .macOS(.v13)],
  products: [.library(name: "WSTokens", targets: ["WSTokens"])],
  targets: [.target(name: "WSTokens")]
)
