package org.wikisubmission.android.features.quran

/**
 * What is done with verses as words, as the iOS app's `VerseCopy`: what Copy puts on the
 * clipboard, which Share sends and Text holds as it is. Each verse in the book's order whatever
 * order they were chosen in, a blank line between its parts and between verses: the subtitle that
 * stands before it (with Subtitles on), the key and the primary text, the Arabic, the other
 * translations and the transliteration as the settings turn them on, then its footnotes as the
 * book prints them (with Footnotes on). In `reading` a verse carries what Reading shows, the
 * primary text with the texts set beside it, its subtitle and its footnotes.
 */
object VerseCopy {
  fun text(verses: List<Verse>, sura: SuraText, choices: ReaderChoices, reading: Boolean): String =
    verses.sortedWith(compareBy({ it.chapter }, { it.number })).joinToString("\n\n") { verse ->
      val parts = mutableListOf<String>()
      if (choices.subtitles) sura.subtitles[verse.number]?.let(parts::add)
      parts += "[${verse.key}] ${verse.plain}"
      for (language in if (reading) choices.beside else choices.additional) {
        when (language) {
          Additional.Arabic -> parts += verse.arabic
          Additional.Transliteration -> parts += verse.transliterated
          is Additional.Other -> parts += Marks.plain(verse.others[language.translation].orEmpty())
          Additional.Words -> Unit
        }
      }
      if (choices.footnotes) parts += sura.footnotes[verse.number].orEmpty().map { Marks.notePlain(verse.key, it) }
      parts.filter { it.isNotBlank() }.joinToString("\n\n")
    }

  /** Verses known by their words alone, as a search finds them: each its key and its words, plain, in the book's order. */
  fun pairs(verses: Collection<Pair<VerseKey, String>>): String =
    verses.sortedWith(compareBy({ it.first.chapter }, { it.first.verse })).joinToString("\n\n") { (key, text) -> "[$key] ${Marks.plain(text)}" }

  /** The verses as the site names a passage: a run in one sura as "2:255-257", the runs listed. */
  fun label(keys: Collection<VerseKey>): String {
    val runs = mutableListOf<Triple<Int, Int, Int>>()
    for (key in keys.toSortedSet(compareBy({ it.chapter }, { it.verse }))) {
      val last = runs.lastOrNull()
      if (last != null && last.first == key.chapter && last.third + 1 == key.verse) runs[runs.size - 1] = last.copy(third = key.verse)
      else runs += Triple(key.chapter, key.verse, key.verse)
    }
    val named = runs.map { (sura, first, last) -> if (first == last) "$sura:$first" else "$sura:$first-$last" }
    return when (named.size) {
      0 -> ""
      1 -> named[0]
      2 -> "${named[0]} and ${named[1]}"
      else -> named.dropLast(1).joinToString(", ") + ", and " + named.last()
    }
  }
}
