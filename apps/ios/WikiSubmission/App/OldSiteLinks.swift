import Foundation

/// The old site's addresses the app is handed, kept apart from the site's own paths in
/// `Route.init?(path:)`, as the site keeps them in `apps/web/lib/old-site/`. The association claims
/// `/quran` and every `/quran/` path of one to three characters, so a link made for the old site's
/// reader in those shapes opens here rather than on the site, which would have redirected it: its
/// search (`/quran?q=god`), a verse in the path (`/quran/2:5`, `/quran/2 5`), or a word
/// (`/quran/sin`). Its `/practices/ramadan` is the fasting month. Longer old paths are not claimed,
/// so the site answers them. When the old addresses no longer matter, this file and its calls go
/// together.
extension Route {
  /// The old reader's query: a verse (or the first of a range) in its sura, anything else a search.
  /// Nil for nothing, or a bare number, which names no sura where it gets here.
  static func oldSite(quranQuery raw: String?) -> Route? {
    guard let text = raw?.removingPercentEncoding?.trimmingCharacters(in: .whitespaces),
      !text.isEmpty, !text.allSatisfy(\.isNumber)
    else { return nil }
    if let key = text.wholeMatch(of: /(\d{1,3})[\s:](\d{1,3})(?:-\d{1,3})?/),
      let chapter = Int(key.1), (1...114).contains(chapter), let verse = Int(key.2) {
      return .sura(chapter, verse: VerseKey.numbered(verse, in: chapter))
    }
    return .search(text)
  }

  /// The old site's practices pages with a screen of their own here.
  static func oldSite(practices page: String) -> Route? {
    page == "ramadan" ? .fasting : nil
  }
}
