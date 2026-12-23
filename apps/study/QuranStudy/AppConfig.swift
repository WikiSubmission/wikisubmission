import Foundation

/// The public address the build carries, from the WikiSubmission app's Config/Env.xcconfig
/// through Info.plist.
enum AppConfig {
  /// The site the build was made against, which serves the Quran's words as an offline pack. A
  /// shipped build keeps its address for life, so the host must keep serving that path.
  static let siteURL = url("WSSiteURL")

  private static func url(_ key: String) -> URL {
    guard let value = Bundle.main.object(forInfoDictionaryKey: key) as? String, !value.isEmpty else {
      fatalError("\(key) is missing. Run `pnpm study env` to write the build's addresses.")
    }
    guard let url = URL(string: value) else { fatalError("\(key) is not a URL.") }
    return url
  }
}
