package org.wikisubmission.android.features.quran

import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.staticCompositionLocalOf
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import org.wikisubmission.android.app.LocalStore

/**
 * What a verse card shows with the translation read, as the iOS app's `Additional`: beneath it
 * the Arabic, its transliteration, or another translation; and with the Arabic its word by word,
 * which sets the Arabic as its words, each over its meaning, in the line's place. Kept as its id,
 * "words", "arabic", "transliteration" or a translation's key, as iOS keeps it.
 */
sealed interface Additional {
  val id: String

  data object Words : Additional {
    override val id = "words"
  }

  data object Arabic : Additional {
    override val id = "arabic"
  }

  data object Transliteration : Additional {
    override val id = "transliteration"
  }

  data class Other(val translation: Translation) : Additional {
    override val id: String get() = translation.column
  }

  companion object {
    fun of(id: String): Additional? =
      when (id) {
        "words" -> Words
        "arabic" -> Arabic
        "transliteration" -> Transliteration
        else -> Translation.of(id)?.let(::Other)
      }
  }
}

/** How the Quran is read: verse by verse in cards, or as running prose, as the iOS app's `ReadingMode`. */
enum class ReadingMode(val id: String) {
  Reading("reading"),
  Verses("verses"),
}

/**
 * The reader's choices, as the iOS app's `ReaderSettings` holds them: the mode (Verses), the
 * translation read (English), the languages beneath it in Verses in the order chosen (the Arabic),
 * what Reading sets beside each paragraph (`pairs`, nothing unless chosen: a set of its own, since
 * the Arabic is on with every card and one set for both would make every book a parallel text),
 * Reading in the original Arabic, the subtitles and footnotes (both on), whether a verse's sheet
 * opens on the verse word by word, as last chosen there, who recites (the reciter chosen, or the
 * dashboard's default, as last read, until one is), and whether a sura recited starts again at its end rather than going on to the next.
 */
data class ReaderChoices(
  val mode: ReadingMode = ReadingMode.Verses,
  val primary: Translation = Translation.English,
  val additional: List<Additional> = listOf(Additional.Arabic),
  val pairs: List<Additional> = emptyList(),
  val original: Boolean = false,
  val subtitles: Boolean = true,
  val footnotes: Boolean = true,
  val sheetWords: Boolean = false,
  val chosenReciter: String? = null,
  val defaultReciter: String = DEFAULT_RECITER,
  val repeats: Boolean = false,
) {
  val reciter: String get() = chosenReciter ?: defaultReciter

  /**
   * What Reading sets beside each paragraph, in the order it stands, as the iOS app's `beside`:
   * the other translations as the menu lists them, then the Arabic and its transliteration.
   * Nothing in Verses, and nothing when Reading is in the original, which stands alone; never the
   * word by word, which is Verses' alone.
   */
  val beside: List<Additional>
    get() {
      if (mode != ReadingMode.Reading || original) return emptyList()
      val others: List<Additional> = Translation.entries.filter { it != primary && Additional.Other(it) in pairs }.map { Additional.Other(it) }
      return others + listOf(Additional.Arabic, Additional.Transliteration).filter { it in pairs }
    }

  /**
   * What Verses sets beneath each verse, in the order it stands, as the site's card has it: the
   * other translations in the order chosen, then the Arabic (or its words) and its
   * transliteration, so a language added later still reads before the Arabic.
   */
  val beneath: List<Additional>
    get() = additional.filterIsInstance<Additional.Other>() +
      listOf(Additional.Words, Additional.Arabic, Additional.Transliteration).filter { it in additional }

  /** The other translations shown with the one read: beneath each verse in Verses, beside each paragraph in Reading. */
  val besides: List<Translation>
    get() = (if (mode == ReadingMode.Verses) additional else beside).filterIsInstance<Additional.Other>().map { it.translation }

  /**
   * Whether the mode read carries `language` with the translation: one question for the menu and
   * the sheet, whose switches are the same in both modes over two sets.
   */
  fun shows(language: Additional): Boolean = language in (if (mode == ReadingMode.Reading) pairs else additional)

  /** `language` turned on or off in the mode read. */
  fun togglingShown(language: Additional): ReaderChoices =
    if (mode != ReadingMode.Reading) toggling(language)
    else copy(pairs = if (language in pairs) pairs - language else pairs + language)

  /** The Arabic beneath each verse. */
  val showsArabic: Boolean get() = mode == ReadingMode.Verses && Additional.Arabic in additional

  /** The Arabic set as its words, each over its meaning, in place of its line. */
  val showsWords: Boolean get() = showsArabic && Additional.Words in additional

  /** Reading's book in the original Arabic. */
  val readsOriginal: Boolean get() = mode == ReadingMode.Reading && original

  /** `language` turned on, at the end, or off. */
  fun toggling(language: Additional): ReaderChoices =
    copy(additional = withArabic(if (language in additional) additional - language else additional + language))

  /** The voice picked in a menu, their language with them. */
  fun reciting(reciter: Reciter): ReaderChoices = copy(chosenReciter = reciter.id).showingLanguageOf(reciter)

  /**
   * The language a voice recites in turned on beneath the verses, where the reader does not show
   * it already, as on iOS: a Persian reciter brings the Persian in, an Arabic one the Arabic, so
   * the words heard stand beside the reader's own. The reader's own language needs nothing.
   */
  fun showingLanguageOf(reciter: Reciter?): ReaderChoices {
    val language = reciter?.language ?: return this
    val wanted =
      if (language == "arabic") Additional.Arabic
      else Translation.of(language)?.takeIf { it != primary }?.let(Additional::Other) ?: return this
    return if (wanted in additional) this else copy(additional = additional + wanted)
  }

  /** Another translation read; it leaves the languages beside it, where it stood among them. */
  fun reading(translation: Translation): ReaderChoices =
    copy(
      primary = translation,
      original = false,
      additional = additional.filter { it != Additional.Other(translation) },
      pairs = pairs.filter { it != Additional.Other(translation) },
    )

  companion object {
    /**
     * `languages` with the Arabic wherever its word by word is: the words are a way of setting
     * the Arabic, so they come with it, the Arabic where the words stood if it was not there.
     */
    fun withArabic(languages: List<Additional>): List<Additional> {
      val at = languages.indexOf(Additional.Words)
      if (at < 0 || Additional.Arabic in languages) return languages
      return languages.toMutableList().apply { add(at, Additional.Arabic) }
    }
  }
}

