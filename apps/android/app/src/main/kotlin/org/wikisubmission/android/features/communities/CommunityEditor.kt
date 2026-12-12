package org.wikisubmission.android.features.communities

import android.text.format.DateFormat
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.format.TextStyle
import java.util.Locale
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import org.wikisubmission.android.R
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.BarWord
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.FieldRow
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.MenuChoice
import org.wikisubmission.android.design.MenuRow
import org.wikisubmission.android.design.MenuWidth
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.SwitchRow
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.android.features.account.ContributeRefused
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import org.wikisubmission.tokens.style

/**
 * A community as a contributor keeps it, as the iOS app's `CommunityEditor`: its name and its
 * words, whether it is public, its gatherings, the people to reach and the places it gathers, each
 * opening its own form on the sheet's own stack. Every save goes through the site (`Contribute`),
 * which runs the dashboard's action, so what is refused here is refused in the dashboard's words.
 * A list's order is changed from a row's long press (Move up, Move down), as Android keeps a row's
 * other actions. What the dashboard alone does: a new community, its city and area, its picture,
 * linking a person or a place another community already has, the Changes sheet and every removal
 * that is a developer's.
 */
@Composable
fun CommunityEditor(id: String, onClose: () -> Unit) {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val scope = rememberCoroutineScope()
  val notSaved = stringResource(R.string.not_saved)
  var tries by remember { mutableIntStateOf(0) }
  val load by produceState<Load<EditorDraft>>(Load.Waiting, id, tries) { value = Load.of { EditorDraft.read(app, id) } }
  val steps = remember { mutableStateListOf<Step>() }
  var saving by remember { mutableStateOf(false) }
  var refused by remember { mutableStateOf<String?>(null) }

  // A form saves and comes back; what it changed is read again.
  fun pop() {
    steps.removeAt(steps.lastIndex)
    tries++
  }

  val editor =
    Editor(
      community = id,
      saving = saving,
      call = { action, args -> app.contribute.call(action, *args.toTypedArray()) },
      act = { after, work ->
        saving = true
        scope.launch {
          runCatching { work() }.onSuccess { after() }.onFailure { refused = it.message ?: notSaved }
          saving = false
        }
      },
      push = { steps += it },
      pop = ::pop,
      reload = { tries++ },
    )

  BackHandler(steps.isNotEmpty()) { pop() }
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = groundOfGroups) {
    when (val step = steps.lastOrNull()) {
      null -> Main(editor, load, retry = { tries++ }, onClose)
      is Step.Field -> FieldStep(editor, step)
      is Step.Meeting -> GatheringStep(editor, step.form)
      is Step.Contact -> PersonStep(editor, step.person)
      is Step.Spot -> PlaceStep(editor, step.place)
      is Step.Address -> AddressStep(editor, step.added)
    }
  }
  refused?.let { message ->
    AlertDialog(
      onDismissRequest = { refused = null },
      text = { Text(message) },
      confirmButton = { TextButton(onClick = { refused = null }) { Text(stringResource(R.string.ok)) } },
    )
  }
}

/** What every form of the editor is handed: the community, whether a save is under way, and the ways to save and move. */
private class Editor(
  val community: String,
  val saving: Boolean,
  val call: suspend (String, List<JsonElement>) -> JsonObject,
  /** A save, then `after` where it went; a refusal is said once and the form stays. */
  val act: (after: () -> Unit, work: suspend () -> Unit) -> Unit,
  val push: (Step) -> Unit,
  val pop: () -> Unit,
  /** The community read again, after a save made from the editor's own list. */
  val reload: () -> Unit,
) {
  suspend fun send(action: String, vararg args: JsonElement): JsonObject = call(action, args.toList())
}

/** A form on the editor's stack. */
private sealed interface Step {
  /** One field of the community: its words, Save. */
  data class Field(val title: String, val value: String, val key: String, val limit: Int, val paragraph: Boolean) : Step

  class Meeting(val form: GatheringForm) : Step

  class Contact(val person: EditorDraft.Person?) : Step

  class Spot(val place: EditorDraft.Place) : Step

  /** A new place by its address; from a gathering's form, the place made is handed back (`added`). */
  class Address(val added: ((EditorDraft.Place) -> Unit)?) : Step
}

private fun text(value: String) = JsonPrimitive(value)

/** The community as its editor reads it, from the database itself with the reader's own session. */
internal class EditorDraft(val community: Kept, val meetups: List<Gathering>, val contacts: List<Person>, val places: List<Place>) {
  class Kept(val name: String, val description: String, val published: Boolean)

