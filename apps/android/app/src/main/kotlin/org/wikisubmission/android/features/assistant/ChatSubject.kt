package org.wikisubmission.android.features.assistant

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.features.quran.LocalReaderSettings
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** A Library work a conversation is about: its id for the service, its title for the reader. */
data class WorkScope(val id: String, val title: String)

/**
 * What a conversation was begun about, as the iOS app's `ChatSubject` and the site's: one verse
 * (Ask on a verse), one sura (Ask in a sura's menu) or one Library work (Ask on a work).
 */
sealed interface ChatSubject {
  data class Verse(val key: VerseKey) : ChatSubject

  data class Sura(val number: Int) : ChatSubject

  data class Work(val work: WorkScope) : ChatSubject

  companion object {
    /** What the chat is about: a work first, as the service draws on it alone, then a verse, then a sura. */
    fun of(work: WorkScope?, verse: VerseKey?, sura: Int?): ChatSubject? =
      when {
        work != null -> Work(work)
        verse != null -> Verse(verse)
        sura != null -> Sura(sura)
        else -> null
      }

    /**
     * The words a first question is sent with ahead of it where it does not name its verse, as the
     * site's (`aboutVerse`). The service reads them; the bubble does not show them (`split`). They
     * are the wire's words, so they are not translated.
     */
    fun verseLead(key: String): String = "About verse $key: "

    /** The same for a sura, as the site's (`aboutSura`). */
    fun suraLead(number: String): String = "About sura $number: "

    /**
     * A question sent with its subject named ahead of it, split back into the subject and the
     * question as typed; null for a question sent as typed. A kept conversation holds the sent
     * words alone, so this is how its subject is found again, as the site's `splitAbout`.
     */
    fun split(text: String): Pair<ChatSubject, String>? {
      after(::verseLead, text)?.let { (named, question) -> VerseKey.parse(named)?.let { return Verse(it) to question } }
      after(::suraLead, text)?.let { (named, question) ->
        val n = named.toIntOrNull()
        if (n != null && n in 1..114 && n.toString() == named) return Sura(n) to question
      }
      return null
    }

    /** What stands where a lead names its subject, and the question after it; the lead read from the words that write it. */
    private fun after(lead: (String) -> String, text: String): Pair<String, String>? {
      val mark = "\u0001"
      val parts = lead(mark).split(mark)
      if (parts.size != 2 || !text.startsWith(parts[0])) return null
      val rest = text.substring(parts[0].length)
      val end = rest.indexOf(parts[1])
      if (end < 0) return null
      val named = rest.substring(0, end)
      val question = rest.substring(end + parts[1].length)
      if (named.isEmpty() || question.isEmpty()) return null
      return named to question
    }
  }
}

/** The subject's glyph, as search marks a verse and a sura. */
private val ChatSubject.glyph: Int
  get() =
    when (this) {
      is ChatSubject.Verse -> R.drawable.verse_glyph
      is ChatSubject.Sura -> R.drawable.sura_glyph
      is ChatSubject.Work -> R.drawable.document_glyph
    }

/** The thing's name: "Verse 2:255", "Sura 98", or a work's title. */
@Composable
internal fun ChatSubject.name(): String =
  when (this) {
    is ChatSubject.Verse -> stringResource(R.string.verse_named, key.toString())
    is ChatSubject.Sura -> stringResource(R.string.sura_number, number)
    is ChatSubject.Work -> work.title
  }

/** What the chat about the subject is invited with, the title and the empty field alike. */
@Composable
internal fun ChatSubject.askAbout(): String =
  when (this) {
    is ChatSubject.Verse -> stringResource(R.string.ask_about, key.toString())
    is ChatSubject.Sura -> stringResource(R.string.ask_about_sura, number)
    is ChatSubject.Work -> stringResource(R.string.ask_about, work.title)
  }

/** The questions a chat about the subject opens with, as the site's (`verseOpenings`, `suraOpenings`, `WORK_OPENINGS`). */
@Composable
internal fun ChatSubject.openings(): List<String> =
  when (this) {
    is ChatSubject.Verse -> {
      val verse = key.toString()
      listOf(
        stringResource(R.string.explain_verse, verse),
        stringResource(R.string.verse_context, verse),
        stringResource(R.string.verse_related, verse),
        stringResource(R.string.verse_today, verse),
      )
    }
    is ChatSubject.Sura ->
      listOf(
        stringResource(R.string.sura_summary, number),
        stringResource(R.string.sura_themes, number),
        stringResource(R.string.sura_context, number),
        stringResource(R.string.sura_today, number),
      )
    is ChatSubject.Work -> stringArrayResource(R.array.work_openings).toList()
  }

/**
 * What a conversation was begun about, drawn as an attachment is in a message, as the iOS app's
 * `ChatAttachment`: a small card of glass, the kind's glyph in the second ink, the name, and for a
 * sura its title beneath. Before anything is asked it stands over the field with a dismiss, which
 * lets the subject go; once asked it rides above the question that carried it and opens what it
 * names (`open`).
 */
@Composable
internal fun ChatAttachment(subject: ChatSubject, modifier: Modifier = Modifier, open: (() -> Unit)? = null, dismiss: (() -> Unit)? = null) {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val choices by LocalReaderSettings.current.choices.collectAsStateWithLifecycle()
  // Read so the sura's title comes in once the catalog is.
  val chapters by app.catalog.chapters.collectAsStateWithLifecycle()
  val detail = (subject as? ChatSubject.Sura)?.let { chapters.let { _ -> app.catalog.chapter(it.number)?.title(choices.primary) } }?.takeIf { it.isNotEmpty() }
  val name = subject.name()
  val opens = stringResource(R.string.opens_it)
  Row(modifier.glassSurface(), verticalAlignment = Alignment.CenterVertically) {
    Row(
      Modifier
        .then(if (open != null) Modifier.clickable(role = Role.Button, onClickLabel = opens, onClick = open) else Modifier)
        .padding(start = WSTokens.Space.md, end = if (dismiss == null) WSTokens.Space.md else WSTokens.Space.xs * 0, top = WSTokens.Space.sm, bottom = WSTokens.Space.sm),
      horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Icon(painterResource(subject.glyph), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink2.color)
      Column {
        RoleText(name, WSTokens.Role.label, maxLines = 2)
        if (detail != null) RoleText(detail, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 2)
      }
    }
    if (dismiss != null) {
      val label = stringResource(R.string.remove_subject, name)
      Icon(
        painterResource(R.drawable.close),
        contentDescription = null,
        Modifier.padding(end = WSTokens.Space.xs)
          .size(WSTokens.Space.hitSm)
          .clickable(role = Role.Button, onClick = dismiss)
          .semantics { contentDescription = label }
          .padding((WSTokens.Space.hitSm - WSTokens.Icon.sm) / 2),
        tint = WSTokens.Color.ink2.color,
      )
    }
  }
}