/**
 * The reader's choices, kept on the phone in the shape the iOS app keeps them, one field at a
 * time, so a field this build cannot read takes its default and the rest stand.
 */
class ReaderSettings(private val store: LocalStore) {
  private val state = MutableStateFlow(read())
  val choices: StateFlow<ReaderChoices> = state

  fun update(change: (ReaderChoices) -> ReaderChoices) {
    val next = change(state.value)
    if (next == state.value) return
    state.value = next
    store.keep(KEY, write(next))
  }

  /** Takes the default the voices name. A voice chosen stands over it. */
  fun takeDefault(voices: List<Reciter>) {
    val id = voices.firstOrNull { it.isDefault }?.id ?: return
    update { it.copy(defaultReciter = id) }
  }

  /** The defaults, as on a fresh install. */
  fun reset() {
    store.forget(KEY)
    state.value = ReaderChoices()
  }

  private fun read(): ReaderChoices {
    val kept = store.record(KEY) as? JsonObject ?: return ReaderChoices()
    fun text(name: String) = runCatching { kept[name]?.jsonPrimitive?.contentOrNull }.getOrNull()
    fun flag(name: String) = runCatching { kept[name]?.jsonPrimitive?.booleanOrNull }.getOrNull()
    val defaults = ReaderChoices()
    // A language this build does not know is left out, not the list.
    fun languages(name: String) = (kept[name] as? JsonArray)?.mapNotNull { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull()?.let(Additional::of) }
    val languages = languages("additional")
    val reciter = text("reciter")?.takeIf { it.isNotEmpty() }
    // Kept before a choice and the default were told apart, the old default is no choice.
    val chosen = flag("reciterChosen") ?: (reciter != DEFAULT_RECITER)
    return ReaderChoices(
      mode = ReadingMode.entries.firstOrNull { it.id == text("mode") } ?: defaults.mode,
      primary = text("primary")?.let(Translation::of) ?: defaults.primary,
      additional = languages?.let(ReaderChoices::withArabic) ?: defaults.additional,
      pairs = languages("pairs")?.filter { it != Additional.Words } ?: defaults.pairs,
      original = flag("original") ?: defaults.original,
      subtitles = flag("subtitles") ?: defaults.subtitles,
      footnotes = flag("footnotes") ?: defaults.footnotes,
      sheetWords = flag("sheetWords") ?: defaults.sheetWords,
      chosenReciter = reciter.takeIf { chosen },
      defaultReciter = reciter.takeIf { !chosen } ?: defaults.defaultReciter,
      repeats = flag("repeats") ?: defaults.repeats,
    )
  }

  private fun write(choices: ReaderChoices): JsonObject =
    JsonObject(
      mapOf(
        "mode" to JsonPrimitive(choices.mode.id),
        "primary" to JsonPrimitive(choices.primary.column),
        "additional" to JsonArray(choices.additional.map { JsonPrimitive(it.id) }),
        "pairs" to JsonArray(choices.pairs.map { JsonPrimitive(it.id) }),
        "original" to JsonPrimitive(choices.original),
        "subtitles" to JsonPrimitive(choices.subtitles),
        "footnotes" to JsonPrimitive(choices.footnotes),
        "sheetWords" to JsonPrimitive(choices.sheetWords),
        "reciter" to JsonPrimitive(choices.reciter),
        "reciterChosen" to JsonPrimitive(choices.chosenReciter != null),
        "repeats" to JsonPrimitive(choices.repeats),
      ),
    )

  companion object {
    const val KEY = "reader_settings"
  }
}

/** The translation read, in which every sura is named and every verse quoted, as on iOS. */
@Composable
fun readingIn(): Translation = LocalReaderSettings.current.choices.collectAsState().value.primary

/** The reader's choices, which every screen that shows a verse or a sura's name reads. */
val LocalReaderSettings = staticCompositionLocalOf<ReaderSettings> { error("No reader settings provided") }
