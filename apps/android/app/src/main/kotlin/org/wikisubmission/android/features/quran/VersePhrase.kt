package org.wikisubmission.android.features.quran

import java.text.Normalizer
import org.wikisubmission.android.offline.LocalSearch

/**
 * One phrase of a verse, found by its words, as the site finds it (`phraseSpan` in `@ws/reader`):
 * where an answer's card marks the part of the verse the answer points at.
 */
object VersePhrase {
  /** A word of any script: its letters, the marks set on them, and figures. */
  private val word = Regex("""[\p{L}\p{M}\p{N}]+""")

  private fun words(text: String): List<Pair<String, IntRange>> =
    word.findAll(text).map { LocalSearch.fold(Normalizer.normalize(it.value, Normalizer.Form.NFC)) to it.range }.toList()

  /**
   * Where the phrase first stands, from its first word to its last, or null where the text does not
   * have those words in a row. Only the words are compared, folded as search folds them, so the
   * quotes, dashes, spacing and footnote marks between them may differ from what was copied. Null
   * too where the phrase is more than three quarters of the verse: a mark picks a part out of the
   * rest, and there it would have nothing to stand out from.
   */
  fun range(phrase: String, text: String): IntRange? {
    val sought = words(phrase).map { it.first }
    val held = words(text)
    if (sought.isEmpty() || sought.size * 4 > held.size * 3) return null
    for (at in 0..held.size - sought.size) {
      if (sought.indices.all { held[at + it].first == sought[it] }) return held[at].second.first..held[at + sought.size - 1].second.last
    }
    return null
  }
}
