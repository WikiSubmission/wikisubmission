package org.wikisubmission.android.features.notices

/**
 * A notice's words as the site writes them, a little inline Markdown read into runs: links, bold
 * and italic, every line kept as written, as the iPhone app reads it (`NoticeText`). A link a
 * notice may make is a page of the site, an https address or an email; any other is its words.
 */
object NoticeMarkup {
  /** A stretch of the words, set one way: plain, bold, italic, or a link to `href`. */
  data class Run(val text: String, val bold: Boolean = false, val italic: Boolean = false, val href: String? = null)

  private val link = Regex("""\[([^\]]+)]\(([^)\s]+)\)""")
  private val bold = Regex("""\*\*(.+?)\*\*""")
  private val italic = Regex("""(?<![*\w])[*_](?![*\s])(.+?)(?<![*\s])[*_](?![*\w])""")

  fun runs(text: String): List<Run> {
    val out = mutableListOf<Run>()
    var at = 0
    for (match in link.findAll(text)) {
      if (match.range.first > at) out += styled(text.substring(at, match.range.first))
      val href = match.groupValues[2]
      if (allowed(href)) {
        out += styled(match.groupValues[1]).map { it.copy(href = href) }
      } else {
        out += styled(match.groupValues[1])
      }
      at = match.range.last + 1
    }
    if (at < text.length) out += styled(text.substring(at))
    return out
  }

  /** Whether a notice may link there: a page of the site, an https address or an email. */
  fun allowed(href: String): Boolean =
    (href.startsWith("/") && !href.startsWith("//")) || href.startsWith("https://", ignoreCase = true) || href.startsWith("mailto:", ignoreCase = true)

  private fun styled(text: String): List<Run> {
    val out = mutableListOf<Run>()
    var at = 0
    for (match in bold.findAll(text)) {
      if (match.range.first > at) out += italics(text.substring(at, match.range.first), bold = false)
      out += italics(match.groupValues[1], bold = true)
      at = match.range.last + 1
    }
    if (at < text.length) out += italics(text.substring(at), bold = false)
    return out
  }

  private fun italics(text: String, bold: Boolean): List<Run> {
    val out = mutableListOf<Run>()
    var at = 0
    for (match in italic.findAll(text)) {
      if (match.range.first > at) out += Run(text.substring(at, match.range.first), bold = bold)
      out += Run(match.groupValues[1], bold = bold, italic = true)
      at = match.range.last + 1
    }
    if (at < text.length) out += Run(text.substring(at), bold = bold)
    return out
  }
}
