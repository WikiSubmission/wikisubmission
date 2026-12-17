import Foundation
import WSTokens

/// One phrase of a verse, found by its words, as the site finds it (`phraseSpan` in
/// `@ws/reader`): where an answer's card marks the part of the verse the answer points at.
enum VersePhrase {
  /// A word of any script: its letters, the marks set on them, and figures.
  private static let word = try! NSRegularExpression(pattern: #"[\p{L}\p{M}\p{N}]+"#)

  private static func words(of text: String) -> [(word: String, range: NSRange)] {
    let whole = text as NSString
    return word.matches(in: text, range: NSRange(location: 0, length: whole.length)).map {
      (LocalSearch.fold(whole.substring(with: $0.range).precomposedStringWithCanonicalMapping), $0.range)
    }
  }

  /// Where the phrase first stands, from its first word to its last, or nil where the text does not
  /// have those words in a row. Only the words are compared, folded as search folds them, so the
  /// quotes, dashes, spacing and footnote marks between them may differ from what was copied. Nil too
  /// where the phrase is more than three quarters of the verse: a mark picks a part out of the
  /// rest, and there it would have nothing to stand out from.
  static func range(of phrase: String, in text: String) -> NSRange? {
    let sought = words(of: phrase).map(\.word)
    let held = words(of: text)
    guard !sought.isEmpty, sought.count * 4 <= held.count * 3 else { return nil }
    for at in 0...(held.count - sought.count)
    where sought.indices.allSatisfy({ held[at + $0].word == sought[$0] }) {
      return NSUnionRange(held[at].range, held[at + sought.count - 1].range)
    }
    return nil
  }

  /// The text with the phrase in the accent on its wash, as `highlighted` marks a word; as it was
  /// where there is no phrase or the text does not hold it.
  static func marking(_ phrase: String?, in text: AttributedString) -> AttributedString {
    guard let phrase, let found = range(of: phrase, in: String(text.characters)), let range = Range(found, in: text)
    else { return text }
    var out = text
    out[range].foregroundColor = WSTokens.Color.accent
    out[range].backgroundColor = WSTokens.Color.accentWash
    return out
  }
}
