package org.wikisubmission.android.features.quran

/** How a verse is quoted on the Quran's front, as the iOS app's `Quotation`. */
object Quotation {
  /**
   * Words in quotation marks, unless they open on a mark of their own (a verse that begins as
   * speech), which would stand doubled. A right to left text is embedded as right to left
   * (U+202B, closed by U+202C), so the marks open at its right edge and close at its left.
   */
  fun marks(text: String, rightToLeft: Boolean = false): String {
    val opensQuoted = text.startsWith("“") || text.startsWith("\"")
    val quoted = if (opensQuoted) text else "“$text”"
    return if (rightToLeft) "‫$quoted‬" else quoted
  }
}