  class Gathering(
    val id: String,
    val name: String?,
    val repeat: String?,
    val weekday: Int?,
    val onDate: String?,
    val nth: Int?,
    val fromDate: String?,
    val startsAt: String?,
    val endsAt: String?,
    val notes: String?,
    val tags: List<String>,
    val locationId: String?,
    val url: String?,
    /** The event of the sun its start is counted from, and the minutes from it, below zero before. */
    val sun: String?,
    val sunOffset: Int?,
  )

  class Person(val id: String, val name: String?, val phone: String?, val email: String?, val instagram: String?, val discord: String?)

  class Place(
    val id: String,
    val name: String?,
    val address: String?,
    val notes: String? = null,
    val website: String? = null,
    val phone: String? = null,
    val email: String? = null,
    val instagram: String? = null,
  ) {
    /** Its label where it has one, else its address, as the page titles a place. */
    val title: String get() = name?.takeIf { it.isNotEmpty() } ?: address.orEmpty()
  }

  companion object {
    private const val MEETUPS = "id,name,repeat,weekday,on_date,nth,from_date,starts_at,ends_at,notes,tags,location_id,position,url,sun,sun_offset"
    private const val PEOPLE = "id,name,phone,email,instagram,discord"
    private const val PLACES = "id,name,address,notes,website,phone,email,instagram"

    suspend fun read(app: WikiSubmissionApp, id: String): EditorDraft {
      val rest = app.account.signedTables() ?: throw ContributeRefused("")
      val kept = rest.rows("communities", "select" to "id,name,description,published", "id" to "eq.$id", "limit" to "1").firstOrNull()?.jsonObject ?: throw NoSuchElementException()
      val meetups = rest.rows("community_meetups", "select" to MEETUPS, "community_id" to "eq.$id", "order" to "position,weekday,starts_at,id")
      val people = rest.rows("community_contacts", "select" to "position,contacts($PEOPLE)", "community_id" to "eq.$id", "order" to "position,contact_id")
      val places = rest.rows("community_locations", "select" to "position,locations($PLACES)", "community_id" to "eq.$id", "order" to "position,location_id")
      return EditorDraft(
        Kept(kept.s("name").orEmpty(), kept.s("description").orEmpty(), (kept["published"] as? JsonPrimitive)?.booleanOrNull == true),
        meetups.map { row ->
          val m = row.jsonObject
          Gathering(
            m.s("id").orEmpty(), m.s("name"), m.s("repeat"), m.i("weekday"), m.s("on_date"), m.i("nth"), m.s("from_date"),
            m.s("starts_at"), m.s("ends_at"), m.s("notes"),
            (m["tags"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull },
            m.s("location_id"), m.s("url"), m.s("sun"), m.i("sun_offset"),
          )
        },
        people.mapNotNull { (it.jsonObject["contacts"] as? JsonObject)?.let { p -> Person(p.s("id").orEmpty(), p.s("name"), p.s("phone"), p.s("email"), p.s("instagram"), p.s("discord")) } },
        places.mapNotNull {
          (it.jsonObject["locations"] as? JsonObject)?.let { p ->
            Place(p.s("id").orEmpty(), p.s("name"), p.s("address"), p.s("notes"), p.s("website"), p.s("phone"), p.s("email"), p.s("instagram"))
          }
        },
      )
    }

    private fun JsonObject.s(name: String) = (this[name] as? JsonPrimitive)?.contentOrNull

    private fun JsonObject.i(name: String) = (this[name] as? JsonPrimitive)?.intOrNull
  }
}

@Composable
private fun Main(editor: Editor, load: Load<EditorDraft>, retry: () -> Unit, onClose: () -> Unit) {
  val draft = (load as? Load.Ready)?.value
  SheetBar(draft?.community?.name.orEmpty(), leading = { BarWord(stringResource(R.string.done), onClose) })
  LoadView(load, retry, Modifier.fillMaxSize()) { d ->
    val nameLabel = stringResource(R.string.name)
    val aboutLabel = stringResource(R.string.about)
    val gathering = stringResource(R.string.ce_gathering)
    val contact = stringResource(R.string.ce_contact)
    Form {
      GroupedSection(
        header = stringResource(R.string.ce_community),
        rows =
          listOf(
            { GroupedRow(nameLabel, value = d.community.name) { editor.push(Step.Field(nameLabel, d.community.name, "name", NAME_LIMIT, paragraph = false)) } },
            {
              GroupedRow(aboutLabel, value = d.community.description.ifEmpty { stringResource(R.string.none) }) {
                editor.push(Step.Field(aboutLabel, d.community.description, "description", ABOUT_LIMIT, paragraph = true))
              }
            },
            {
              val on = d.community.published
              SwitchRow(stringResource(R.string.ce_public), on, enabled = !editor.saving) {
                editor.act(editor.reload) { editor.send("setCommunity", text(editor.community), text("published"), text(if (on) "false" else "true")) }
              }
            },
          ),
      )
      GroupedSection(
        header = stringResource(R.string.cm_gatherings),
        rows =
          d.meetups.mapIndexed { index, meetup ->
            @Composable {
              Ordered(meetup.name?.takeIf { it.isNotEmpty() } ?: gathering, index, d.meetups.size, onClick = { editor.push(Step.Meeting(GatheringForm(meetup, d.places))) }) { to ->
                editor.act(editor.reload) { editor.send("reorderMeetups", text(editor.community), JsonArray(d.meetups.map { it.id }.moved(index, to).map(::text))) }
              }
            }
          } + { AddRow(stringResource(R.string.ce_add_gathering)) { editor.push(Step.Meeting(GatheringForm(null, d.places))) } },
      )
      GroupedSection(
        header = stringResource(R.string.cm_contact_persons),
        rows =
          d.contacts.mapIndexed { index, person ->
            @Composable {
              Ordered(person.name?.takeIf { it.isNotEmpty() } ?: contact, index, d.contacts.size, onClick = { editor.push(Step.Contact(person)) }) { to ->
                editor.act(editor.reload) { editor.send("reorderContacts", text(editor.community), JsonArray(d.contacts.map { it.id }.moved(index, to).map(::text))) }
              }
            }
          } + { AddRow(stringResource(R.string.ce_add_contact)) { editor.push(Step.Contact(null)) } },
      )
      GroupedSection(
        header = stringResource(R.string.ce_places),
        rows = d.places.map { place -> @Composable { GroupedRow(place.title) { editor.push(Step.Spot(place)) } } } + { AddRow(stringResource(R.string.ce_add_place)) { editor.push(Step.Address(null)) } },
      )
    }
  }
}

/** The list with one item moved from `from` to `to`. */
internal fun <T> List<T>.moved(from: Int, to: Int): List<T> = toMutableList().apply { add(to, removeAt(from)) }

/** A form's sections, apart, scrolling within the sheet. */
@Composable
private fun Form(content: @Composable ColumnScope.() -> Unit) {
  Column(
    Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(top = WSTokens.Space.sm, bottom = WSTokens.Space.xl),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    content = content,
  )
}

/** A row of an ordered list: opened by a press, moved up or down from its long press. */
@Composable
private fun Ordered(label: String, index: Int, count: Int, onClick: () -> Unit, move: (Int) -> Unit) {
  var menu by remember { mutableStateOf(false) }
  Box {
    GroupedRow(label, onLongClick = if (count > 1) ({ menu = true }) else null, onClick = onClick)
    Popover(menu, onClose = { menu = false }, width = MenuWidth, trailing = true) {
      if (index > 0) {
        MenuRow(stringResource(R.string.ce_move_up), null, {
          menu = false
          move(index - 1)
        })
      }
      if (index < count - 1) {
        MenuRow(stringResource(R.string.ce_move_down), null, {
          menu = false
          move(index + 1)
        })
      }
    }
  }
}

/** The row that adds a record to a list, as Contacts adds a phone: the plus and its words in the accent. */
@Composable
private fun AddRow(label: String, onClick: () -> Unit) {
  GroupedRow(label, R.drawable.add_glyph, tone = WSTokens.Color.accent, onClick = onClick)
}

/** A form's bar: back at its leading end, Save at its trailing end while there is something to save. */
@Composable
private fun FormBar(editor: Editor, title: String, canSave: Boolean, save: () -> Unit) {
  SheetBar(
    title,
    leading = { BarGlyph(R.drawable.chevron_back, stringResource(R.string.back), onClick = editor.pop) },
    trailing = { BarWord(stringResource(R.string.save), save, enabled = !editor.saving && canSave) },
  )
}

/**
 * A field under its own name, as the iOS app's form `Field`: the name leads the row and stays
 * while the field is empty, so an example in the field ("handle") is never read as what it is.
 */
@Composable
private fun LabeledField(
  title: String,
  value: String,
  onValue: (String) -> Unit,
  prompt: String = "",
  keyboard: KeyboardType = KeyboardType.Text,
  words: Boolean = true,
) {
  Row(
    Modifier.fillMaxWidth().heightIn(min = WSTokens.Space.hit).padding(horizontal = WSTokens.Space.md),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    RoleText(title, WSTokens.Role.body, maxLines = 1)
    BasicTextField(
      value,
      onValue,
      Modifier.weight(1f),
      singleLine = true,
      textStyle = WSTokens.Role.body.style().copy(color = WSTokens.Color.ink1.color, textAlign = TextAlign.End),
      cursorBrush = SolidColor(WSTokens.Color.accent.color),
      keyboardOptions = KeyboardOptions(capitalization = if (words) KeyboardCapitalization.Sentences else KeyboardCapitalization.None, autoCorrectEnabled = words, keyboardType = keyboard),
      decorationBox = { field ->
        Box(contentAlignment = Alignment.CenterEnd) {
          if (value.isEmpty() && prompt.isNotEmpty()) RoleText(prompt, WSTokens.Role.body, Modifier.fillMaxWidth(), tone = WSTokens.Color.ink3, align = TextAlign.End, maxLines = 1)
          field()
        }
      },
    )
  }
}

/** A row naming a choice, which opens the choices beneath it as a menu. */
@Composable
private fun <T> ChoiceField(label: String, chosen: T, choices: List<Pair<T, String>>, choose: (T) -> Unit) {
  var open by remember { mutableStateOf(false) }
  Box {
    GroupedRow(label, value = choices.firstOrNull { it.first == chosen }?.second.orEmpty()) { open = true }
    Popover(open, onClose = { open = false }, width = MenuWidth, trailing = true, scrolls = choices.size > 8) {
      for ((value, words) in choices) {
        MenuChoice(words, null, on = value == chosen, onClick = {
          open = false
          choose(value)
        })
      }
    }
  }
}

/** A way out: its words in the danger's ink, asked once before it acts. */
@Composable
private fun RemoveRow(label: String, ask: String, remove: () -> Unit) {
  var asking by remember { mutableStateOf(false) }
  GroupedSection(rows = listOf({ GroupedRow(label, tone = WSTokens.Color.danger) { asking = true } }))
  if (asking) {
    AlertDialog(
      onDismissRequest = { asking = false },
      title = { Text(ask) },
      confirmButton = {
        TextButton(onClick = {
          asking = false
          remove()
        }) { Text(stringResource(R.string.remove), color = WSTokens.Color.danger.color) }
      },
      dismissButton = { TextButton(onClick = { asking = false }) { Text(stringResource(R.string.cancel)) } },
    )
  }
}

/** One field of the community: its words, Save. The site checks the value; the limit only stops the typing where the site would. */
@Composable
private fun FieldStep(editor: Editor, step: Step.Field) {
  var value by remember(step) { mutableStateOf(step.value) }
  FormBar(editor, step.title, canSave = value != step.value) {
    editor.act(editor.pop) { editor.send("setCommunity", text(editor.community), text(step.key), text(value.trim())) }
  }
  Form {
    GroupedSection(rows = listOf({ FieldRow(value, { value = it.take(step.limit) }, step.title, lines = if (step.paragraph) 4..12 else 1..1) }))
  }
}

/**
 * A gathering's form as it stands, held apart from the form itself, so a place added from it
 * (`AddressSearch`) comes back to the same words: its name, when it falls, its time on the clock
 * or by the sun, where, the link to join, its tags and its notes, as the dashboard's dialog asks.
 */
private class GatheringForm(val meetup: EditorDraft.Gathering?, places: List<EditorDraft.Place>) {
  var name by mutableStateOf(meetup?.name.orEmpty())
  var repeats by mutableStateOf(meetup?.repeat ?: "weekly")
  var weekday by mutableIntStateOf(meetup?.weekday ?: 5)
  var nth by mutableIntStateOf(meetup?.nth ?: 1)
  var date by mutableStateOf(day(if (meetup?.repeat == "once") meetup.onDate else meetup?.fromDate) ?: LocalDate.now())
  var starts by mutableStateOf(clock(meetup?.startsAt) ?: LocalTime.of(13, 0))
  var ends by mutableStateOf(clock(meetup?.endsAt) ?: LocalTime.of(14, 0))
  var hasEnd by mutableStateOf(!meetup?.endsAt.isNullOrEmpty())

