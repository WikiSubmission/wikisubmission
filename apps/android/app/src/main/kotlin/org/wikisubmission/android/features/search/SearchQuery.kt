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

    /**
     * The label after its sura's name, as a passage's heading says it. The label stands in a direction
     * of its own (a left-to-right isolate), since digits that follow Arabic letters take their
     * direction: after a name in Persian, Urdu or Arabic a range, whose hyphen parts it into two
     * numbers, read from the right ("4-112:1" for 112:1-4).
     */
    fun heading(name: String?): String = listOfNotNull(name, "\u2066$label\u2069").joinToString(", ")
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

  /**
   * The words a text search looks for: folded as the database folds them (`fold`), at most twelve,
   * none if together shorter than two letters. Never lowercased first: that makes a typed İ an i
   * with a combining dot, which the database's fold leaves alone and no verse holds.
   */
  fun words(text: String): List<String> {
    val words = fold(text).split(Regex("""\s+""")).filter { it.isNotEmpty() }.take(12)
    return if (words.joinToString("").length < 2) emptyList() else words
  }

  /** The words as the results show them: without the quotes that ask for a whole word. */
  fun shown(words: List<String>): List<String> = words.map { it.trim('"') }.filter { it.isNotEmpty() }

  /**
   * As the database folds text for search (`search_fold`): curly quotes made straight, İ and ı as
   * a plain i, then lowercase, the same as `LocalSearch.fold`. Lowercasing first made İ an i with a
   * combining dot, which matched nothing the database folded.
   */
  fun fold(text: String): String = org.wikisubmission.android.offline.LocalSearch.fold(text)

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

  /** The marks around the words the ranked search matched in a place's text, as the database sets them. */
  const val MARK_OPEN = '\u27E6'
  const val MARK_CLOSE = '\u27E7'

  /** A place's words without the marks. */
  fun unmarked(text: String): String = text.filter { it != MARK_OPEN && it != MARK_CLOSE }

  private val sentenceEnd = Regex("""[.!?]["'\u201D\u2019)\]\u27E7*]*$""")
  private val notAnEnd = Regex("""^(?i:[A-Z]|e\.g|i\.e|cf|vs|dr|mr|mrs|ms|st|vol|ch|app|pp?)\.$""")
  private val listNumber = Regex("""\(?\d{1,3}[.)]""")

  /** A word that ends a sentence (`contextSpan`); an abbreviation or an initial ends none. */
  fun endsSentence(word: String): Boolean =
    sentenceEnd.containsMatchIn(word) && !notAnEnd.matches(word) && !word.endsWith("...") && !word.endsWith("\u2026")

  /**
   * Which words to show around the match, as the iOS app's `span` (`contextSpan`): its sentence
   * from the start and as many whole sentences as fit in `length` words, a match far into a long
   * sentence opening on at least `before` words ahead of it. `start` and `end` say whether the
   * text's own first and last words are a sentence's.
   */
  fun span(words: List<String>, hit: Int, before: Int, length: Int, start: Boolean = true, end: Boolean = true): IntRange {
    val n = words.size
    if (n <= length) return 0 until n
    val ends = mutableListOf<Int>()
    for ((i, w) in words.withIndex()) {
      val listed = listNumber.matches(w) && (i == 0 || ends.lastOrNull() == i)
      if ((endsSentence(w) && !listed) || (i == n - 1 && end)) ends += i + 1
    }
    val starts = (if (start) listOf(0) else emptyList()) + ends.filter { it < n }
    val at = maxOf(0, minOf(hit, n - 1))
    val own = starts.lastOrNull { it <= at }
    val snapped = own != null && (at - own).toDouble() <= length / 2.0
    var from = if (snapped) own!! else maxOf(0, minOf(at - before, n - length))
    val after = ends.filter { it > at }
    val to = after.lastOrNull { it <= from + length } ?: after.firstOrNull { it <= from + length + (length + 3) / 4 } ?: minOf(n, from + length)
    if (snapped) {
      for (s in starts.filter { it < from }.reversed()) {
        if (to - s > length) break
        from = s
      }
    } else {
      from = minOf(from, maxOf(own ?: 0, to - length))
    }
    return from until to
  }

  /**
   * A short window of a library passage around its first match, as the iOS app's `window`
   * (`matchWindow`): whole sentences where they fit, an ellipsis where words were left out, a
   * match the window cuts through still marked. A verse is never windowed.
   */
  fun window(text: String, before: Int = 6, length: Int = 32): String {
    var body = text
    val cutBefore = body.startsWith("... ")
    val cutAfter = body.endsWith(" ...")
    if (cutBefore) body = body.drop(4)
    if (cutAfter) body = body.dropLast(4)
    val all = body.split(Regex("""\s+""")).filter { it.isNotEmpty() }
    val hit = maxOf(0, all.indexOfFirst { MARK_OPEN in it })
    val shown = span(all, hit, before, length, start = !cutBefore, end = !cutAfter)
    val from = shown.first
    val to = shown.last + 1
    fun marksOpen(upTo: Int): Boolean =
      all.take(upTo).fold(false) { inside, word ->
        val o = word.lastIndexOf(MARK_OPEN)
        val c = word.lastIndexOf(MARK_CLOSE)
        when {
          o < 0 && c < 0 -> inside
          o >= 0 && c >= 0 -> o > c
          else -> o >= 0
        }
      }
    val words = all.subList(from, maxOf(from, to)).toMutableList()
    if (words.isNotEmpty() && marksOpen(from)) words[0] = MARK_OPEN + words[0]
    if (words.isNotEmpty() && marksOpen(to)) words[words.size - 1] = words.last() + MARK_CLOSE
    return (if (from > 0 || cutBefore) "... " else "") + words.joinToString(" ") + (if (to < all.size || cutAfter) " ..." else "")
  }

  private val notesSplit = Regex("""(?:^|\s+)Footnotes?:\s*""")
  private val trailingNotes = Regex("""\s+Footnotes?\s*(\.\.\.)?\s*$""")

  /**
   * A verse and its notes have different authors, though the index keeps them together: a window
   * whose match falls in a note is the note alone (`versePreview`), and says so.
   */
  fun versePreview(text: String): Pair<String, Boolean> {
    val parts = text.split(notesSplit)
    val verse = parts.first().replace(trailingNotes, " ...").trim()
    val notes = parts.drop(1).map { it.trim() }.filter { it.isNotEmpty() }
    val matched = notes.firstOrNull { MARK_OPEN in it }
    return if (matched != null && MARK_OPEN !in verse) matched to true else verse to false
  }

  /** A footnote's own opening key ("2:238 All five..."), which a result says once, starred. */
  fun droppingKey(text: String): String = text.replace(Regex("""^\*?\d{1,3}:\d{1,3}(-\d{1,3})?\s*"""), "")

  /** Words that name nothing on their own, left out when a query and a title are compared. */
  private val quiet = setOf("the", "a", "an", "of", "and", "in", "on", "to", "for")

  /** A title's or a query's words, folded: lowercase, no marks or possessives, a plural as one. */
  fun topicWords(text: String): List<String> =
    java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFD)
      .replace(Regex("""\p{Mn}+"""), "")
      .lowercase()
      .replace(Regex("""['\u2019]s\b"""), "")
      .split(Regex("""[^\p{L}\p{N}]+"""))
      .filter { it.isNotEmpty() && it !in quiet }
      .map { if (it.length > 3 && it.endsWith("s") && !it.endsWith("ss")) it.dropLast(1) else it }

  /**
   * The topics, themes and figures a query names, as the site's `topicsNamed`: where the query is
   * one, holds one close, or names a weighty word of a short title; the exact name first, then the
   * shorter title, then the most discussed; three at most.
   */
  fun topicsNamed(subjects: List<org.wikisubmission.android.features.topics.Subject>, query: String): List<org.wikisubmission.android.features.topics.Subject> {
    val asked = topicWords(query)
    if (asked.isEmpty() || query.trim().length < 3) return emptyList()
    data class Ranked(val subject: org.wikisubmission.android.features.topics.Subject, val rank: Int, val size: Int)
    return subjects.mapNotNull { t ->
      val title = topicWords(t.title)
      if (title.isEmpty()) return@mapNotNull null
      val titleIn = title.all { it in asked }
      val askedIn = asked.all { it in title }
      val exact = titleIn && askedIn
      val named = askedIn && title.size <= 3 && asked.any { it.length >= 4 }
      val held = titleIn && asked.size <= title.size + 3
      if (!exact && !named && !held) null else Ranked(t, if (exact) 0 else if (held) 1 else 2, title.size)
    }
      .sortedWith(compareBy<Ranked>({ it.rank }, { it.size }, { -it.subject.positions }))
      .take(3)
      .map { it.subject }
  }

  /** Queries worth trying in a scope (`scopeExamples`): the Quran's own in Scripture, each section's where the site has them, Everything's elsewhere. */
  fun examples(scope: String): List<String> =
    when (scope) {
      "scripture" -> examples
      "books" -> listOf("gematrical value", "initials", "Sura 74")
      "archives" -> listOf("the code 19", "messenger of the covenant", "Ramadan", "zakat")
      "community" -> listOf("dowry", "prayer times", "hijab")
      else -> listOf("What happens after death?", "mercy", "2:255", "the number 19", "contact prayers")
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

  /**
   * What SubmissionAI is asked where no topic goes by the words typed, as the site's `askTopic`:
   * the words as they stand where they already ask something, else a question about them.
   */
  fun askTopic(text: String): String {
    val words = text.trim().replace(Regex("""\s+"""), " ")
    return if (asksQuestion(words)) words else "What does the Quran teach about $words?"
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
