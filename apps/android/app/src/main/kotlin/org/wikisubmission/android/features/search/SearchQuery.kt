package org.wikisubmission.android.features.search

import org.wikisubmission.android.features.quran.Chapter
import org.wikisubmission.android.features.quran.NoteReference
import org.wikisubmission.android.features.quran.VerseKey

/**
 * What a query asks for, read as the site and the iOS app read it (`SearchQuery`): a verse or a
 * range, several of them, a sura by number, an appendix, or words.
 */
object SearchQuery {
  /** The examples offered before anything is typed (`EXAMPLES`). */
  val examples = listOf("2:255", "mercy", "36", "1:1-7", "contact prayers")

  /** A verse or a range of verses, "2:255", "1:1-7", "2.255", "97 5" (`parseVerseKey`). */
  data class Reference(val chapter: Int, val first: Int, val last: Int) {
    val isRange: Boolean get() = last != first
    val label: String get() = if (isRange) "$chapter:$first-$last" else "$chapter:$first"
  }

  private val referencePattern = Regex("""^(\d{1,3})(?:\s*[:.]\s*|\s+)(\d{1,3})(?:\s*-\s*(\d{1,3}))?$""")

  fun reference(text: String): Reference? {
    val match = referencePattern.matchEntire(text.trim()) ?: return null
    val chapter = match.groupValues[1].toInt()
    val first = match.groupValues[2].toInt()
    if (chapter !in 1..114 || first < 1) return null
    val last = match.groupValues[3].toIntOrNull() ?: first
    return if (last >= first) Reference(chapter, first, last) else null
  }

  /**
   * Several references, "2:255, 3:18-19; 112:1" (`parseVerseRefs`): every part a reference, at
   * most twenty. A passage set when there is more than one, or any range.
   */
  fun passages(text: String): List<Reference>? {
    val parts = text.split(',', ';').filter { it.isNotBlank() }
    if (parts.isEmpty() || parts.size > 20) return null
    val refs = parts.mapNotNull(::reference)
    if (refs.size != parts.size || !(refs.size > 1 || refs.any { it.isRange })) return null
    return refs
  }

  /** A bare number, 1 to 999; a sura where it is one. */
  fun number(text: String): Int? = text.trim().toIntOrNull()?.takeIf { it in 1..999 }

  private val appendixPattern = Regex("""^appendix\s*(\d{1,2})$""", RegexOption.IGNORE_CASE)

  /** "appendix 19", one the book has. */
  fun appendix(text: String): Int? =
    appendixPattern.matchEntire(text.trim())?.groupValues?.get(1)?.toIntOrNull()?.takeIf { it in 1..NoteReference.APPENDIX_COUNT }

  /**
   * What a query names outright, which submitting it opens with no search: a verse key its verse,
   * a range its first verse, a key past the sura's end the sura; a sura's number the sura;
   * "appendix 19" the appendix. Null for anything to search, a list of references among them.
   */
  fun destination(text: String): Suggestion? {
    val q = text.trim()
    reference(q)?.let { ref ->
      return if (ref.last <= VerseKey.count(ref.chapter)) Suggestion.Verse(VerseKey(ref.chapter, ref.first)) else Suggestion.Sura(ref.chapter)
    }
    number(q)?.takeIf { it in 1..114 }?.let { return Suggestion.Sura(it) }
    appendix(q)?.let { return Suggestion.Appendix(it) }
    return null
  }

  /** The words a text search looks for: lowercased, at most twelve, none if together shorter than two letters. */
  fun words(text: String): List<String> {
    val words = text.lowercase().split(Regex("""\s+""")).filter { it.isNotEmpty() }.take(12)
    return if (words.joinToString("").length < 2) emptyList() else words
  }

  /** The words as the results show them: without the quotes that ask for a whole word. */
  fun shown(words: List<String>): List<String> = words.map { it.trim('"') }.filter { it.isNotEmpty() }

  /** Lowercased with curly quotes made straight, as the database folds text for search. */
  fun fold(text: String): String =
    text.lowercase().replace('‘', '\'').replace('’', '\'').replace('“', '"').replace('”', '"')

