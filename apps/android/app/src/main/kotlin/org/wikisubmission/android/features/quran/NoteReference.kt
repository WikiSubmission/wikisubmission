package org.wikisubmission.android.features.quran

import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalContext
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.backend.AppConfig

/**
 * A footnote's text cut into plain runs and what it cites, as the iOS app's `NoteReference` and
 * the site's footnote links read it: a verse ("3:54-55", "Verse 2" within the note's own sura),
 * an appendix ("Appendices 1 & 15") or the introduction. A well formed key no sura has (9:128) and
 * a book of the Bible's chapter and verse stay plain.
 */
sealed interface NoteReference {
  val text: String

  data class Plain(override val text: String) : NoteReference

  /** A verse, or the first of a range, with the text as the note wrote it. */
  data class Cited(val key: VerseKey, override val text: String) : NoteReference

  data class Appendix(val number: Int, override val text: String) : NoteReference

  data class Introduction(override val text: String) : NoteReference

  companion object {
    /** The appendices the book has (`APPENDIX_COUNT`). */
    const val APPENDIX_COUNT = 38

    private val bible =
      Regex(
        """\b(?:Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Samuel|Kings|Chronicles|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs|Ecclesiastes|Songs?|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|Corinthians|Galatians|Ephesians|Philippians|Colossians|Thessalonians|Timothy|Titus|Philemon|Hebrews|James|Peter|Jude|Revelation)\s*$"""
      )

    /** A number, or a range of two ("12- 14" as the notes sometimes space it). */
    private const val NUMBER = """[0-9]{1,3}(?:\s*-\s*[0-9]{1,3})?"""

    /** What joins the items of a list: a comma, an ampersand, "and", or a semicolon, with spaces. */
    private const val JOIN = """\s*(?:,\s*(?:and|&)?|&|;|\band)\s*"""

    private val scan =
      Regex(
        listOf(
            """(?<intro>\bINTRODUCTION\b|\bIntroduction\b)""",
            """(?<appendix>\bApp(?:endix|endices|\.)\s+(?:[0-9]{1,2}|One)(?:$JOIN[0-9]{1,2})*)""",
            """(?<keys>(?<![0-9:])[0-9]{1,3}\s*:\s*$NUMBER(?:$JOIN(?:[0-9]{1,3}\s*:\s*)?$NUMBER)*(?![0-9]|:[0-9]))""",
            """(?<bare>\b[Vv]erses?\s+[0-9]{1,3}(?:$JOIN[0-9]{1,3})*(?!\s*:\s*[0-9]))""",
          )
          .joinToString("|")
      )
    private val item = Regex("""(?:[0-9]{1,3}\s*:\s*)?[0-9]{1,3}(?:\s*-\s*[0-9]{1,3})?|One""")
    private val appendixHead = Regex("""^App(?:endix|endices|\.)\s+""")
    private val verseHead = Regex("""^[Vv]erses?\s+""")

    /** Whether the sura has the verse: 9:128 and 1:8 are well formed and are not verses. */
    private fun has(chapter: Int, verse: Int) = verse >= 1 && verse <= VerseKey.count(chapter)

    private fun int(text: String) = text.trim().toIntOrNull() ?: 0

    /** The note cut in order; `chapter` is the sura a verse named by its number alone is in. */
    fun cut(text: String, chapter: Int): List<NoteReference> {
      val out = mutableListOf<NoteReference>()
      var from = 0
      fun plain(to: Int) {
        if (to > from) out += Plain(text.substring(from, to))
        from = maxOf(from, to)
      }
      fun link(reference: NoteReference, at: Int) {
        plain(at)
        out += reference
        from = at + reference.text.length
      }
      // The items of a list within a range, past its head ("Appendices ", "verses ").
      fun items(range: IntRange, head: Regex? = null): List<Pair<String, Int>> {
        val skip = head?.find(text.substring(range.first, range.last + 1))?.value?.length ?: 0
        val start = range.first + skip
        return item.findAll(text.substring(start, range.last + 1)).map { it.value to start + it.range.first }.toList()
      }
      for (m in scan.findAll(text)) {
        val groups = m.groups
        when {
          groups["intro"] != null -> link(Introduction(m.value), m.range.first)
          groups["appendix"] != null ->
            for ((piece, at) in items(m.range, appendixHead)) {
              val n = if (piece == "One") 1 else int(piece)
              if (n in 1..APPENDIX_COUNT) link(Appendix(n, piece), at)
            }
          groups["keys"] != null -> {
            // A book of the Bible before the first key makes the whole list its citation.
            val before = text.substring(maxOf(0, m.range.first - 24), m.range.first)
            if (bible.containsMatchIn(before)) continue
            var current = 0
            for ((piece, at) in items(m.range)) {
              val parts = piece.split(":")
              if (parts.size > 1) current = int(parts[0])
              val span = (if (parts.size > 1) parts[1] else parts[0]).split("-").map(::int)
              val first = span[0]
              if (!has(current, first)) continue
              if (span.size > 1 && (span[1] < first || !has(current, span[1]))) continue
              link(Cited(VerseKey(current, first), piece), at)
            }
          }
          groups["bare"] != null ->
            for ((piece, at) in items(m.range, verseHead)) {
              val n = int(piece)
              if (has(chapter, n)) link(Cited(VerseKey(chapter, n), piece), at)
            }
        }
      }
      plain(text.length)
      return out
    }
  }
}

/** Where a link inside a screen opens a place in the app: on the room's own stack. None opens the site. */
val LocalOpen = staticCompositionLocalOf<((Route) -> Unit)?> { null }

/** What a footnote's reference opens where it stands; none leaves the references plain. */
val LocalCitations = staticCompositionLocalOf<((NoteReference) -> Unit)?> { null }

/**
 * The footnotes within open a verse they cite with `onVerse`, as Verses and the sheet do on iOS,
 * and the appendices and the introduction they name on the room's stack (`LocalOpen`).
 */
@Composable
fun Citations(onVerse: (VerseKey) -> Unit, content: @Composable () -> Unit) {
  val context = LocalContext.current
  val site = AppConfig.siteUrl.trimEnd('/')
  val route = LocalOpen.current
  fun document(appendix: Int?) {
    route?.invoke(Route.Document(appendix))
      ?: context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(appendix?.let { "$site/quran/appendices/$it" } ?: "$site/quran/introduction")))
  }
  val open: (NoteReference) -> Unit = { reference ->
    when (reference) {
      is NoteReference.Cited -> onVerse(reference.key)
      is NoteReference.Appendix -> document(reference.number)
      is NoteReference.Introduction -> document(null)
      is NoteReference.Plain -> Unit
    }
  }
  CompositionLocalProvider(LocalCitations provides open, content = content)
}