  /** Whether it starts on the clock or by the sun, and for the sun how many minutes before or after. */
  var by by mutableStateOf(meetup?.sun?.takeIf { it == "sunrise" || it == "sunset" } ?: "clock")
  var minutes by mutableStateOf(if (by == "clock") "60" else kotlin.math.abs(meetup?.sunOffset ?: 0).toString())
  var side by mutableStateOf(if ((meetup?.sunOffset ?: 0) > 0) "after" else "before")
  var link by mutableStateOf(meetup?.url.orEmpty())
  var place by mutableStateOf(meetup?.locationId.orEmpty())
  var tags by mutableStateOf(meetup?.tags.orEmpty().joinToString(", "))
  var notes by mutableStateOf(meetup?.notes.orEmpty())

  /** The places to choose from: the community's as the form opened, and any added from the form. */
  val choices = mutableStateListOf<EditorDraft.Place>().apply { addAll(places) }

  /** A new gathering once the site has added it: a Save after a later step was refused updates this one. */
  var added: EditorDraft.Gathering? = null

  /** The time as the form opened on it, so a kept gathering saves its time only when it changed. */
  var openedTime: Map<String, String> = timeWords()

  /** Its time, as the dashboard's time fields send it (`TimeDraft`). */
  fun timeWords(): Map<String, String> =
    mapOf(
      "by" to by,
      "starts" to words(starts),
      "ends" to if (by == "clock" && hasEnd) words(ends) else "",
      "minutes" to (minutes.toIntOrNull() ?: 0).coerceIn(0, SUN_LIMIT).toString(),
      "side" to side,
    )