  /**
   * A window of a text around the first of `words`, as the site cuts its results (`excerpt`):
   * `before` words ahead of it and `length` in all, an ellipsis where it is cut.
   */
  fun excerpt(text: String, words: List<String>, before: Int = 6, length: Int = 32): String {
    val all = text.split(Regex("""\s+""")).filter { it.isNotEmpty() }
    if (all.size <= length) return all.joinToString(" ")
    val wanted = words.map(::fold)
    val hit = maxOf(0, all.indexOfFirst { word -> wanted.any { fold(word).contains(it) } })
    val start = maxOf(0, minOf(hit - before, all.size - length))
    val end = minOf(all.size, start + length)
    return (if (start > 0) "… " else "") + all.subList(start, end).joinToString(" ") + (if (end < all.size) " …" else "")
  }

  /** Where each of `words` stands in `text`, folded as the search folds, for the wash that marks them. */
  fun ranges(text: String, words: List<String>): List<IntRange> {
    val folded = fold(text)
    val found = mutableListOf<IntRange>()
    for (word in words.map(::fold).filter { it.length >= 2 }) {
      var from = folded.indexOf(word)
      while (from >= 0) {
        found += from until from + word.length
        from = folded.indexOf(word, from + word.length)
      }
    }
    return found
  }

  /**
   * Whether the words read as a question, as the iOS app's `asksQuestion`: they end with a
   * question mark, or open with a question's word and run to three words or more.
   */
  fun asksQuestion(text: String): Boolean {
    val trimmed = text.trim()
    if (trimmed.endsWith("?")) return true
    val words = trimmed.lowercase().split(" ").filter { it.isNotEmpty() }
    return words.size >= 3 && words[0] in QUESTION_WORDS
  }

  private val QUESTION_WORDS =
    setOf(
      "who", "what", "why", "how", "when", "where", "which", "whom", "whose", "is", "are", "was", "were",
      "do", "does", "did", "can", "could", "should", "would", "will", "explain", "tell", "define",
      "describe", "compare",
    )
}

/**
 * What the field offers as the person types, first what Enter picks (`suggestionsFor`), as the
 * iOS app's `Suggestion` without the rooms Android has not built: a verse or a passage, a sura by
 * number or name, the introduction and an appendix, the search, and the word alone.
 */
sealed interface Suggestion {
  data class Verse(val key: VerseKey) : Suggestion

  data class Passage(val ref: SearchQuery.Reference) : Suggestion

  data class Sura(val number: Int) : Suggestion

  data class Appendix(val number: Int) : Suggestion

  data object Introduction : Suggestion

  data class Search(val query: String) : Suggestion

  /** The one word searched whole, in quotes, so "read" finds no bread. */
  data class Word(val word: String) : Suggestion

  /** The words asked of SubmissionAI rather than searched. */
  data class Ask(val query: String) : Suggestion

  companion object {
    /** A single word of three letters or more, with no quotes yet, which the search can take whole. */
    fun isOneWord(q: String): Boolean = q.length >= 3 && q.all { it.isLetter() || it == '\'' }

    /**
     * At most ten, as the site's dock offers them: what the words name outright, the search, the
     * word alone where it is one, then what the words name by title.
     */
    fun list(query: String, chapters: List<Chapter>): List<Suggestion> {
      val q = query.trim()
      if (q.isEmpty()) return emptyList()
      val result = mutableListOf<Suggestion>()
      SearchQuery.reference(q)?.let { ref ->
        if (ref.last <= VerseKey.count(ref.chapter)) result += if (ref.isRange) Passage(ref) else Verse(VerseKey(ref.chapter, ref.first))
        result += Sura(ref.chapter)
        return result
      }
      SearchQuery.number(q)?.takeIf { it in 1..114 }?.let { result += Sura(it) }
      SearchQuery.appendix(q)?.let { return listOf(Appendix(it)) }
      // A question is asked first and searched second; other words the other way about.
      result += if (SearchQuery.asksQuestion(q)) listOf(Ask(q), Search(q)) else listOf(Search(q), Ask(q))
      if (isOneWord(q)) result += Word(q)
      result += named(q, chapters).take(5).map { Sura(it.number) }
      if (q.length >= 3 && "introduction".startsWith(q.lowercase())) result += Introduction
      return result.distinct().take(10)
    }

    /** The suras whose names hold the words, in any translation, the Arabic or its sound. */
    fun named(q: String, chapters: List<Chapter>): List<Chapter> {
      val needle = q.trim()
      if (needle.isEmpty()) return emptyList()
      return chapters.filter { c ->
        (c.titles.values + c.titleEnglish + c.titleTransliterated + c.titleArabic).any { it.contains(needle, ignoreCase = true) }
      }
    }
  }
}
