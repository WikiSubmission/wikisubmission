// Compiled into the app and the widgets (`project.yml`): how a verse is quoted on the Quran's
// front and in the Verse of the day widget.
import Foundation

enum Quotation {
  /// The translations written right to left, by their keys (`Translation` in the app).
  static let rightToLeft: Set<String> = ["persian", "urdu"]

  /// Words in quotation marks, unless they open on a mark of their own (a verse that begins as
  /// speech), which would stand doubled. A right to left text is embedded as right to left
  /// (U+202B, closed by U+202C), so the marks open at its right edge and close at its left
  /// whatever direction the paragraph is given: plain, a Farsi verse's opening mark stood at the
  /// left end of its first line, after the words, and its closing mark at the right of the last.
  static func marks(_ text: String, rightToLeft: Bool) -> String {
    let opensQuoted = text.hasPrefix("\u{201C}") || text.hasPrefix("\"")
    let quoted = opensQuoted ? text : "\u{201C}\(text)\u{201D}"
    return rightToLeft ? "\u{202B}\(quoted)\u{202C}" : quoted
  }
}