  /** When it falls, as the dashboard's schedule fields send it. */
  fun whenObject(): JsonObject =
    buildJsonObject {
      put("repeat", repeats)
      put("weekday", weekday.toString())
      put("nth", nth.toString())
      put("on_date", if (repeats == "once") date.toString() else "")
      put("from_date", if (repeats == "fortnightly") date.toString() else "")
    }

  fun tagList(): List<String> = tags.split(',').map { it.trim() }.filter { it.isNotEmpty() }

  fun whereObject(): JsonObject =
    buildJsonObject {
      put("value", place)
      put("shown", choices.firstOrNull { it.id == place }?.title.orEmpty())
    }

  /** The link as the site keeps one: https where none was typed (`websiteKept`). */
  fun linked(): String {
    val typed = link.trim()
    val lower = typed.lowercase()
    return if (typed.isEmpty() || lower.startsWith("http://") || lower.startsWith("https://")) typed else "https://$typed"
  }

  companion object {
    /** A date as the database holds it ("2026-11-20"). */
    fun day(words: String?): LocalDate? = words?.let { runCatching { LocalDate.parse(it) }.getOrNull() }

    /** A time of day as the database holds it ("13:00:00"). */
    fun clock(words: String?): LocalTime? = words?.takeIf { it.length >= 5 }?.let { runCatching { LocalTime.parse(it.substring(0, 5)) }.getOrNull() }

    /** A time as the site reads it, "13:00". */
    fun words(time: LocalTime): String = "%02d:%02d".format(time.hour, time.minute)
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun GatheringStep(editor: Editor, form: GatheringForm) {
  val context = LocalContext.current
  val title = stringResource(if (form.meetup == null) R.string.ce_new_gathering else R.string.ce_gathering)
  var pickingDate by remember { mutableStateOf(false) }
  var pickingTime by remember { mutableStateOf<String?>(null) }
  val dates = remember { DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM) }
  val times = remember { DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT) }
  FormBar(editor, title, canSave = form.name.isNotBlank()) { editor.act(editor.pop) { saveGathering(editor, form) } }
  Form {
    GroupedSection(rows = listOf({ LabeledField(stringResource(R.string.name), form.name, { form.name = it.take(MEETUP_NAME_LIMIT) }, stringResource(R.string.ce_name_prompt)) }))
    val whenRows = mutableListOf<@Composable () -> Unit>()
    whenRows += {
      ChoiceField(
        stringResource(R.string.ce_repeats),
        form.repeats,
        listOf(
          "once" to stringResource(R.string.ce_once),
          "daily" to stringResource(R.string.ce_daily),
          "weekly" to stringResource(R.string.ce_weekly),
          "fortnightly" to stringResource(R.string.ce_fortnightly),
          "monthly" to stringResource(R.string.ce_monthly),
        ),
      ) { form.repeats = it }
    }
    when (form.repeats) {
      "once", "fortnightly" ->
        whenRows += {
          GroupedRow(stringResource(if (form.repeats == "once") R.string.ce_date else R.string.ce_first_date), value = form.date.format(dates)) { pickingDate = true }
        }
      "daily" -> Unit
      else -> {
        if (form.repeats == "monthly") {
          whenRows += {
            ChoiceField(
              stringResource(R.string.ce_which),
              form.nth,
              listOf(
                1 to stringResource(R.string.ce_first),
                2 to stringResource(R.string.ce_second),
                3 to stringResource(R.string.ce_third),
                4 to stringResource(R.string.ce_fourth),
                -1 to stringResource(R.string.ce_last),
              ),
            ) { form.nth = it }
          }
        }
        // The database's days of the week count from Sunday, 0, in the Gregorian week.
        whenRows += {
          ChoiceField(stringResource(R.string.ce_day), form.weekday, (0..6).map { it to DayOfWeek.of(if (it == 0) 7 else it).getDisplayName(TextStyle.FULL, Locale.getDefault()) }) {
            form.weekday = it
          }
        }
      }
    }
    GroupedSection(header = stringResource(R.string.ce_when), rows = whenRows)

    val timeRows = mutableListOf<@Composable () -> Unit>()
    timeRows += {
      ChoiceField(
        stringResource(R.string.ce_starts),
        form.by,
        listOf("clock" to stringResource(R.string.ce_on_clock), "sunrise" to stringResource(R.string.ce_by_sunrise), "sunset" to stringResource(R.string.ce_by_sunset)),
      ) { form.by = it }
    }
    if (form.by == "clock") {
      timeRows += { GroupedRow(stringResource(R.string.ce_starts_at), value = form.starts.format(times)) { pickingTime = "starts" } }
      timeRows += { SwitchRow(stringResource(R.string.ce_ends), form.hasEnd) { form.hasEnd = !form.hasEnd } }
      if (form.hasEnd) timeRows += { GroupedRow(stringResource(R.string.ce_ends_at), value = form.ends.format(times)) { pickingTime = "ends" } }
    } else {
      timeRows += {
        LabeledField(stringResource(R.string.ce_minutes), form.minutes, { typed -> form.minutes = typed.filter(Char::isDigit).take(3) }, "0", KeyboardType.Number, words = false)
      }
      timeRows += {
        ChoiceField(stringResource(R.string.ce_of_event), form.side, listOf("before" to stringResource(R.string.ce_before), "after" to stringResource(R.string.ce_after))) { form.side = it }
      }
    }
    GroupedSection(header = stringResource(R.string.ce_time), rows = timeRows)

    GroupedSection(
      header = stringResource(R.string.ce_where),
      rows =
        listOf(
          { ChoiceField(stringResource(R.string.ce_place), form.place, listOf("" to stringResource(R.string.none)) + form.choices.map { it.id to it.title }) { form.place = it } },
          // A place the community has not listed yet is added here and chosen as it lands.
          {
            AddRow(stringResource(R.string.ce_new_place)) {
              editor.push(
                Step.Address { made ->
                  form.choices += made
                  form.place = made.id
                },
              )
            }
          },
          { LabeledField(stringResource(R.string.ce_link), form.link, { form.link = it.take(LINK_LIMIT) }, stringResource(R.string.ce_link_prompt), KeyboardType.Uri, words = false) },
        ),
    )
    GroupedSection(
      footer = stringResource(R.string.ce_tags_note),
      rows =
        listOf(
          { LabeledField(stringResource(R.string.tags), form.tags, { form.tags = it }, stringResource(R.string.ce_tags_prompt)) },
          { FieldRow(form.notes, { form.notes = it.take(MEETUP_NOTES_LIMIT) }, stringResource(R.string.ce_notes), lines = 3..8) },
        ),
    )
    val meetup = form.meetup
    if (meetup != null) {
      RemoveRow(stringResource(R.string.ce_remove_gathering), stringResource(R.string.ce_remove_gathering_ask)) {
        editor.act(editor.pop) { editor.send("removeMeetup", text(meetup.id)) }
      }
    }
  }

