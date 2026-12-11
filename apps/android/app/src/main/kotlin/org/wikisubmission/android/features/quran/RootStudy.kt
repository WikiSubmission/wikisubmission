package org.wikisubmission.android.features.quran

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull

/**
 * A root as the site's root study reads it (`quran_root`): the lexicon's senses, each once in its
 * order, and its forms over the numbered verses, the most used first, as the iOS app's `RootStudy`.
 */
data class RootStudy(val root: String, val senses: List<String>, val forms: List<Form>) {
  /** Words in the numbered verses that use the root, every form counted. */
  val words: Int get() = forms.sumOf { it.words }

  /**
   * One form of the root: the word with its vowel marks folded away, which narrows the verses, how
   * it is usually written, and how often.
   */
  data class Form(val form: String, val spelling: String, val gloss: String, val words: Int, val verses: Int, val meanings: String?)

  companion object {
    /** A root's study from its forms, or null when no word has it. */
    fun of(root: String, rows: List<JsonObject>): RootStudy? {
      val forms =
        rows.map { row ->
          Form(
            form = row.text("form").orEmpty(),
            spelling = row.text("spelling").orEmpty(),
            gloss = row.text("gloss").orEmpty(),
            words = row["words"]?.jsonPrimitive?.longOrNull?.toInt() ?: 0,
            verses = row["verses"]?.jsonPrimitive?.longOrNull?.toInt() ?: 0,
            meanings = row.text("meanings"),
          )
        }
      if (forms.isEmpty()) return null
      return RootStudy(root, senses(forms.firstOrNull { !it.meanings.isNullOrEmpty() }?.meanings), forms)
    }

    /** The lexicon's text as a list of senses, each once, in order, as `senses` in `packages/quran`. */
    fun senses(meanings: String?): List<String> {
      val seen = HashSet<String>()
      return (meanings ?: "").split(';')
        .map { it.trim().split(Regex("\\s+")).filter(String::isNotEmpty).joinToString(" ") }
        .filter { it.isNotEmpty() && seen.add(it.lowercase()) }
    }

    /**
     * A gloss without the punctuation its sentence gave it, as `cleanGloss` in `packages/quran`: the
     * parentheses stay, since they mark words the Arabic implies.
     */
    fun cleanGloss(gloss: String): String = gloss.trim().replace(Regex("[\\s,.;:!?-]+$"), "")
  }
}

/**
 * A numbered verse that uses a root (`quran_root_verses`): the root's words in it by place, the
 * verse in one translation as stored, and its every word, so a page of verses arrives whole. Every
 * row carries how many verses match.
 */
data class RootVerse(val key: VerseKey, val places: Set<Int>, val glosses: List<String>, val body: String, val total: Int, val words: List<Word>) {
  /**
   * The root's glosses as words to mark in the English, as the site marks them: their bracketed
   * helpers dropped, since "(of)" is the translator's and not the verse's.
   */
  val marks: List<String> get() = glosses.flatMap(::glossTerms)

  companion object {
    fun from(row: JsonObject): RootVerse? {
      val chapter = row["chapter_number"]?.jsonPrimitive?.intOrNull ?: return null
      val verse = row["verse_number"]?.jsonPrimitive?.intOrNull ?: return null
      return RootVerse(
        VerseKey(chapter, verse),
        row["word_indexes"]?.jsonArray?.mapNotNull { it.jsonPrimitive.intOrNull }.orEmpty().toSet(),
        row.strings("glosses").filterNotNull(),
        row.text("body").orEmpty(),
        row["total"]?.jsonPrimitive?.longOrNull?.toInt() ?: 0,
        Word.parallel(
          row.strings("verse_arabic"),
          row.strings("verse_transliterated"),
          row.strings("verse_glosses"),
          row.strings("verse_roots"),
          row.strings("verse_gists"),
        ).map { it.copy(gloss = it.gloss?.let(RootStudy::cleanGloss)) },
      )
    }
  }
}

/** A root's verses load this many at a time, as the site's do (`ROOT_VERSES_PAGE`). */
const val ROOT_PAGE = 40

/**
 * A word's gloss as words to find in the English, as the iOS app's `glossTerms`: its bracketed
 * helpers dropped, and its sentence's punctuation; the phrase, and the phrase without a joining
 * word before it ("And they said" as "they said"). Short words are left out, as they would mark
 * too much.
 */
fun glossTerms(gloss: String?): List<String> {
  if (gloss == null) return emptyList()
  val phrase =
    gloss.replace(Regex("[(\\[][^)\\]]*[)\\]]"), " ")
      .split(Regex("\\s+")).filter(String::isNotEmpty).joinToString(" ")
      .trim(',', '.', ';', ':', '!', '?', '-', ' ')
  val terms = mutableListOf(phrase)
  Regex("^(?i:and|so|then|but|or)\\s+(.+)$").find(phrase)?.let { terms += it.groupValues[1] }
  return terms.filter { it.length > 2 }
}

private fun JsonObject.text(column: String): String? = this[column]?.let { (it as? kotlinx.serialization.json.JsonPrimitive)?.contentOrNull }
