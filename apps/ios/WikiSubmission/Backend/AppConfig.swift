import Foundation

/// The public addresses the build carries, from Config/Env.xcconfig through Info.plist.
enum AppConfig {
  static let supabaseURL = url("WSSupabaseURL")
  static let supabaseAnonKey = string("WSSupabaseAnonKey")
  static let aiURL = url("WSAIURL")
  /// Where Auth sends a browser sign-in (Google) back to the app. The browser sheet listens for
  /// this scheme itself, so the app declares no URL type. It must be on production Auth's redirect
  /// allowlist (`GOTRUE_URI_ALLOW_LIST`).
  static let authCallback = URL(string: "org.wikisubmission://auth-callback")!
  /// The site the build was made against, for links and the app's API. A shipped build keeps its
  /// address for life, so the host must keep serving those paths.
  static let siteURL = url("WSSiteURL")
  /// Where a reader writes to us, as the site's map names it (`packages/site`, `contact`).
  static let contactEmail = "contact@wikisubmission.org"
  /// The app's id in the App Store, for its page and for reading the version the Store offers.
  static let appStoreID = "6444260632"
  /// The app's page in the App Store, as the site's map names it (`packages/site`, `appStore`): by
  /// id alone, so it opens in every storefront and outlives the app's name.
  static let appStoreURL = URL(string: "https://apps.apple.com/app/id\(appStoreID)")!
  /// The App Store's page for writing a review of the app.
  static let appStoreReviewURL = URL(string: "https://apps.apple.com/app/id\(appStoreID)?action=write-review")!

  private static func string(_ key: String) -> String {
    guard let value = Bundle.main.object(forInfoDictionaryKey: key) as? String, !value.isEmpty else {
      fatalError("\(key) is missing. Run `pnpm ios env` to write Config/Env.xcconfig.")
    }
    return value
  }

  private static func url(_ key: String) -> URL {
    guard let url = URL(string: string(key)) else { fatalError("\(key) is not a URL.") }
    return url
  }
}