  if (pickingDate) {
    val state = rememberDatePickerState(initialSelectedDateMillis = form.date.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())
    DatePickerDialog(
      onDismissRequest = { pickingDate = false },
      confirmButton = {
        TextButton(onClick = {
          state.selectedDateMillis?.let { form.date = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate() }
          pickingDate = false
        }) { Text(stringResource(R.string.ok)) }
      },
      dismissButton = { TextButton(onClick = { pickingDate = false }) { Text(stringResource(R.string.cancel)) } },
    ) { DatePicker(state) }
  }
  pickingTime?.let { which ->
    val at = if (which == "starts") form.starts else form.ends
    val state = rememberTimePickerState(at.hour, at.minute, DateFormat.is24HourFormat(context))
    AlertDialog(
      onDismissRequest = { pickingTime = null },
      confirmButton = {
        TextButton(onClick = {
          val picked = LocalTime.of(state.hour, state.minute)
          if (which == "starts") form.starts = picked else form.ends = picked
          pickingTime = null
        }) { Text(stringResource(R.string.ok)) }
      },
      dismissButton = { TextButton(onClick = { pickingTime = null }) { Text(stringResource(R.string.cancel)) } },
      text = { TimePicker(state) },
    )
  }
}

/** A gathering saved as the iOS app saves it: a new one added whole, a kept one saving what changed. */
private suspend fun saveGathering(editor: Editor, form: GatheringForm) {
  val named = form.name.trim()
  val noted = form.notes.trim()
  val timed = form.timeWords()
  val time = JsonObject(timed.mapValues { text(it.value) })
  val listed = JsonArray(form.tagList().map(::text))
  val url = form.linked()
  val home = text(editor.community)
  val kept = form.meetup ?: form.added
  if (kept == null) {
    val made =
      editor.send(
        "addMeetup",
        home,
        buildJsonObject {
          put("name", named)
          put("time", time)
          put("url", url)
          put("when", form.whenObject())
          put("tags", listed)
          put("where", form.whereObject())
        },
      )
    val id = (made["id"] as? JsonPrimitive)?.contentOrNull ?: return
    // Kept before the notes are sent, so a refusal there leaves one gathering to update.
    form.added =
      EditorDraft.Gathering(
        id, named, form.repeats, form.weekday, null, form.nth, null, timed["starts"], timed["ends"], null, form.tagList(),
        form.place.ifEmpty { null }, url.ifEmpty { null }, null, null,
      )
    form.openedTime = timed
    if (noted.isNotEmpty()) editor.send("setMeetup", text(id), home, text("notes"), text(noted))
    return
  }
  val id = text(kept.id)
  if (named != kept.name.orEmpty()) editor.send("setMeetup", id, home, text("name"), text(named))
  // The schedule is one save: a repeat and what it needs go together or the row is refused.
  editor.send("setMeetupWhen", id, home, form.whenObject())
  // The time is one save too: the start and the end together, or the start by the sun.
  if (timed != form.openedTime) editor.send("setMeetupTime", id, home, time)
  if (url != kept.url.orEmpty()) editor.send("setMeetup", id, home, text("url"), text(url))
  if (form.tagList() != kept.tags) editor.send("setMeetupTags", id, home, listed)
  if (form.place != kept.locationId.orEmpty()) editor.send("setMeetupPlace", id, home, form.whereObject())
  if (noted != kept.notes.orEmpty()) editor.send("setMeetup", id, home, text("notes"), text(noted))
}

/** A person to reach: their name and the ways. A new one is added by name and linked to the community, then given the rest. */
@Composable
private fun PersonStep(editor: Editor, person: EditorDraft.Person?) {
  var name by remember { mutableStateOf(person?.name.orEmpty()) }
  var phone by remember { mutableStateOf(person?.phone.orEmpty()) }
  var email by remember { mutableStateOf(person?.email.orEmpty()) }
  var instagram by remember { mutableStateOf(person?.instagram.orEmpty()) }
  var discord by remember { mutableStateOf(person?.discord.orEmpty()) }
  var added by remember { mutableStateOf<EditorDraft.Person?>(null) }
  val notSaved = stringResource(R.string.not_saved)
  FormBar(editor, stringResource(if (person == null) R.string.ce_new_contact else R.string.ce_contact), canSave = name.isNotBlank()) {
    val kept = person ?: added
    val fields =
      listOf(
        Triple("name", name, kept?.name),
        Triple("phone", phone, kept?.phone),
        Triple("email", email, kept?.email),
        Triple("instagram", instagram, kept?.instagram),
        Triple("discord", discord, kept?.discord),
      ).map { (key, now, was) -> Triple(key, now.trim(), was.orEmpty()) }
    editor.act(editor.pop) {
      var id = kept?.id
      var named = false
      if (id == null) {
        id = (editor.send("addContact", text(editor.community), text(fields[0].second))["id"] as? JsonPrimitive)?.contentOrNull
        if (id != null) added = EditorDraft.Person(id, fields[0].second, null, null, null, null)
        named = true
      }
      val made = id ?: throw ContributeRefused(notSaved)
      // A contact just added has its name already; the rest are sent where they hold something new.
      for ((key, now, was) in fields) {
        if (now != was && !(named && key == "name")) editor.send("setContact", text(made), text(key), text(now))
      }
    }
  }
  Form {
    GroupedSection(rows = listOf({ LabeledField(stringResource(R.string.name), name, { name = it }) }))
    GroupedSection(
      header = stringResource(R.string.ce_ways_them),
      rows =
        listOf(
          { LabeledField(stringResource(R.string.ce_phone), phone, { phone = it }, keyboard = KeyboardType.Phone, words = false) },
          { LabeledField(stringResource(R.string.ce_email), email, { email = it }, keyboard = KeyboardType.Email, words = false) },
          { LabeledField(stringResource(R.string.ce_instagram), instagram, { instagram = it }, stringResource(R.string.ce_handle), words = false) },
          { LabeledField(stringResource(R.string.ce_discord), discord, { discord = it }, stringResource(R.string.ce_username), words = false) },
        ),
    )
    if (person != null) {
      RemoveRow(stringResource(R.string.ce_remove_here), stringResource(R.string.ce_remove_contact_ask)) {
        editor.act(editor.pop) { editor.send("unlinkContact", text(editor.community), text(person.id)) }
      }
    }
  }
}

/** A place the community gathers: its notes and its ways to reach it. Its address is chosen when it is added; a place moved is a new place. */
@Composable
private fun PlaceStep(editor: Editor, place: EditorDraft.Place) {
  var notes by remember { mutableStateOf(place.notes.orEmpty()) }
  var website by remember { mutableStateOf(place.website.orEmpty()) }
  var phone by remember { mutableStateOf(place.phone.orEmpty()) }
  var email by remember { mutableStateOf(place.email.orEmpty()) }
  var instagram by remember { mutableStateOf(place.instagram.orEmpty()) }
  FormBar(editor, stringResource(R.string.ce_place), canSave = true) {
    val fields =
      listOf("notes" to (notes to place.notes), "website" to (website to place.website), "phone" to (phone to place.phone), "email" to (email to place.email), "instagram" to (instagram to place.instagram))
    editor.act(editor.pop) {
      for ((key, pair) in fields) {
        val now = pair.first.trim()
        if (now != pair.second.orEmpty()) editor.send("setLocation", text(place.id), text(key), text(now))
      }
    }
  }
  Form {
    GroupedSection(header = stringResource(R.string.ce_address), rows = listOf({ GroupedRow(place.address.orEmpty()) }))
    GroupedSection(header = stringResource(R.string.ce_notes), rows = listOf({ FieldRow(notes, { notes = it }, stringResource(R.string.ce_place_notes_prompt), lines = 2..6) }))
    GroupedSection(
      header = stringResource(R.string.ce_ways_it),
      rows =
        listOf(
          { LabeledField(stringResource(R.string.ce_website), website, { website = it }, "https://", KeyboardType.Uri, words = false) },
          { LabeledField(stringResource(R.string.ce_phone), phone, { phone = it }, keyboard = KeyboardType.Phone, words = false) },
          { LabeledField(stringResource(R.string.ce_email), email, { email = it }, keyboard = KeyboardType.Email, words = false) },
          { LabeledField(stringResource(R.string.ce_instagram), instagram, { instagram = it }, stringResource(R.string.ce_handle), words = false) },
        ),
    )
    RemoveRow(stringResource(R.string.ce_remove_here), stringResource(R.string.ce_remove_place_ask)) {
      editor.act(editor.pop) { editor.send("unlinkLocation", text(editor.community), text(place.id)) }
    }
  }
}

/**
 * A new place by its address: what is typed is suggested by the site, which asks Google, a moment
 * after the typing rests; the one chosen is resolved there and linked to the community.
 */
@Composable
private fun AddressStep(editor: Editor, added: ((EditorDraft.Place) -> Unit)?) {
  var query by remember { mutableStateOf("") }
  var found by remember { mutableStateOf<List<Pair<String, String>>>(emptyList()) }
  var failed by remember { mutableStateOf<String?>(null) }
  var none by remember { mutableStateOf(false) }
  LaunchedEffect(query) {
    val words = query.trim()
    if (words.length < 3) {
      found = emptyList()
      failed = null
      none = false
      return@LaunchedEffect
    }
    delay(ADDRESS_REST_MS)
    runCatching { editor.send("suggestAddresses", text(words)) }
      .onSuccess { reply ->
        found =
          (reply["value"] as? JsonArray).orEmpty().mapNotNull { item ->
            val o = item as? JsonObject ?: return@mapNotNull null
            val value = (o["value"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
            val label = (o["label"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
            value to label
          }
        failed = null
        none = found.isEmpty()
      }
      .onFailure {
        // A lookup cancelled by more typing is no failure; the next one answers.
        if (it is kotlinx.coroutines.CancellationException) throw it
        found = emptyList()
        failed = it.message
        none = false
      }
  }
  SheetBar(stringResource(R.string.ce_new_place), leading = { BarGlyph(R.drawable.chevron_back, stringResource(R.string.back), onClick = editor.pop) })
  Form {
    GroupedSection(rows = listOf({ FieldRow(query, { query = it }, stringResource(R.string.ce_address)) }))
    if (found.isNotEmpty() || failed != null || none) {
      GroupedSection(
        footer = failed ?: if (none) stringResource(R.string.ce_no_address) else null,
        rows =
          found.map { (value, label) ->
            @Composable {
              GroupedRow(label, marked = false, onClick = if (editor.saving) null else ({
                editor.act(editor.pop) {
                  val reply = editor.send("addLocation", text(editor.community), text(value))
                  // Titled by the suggestion's words until the editor reads the resolved address back.
                  (reply["id"] as? JsonPrimitive)?.contentOrNull?.let { added?.invoke(EditorDraft.Place(it, "", label)) }
                }
              }))
            }
          },
      )
    }
  }
}

/** The site's limits, as the iOS app's forms hold them (`MEETUP_FIELDS`, `SUN_OFFSET_MAX`); the typing stops where the site would. */
private const val NAME_LIMIT = 80
private const val ABOUT_LIMIT = 1000
private const val MEETUP_NAME_LIMIT = 60
private const val MEETUP_NOTES_LIMIT = 500
private const val LINK_LIMIT = 300
private const val SUN_LIMIT = 360
private const val ADDRESS_REST_MS = 350L
