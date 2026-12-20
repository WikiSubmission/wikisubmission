package org.wikisubmission.android.features.notifications

import android.Manifest
import android.app.Application
import android.content.pm.PackageManager
import android.os.Build
import android.text.format.DateFormat
import androidx.annotation.DrawableRes
import androidx.annotation.RawRes
import androidx.annotation.StringRes
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import java.util.Locale
import kotlin.coroutines.resume
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.wikisubmission.android.BuildConfig
import org.wikisubmission.android.R
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.backend.Rest
import org.wikisubmission.android.backend.Vault
import org.wikisubmission.android.features.account.Account
import org.wikisubmission.android.features.practices.City

/**
 * What reaches this phone, by the groups the site's Notifications page offers, each a key in
 * `preferences` (`notify.<group or stream>`, the shared contract's `notifications.ts`), in the
 * contract's order (`STREAM_GROUPS`), as the iOS app's `NotifyGroup`.
 */
enum class NotifyGroup(
  val id: String,
  @StringRes val title: Int,
  @StringRes val detail: Int,
  @DrawableRes val glyph: Int,
  /** The preference keys a switch here sets: a switched group's own key, or each of its streams. */
  val keys: List<String>,
) {
  Prayer("prayer", R.string.notify_prayer, R.string.notify_prayer_detail, R.drawable.sunset_glyph, listOf("notify.prayer")),
  Fasting("fasting", R.string.notify_fasting, R.string.notify_fasting_detail, R.drawable.moon_glyph, listOf("notify.fasting")),
  Day("day", R.string.notify_reminders, R.string.notify_reminders_detail, R.drawable.book_outline, listOf("notify.day.verse")),
  Announcements("announcements", R.string.notify_announcements, R.string.notify_announcements_detail, R.drawable.megaphone_glyph, listOf("notify.announcements")),
  Account("account", R.string.notify_contributions, R.string.notify_contributions_detail, R.drawable.edit_glyph, listOf("notify.account"));

  /** Timed for a city; without one nothing of it is sent. */
  val needsCity: Boolean get() = this == Prayer || this == Fasting

  companion object {
    /** The groups the welcome offers. Contributions is an account's alone. */
    val welcomed = listOf(Prayer, Fasting, Day, Announcements)

    fun of(id: String): NotifyGroup? = entries.firstOrNull { it.id == id }
  }
}

/**
 * This phone as a device the notify worker sends to, as the iOS app's `Notifications`: it asks
 * Android for permission, registers its FCM token (signed in through
 * `register_notification_device`, as a guest through the site's `/api/notifications/devices`, the
 * guest keeping the secret it is given in the vault), and keeps the person's choices where the
 * backend keeps them: an account's in `preferences`, a guest's and its city on the device's own
 * record. It registers again on every launch, sign-in and sign-out, so the record always says who
 * has it.
 *
 * Registering never writes a choice. A choice is written only when the person makes it here, and
 * only what they changed: an account's at once, a guest's once the device has a record to hold it
 * or they sign in, whichever comes first (`pending`, kept across launches). So a change made on the
 * site is never undone by the app opening, and the switches start from the account's own.
 */
class Notifications(
  private val app: Application,
  private val store: LocalStore,
  private val vault: Vault,
  private val rest: Rest,
  private val account: Account,
  private val city: City,
  private val scope: CoroutineScope,
  private val http: OkHttpClient = OkHttpClient(),
) {
  /** Whether this build can take notifications: it carries the Firebase project's identifiers. */
  val available: Boolean = BuildConfig.FCM_APP_ID.isNotBlank() && BuildConfig.FCM_PROJECT_ID.isNotBlank()

  private val initial = read()

  private val chosen = MutableStateFlow(initial.choices)
  /** The person's choices by group, every group on until they say otherwise. */
  val choices: StateFlow<Map<NotifyGroup, Boolean>> = chosen

  private val pausedNow = MutableStateFlow(initial.paused)
  /** Pause all notifications: the master switch (`notify.all`) kept as its opposite. */
  val paused: StateFlow<Boolean> = pausedNow

  private val leadNow = MutableStateFlow(initial.lead)
  /** Minutes before each prayer its notice comes (`notify.prayer.lead`). */
  val lead: StateFlow<Int> = leadNow

  private val streamsNow = MutableStateFlow(initial.streams)
  /** Each stream's own switch, as turned here or read from the account. */
  val streams: StateFlow<Map<String, Boolean>> = streamsNow

  private val soundNow = MutableStateFlow(initial.sound)
  /** The sound every notification plays: one of `SOUNDS` by id, or null for the phone's own (`notify.sound`). */
  val sound: StateFlow<String?> = soundNow

  private val allowedNow = MutableStateFlow(false)
  /** Whether Android lets the app notify. */
  val allowed: StateFlow<Boolean> = allowedNow

  private var statusRead = false
  private var token: String? = null
  private val writing = Mutex()

  /** A stream's own switch, as turned here or by default; the group's switch stands over it. */
  fun stream(key: String): Boolean = streamsNow.value[key] ?: (key !in OFF_BY_DEFAULT)

  /** Whether the app has asked Android before and been refused: the way on is the system's settings. */
  val refused: Boolean get() = !allowedNow.value && now().asked && Build.VERSION.SDK_INT >= 33

  /** Starts Firebase and follows who is signed in and the city, registering again as either changes. */
  fun start() {
    if (available && FirebaseApp.getApps(app).isEmpty()) {
      FirebaseApp.initializeApp(
        app,
        FirebaseOptions.Builder()
          .setProjectId(BuildConfig.FCM_PROJECT_ID)
          .setApplicationId(BuildConfig.FCM_APP_ID)
          .setApiKey(BuildConfig.FCM_API_KEY)
          .setGcmSenderId(BuildConfig.FCM_SENDER_ID)
          .build(),
      )
    }
    Channels.make(app, soundNow.value)
    refreshStatus()
    scope.launch { account.user.map { it?.id }.distinctUntilChanged().collect { renew() } }
    // A guest's city or afternoon changed is written with the device's other settings.
    scope.launch {
      city.place.drop(1).collect {
        if (account.user.value != null) return@collect
        update { copy(placePending = true) }
        saveChoices()
      }
    }
    scope.launch {
      city.midpoint.drop(1).collect {
        if (account.user.value != null) return@collect
        update { copy(pendingStreams = pendingStreams + MIDPOINT) }
        saveChoices()
      }
    }
  }

  /**
   * What Android allows, read again: as a screen that shows it opens and as the app comes back to
   * the front, since the system's settings may have changed it. A permission given there registers
   * the phone now rather than at the next start; the first reading is `start`'s, which registers.
   */
  fun refreshStatus() {
    val was = allowedNow.value
    val granted = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(app, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    allowedNow.value = granted && NotificationManagerCompat.from(app).areNotificationsEnabled()
    if (statusRead && !was && allowedNow.value) scope.launch { renew() }
    statusRead = true
  }

  /** Android answered the app's ask: on a yes the device is registered (`refreshStatus`). */
  fun answered() {
    update { copy(asked = true) }
    refreshStatus()
  }

  /** On launch, and whenever who is signed in changes: register again if allowed. */
  suspend fun renew() {
    if (account.user.value != null) saveChoices()
    refreshStatus()
    if (!available || !allowedNow.value) return
    val token = token ?: fetchToken() ?: return
    register(token)
  }

  /** A new token from FCM, which replaces the last on the device's record. */
  fun received(token: String) {
    this.token = token
    if (allowedNow.value) scope.launch { register(token) }
  }

  private suspend fun fetchToken(): String? =
    runCatching {
      suspendCancellableCoroutine { going ->
        FirebaseMessaging.getInstance().token.addOnCompleteListener { task -> going.resume(if (task.isSuccessful) task.result else null) }
      }
    }.getOrNull()?.also { token = it }

  private suspend fun register(token: String) {
    val fields =
      buildJsonObject {
        put("kind", "fcm")
        put("address", token)
        put("label", deviceLabel())
        put("app_version", "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})")
        put("locale", Locale.getDefault().toLanguageTag())
        put("hour12", !DateFormat.is24HourFormat(app))
        now().device?.let { put("device", it) }
        vault.read(SECRET)?.let { put("secret", it) }
      }
    val signed = account.signedTables()
    val made =
      runCatching {
        if (signed != null) {
          signed.value("register_notification_device", JsonObject(fields.mapKeys { "p_${it.key}" })).jsonObject
        } else {
          registerAsGuest(fields)
        }
      }.getOrNull() ?: return
    val id = made["id"]?.jsonPrimitive?.contentOrNull ?: return
    update { copy(device = id) }
    made["secret"]?.jsonPrimitive?.contentOrNull?.let { vault.write(SECRET, it) }
    saveChoices()
  }

  /**
   * The phone's model, as the account's devices list names it, so two phones on one account read
   * apart; the platform when the model is missing. The name a person gave the phone is left out.
   */
  private fun deviceLabel(): String =
    Build.MODEL.orEmpty().filterNot { it.isISOControl() }.trim().take(60).ifEmpty { "Android" }

  /** A guest's registration through the site, which holds each caller to its hour. */
  private suspend fun registerAsGuest(fields: JsonObject): JsonObject? =
    withContext(Dispatchers.IO) {
      val request =
        Request.Builder()
          .url("${AppConfig.siteUrl}/api/notifications/devices")
          .post(fields.toString().toRequestBody("application/json".toMediaType()))
          .build()
      http.newCall(request).execute().use { response ->
        if (!response.isSuccessful) null else kotlinx.serialization.json.Json.parseToJsonElement(response.body.string()).jsonObject
      }
    }

  /** The person's choices from here: kept on the phone, and written, only the groups in `changed`. */
  suspend fun choose(choices: Map<NotifyGroup, Boolean>, changed: Set<NotifyGroup>) {
    chosen.value = choices
    update { copy(choices = choices, pending = pending + changed.map { it.id }) }
    if (changed.isNotEmpty()) saveChoices()
  }

  suspend fun setStream(key: String, on: Boolean) {
    streamsNow.value = streamsNow.value + (key to on)
    update { copy(streams = streamsNow.value) }
    write(key)
  }

  suspend fun setLead(minutes: Int) {
    leadNow.value = minutes
    update { copy(lead = minutes) }
    write(LEAD)
  }

  /** A sound chosen here: the channels remade to play it, and the choice kept where the backend keeps it. */
  suspend fun setSound(id: String?) {
    val sound = id?.takeIf { s -> SOUNDS.any { it.id == s } }
    soundNow.value = sound
    update { copy(sound = sound) }
    Channels.make(app, sound)
    write(SOUND)
  }

  /** An account's own choices of email, by key (`email.` in `preferences`); null for a guest or when they cannot be read. */
  suspend fun readEmails(): Map<String, Boolean>? {
    val id = account.user.value?.id ?: return null
    val signed = account.signedTables() ?: return null
    val rows = runCatching { signed.rows("preferences", "select" to "key,value", "user_id" to "eq.$id", "key" to "like.email.*") }.getOrNull() ?: return null
    return rows.mapNotNull { row -> (row.jsonObject["value"] as? JsonPrimitive)?.booleanOrNull?.let { row.jsonObject["key"]!!.jsonPrimitive.content to it } }.toMap()
  }

  /** One kind of email turned on or off for the account, at once; false when it was not saved. */
  suspend fun setEmail(key: String, on: Boolean): Boolean {
    val signed = account.signedTables() ?: return false
    return sent(signed, key, JsonPrimitive(on))
  }

  suspend fun setPaused(on: Boolean) {
    pausedNow.value = on
    update { copy(paused = on) }
    write(MASTER)
  }

  /** A key changed here: at once for an account, with the device's record for a guest. */
  private suspend fun write(key: String) {
    update { copy(pendingStreams = pendingStreams + key) }
    saveChoices()
  }

  /** The account's `notify.` preferences landing here: its groups, pause, streams and lead. */
  suspend fun readAccount() {
    val id = account.user.value?.id ?: return
    val signed = account.signedTables() ?: return
    // A guest's choices still waiting go first, so reading the account never undoes them.
    saveChoices()
    val rows =
      runCatching { signed.rows("preferences", "select" to "key,value", "user_id" to "eq.$id", "key" to "like.notify.*") }.getOrNull() ?: return
    val read = Choices.of(rows.map { it.jsonObject["key"]!!.jsonPrimitive.content to it.jsonObject["value"]!! })
    chosen.value = read.choices
    pausedNow.value = read.paused
    leadNow.value = read.lead
    streamsNow.value = read.streams
    if (read.sound != soundNow.value) {
      soundNow.value = read.sound
      Channels.make(app, read.sound)
    }
    update { copy(choices = read.choices, paused = read.paused, lead = read.lead, streams = read.streams, sound = read.sound) }
  }

  /**
   * The groups and keys waiting, where the backend keeps them: an account's preferences, or a
   * guest device's own settings and its city. Each is cleared only once written, so what failed is
   * sent again the next time this runs.
   */
  suspend fun saveChoices() =
    writing.withLock {
      val now = now()
      if (now.pending.isEmpty() && now.pendingStreams.isEmpty() && !now.placePending) return@withLock
      val signed = account.signedTables()
      if (signed != null) {
        for (id in now.pending) {
          val group = NotifyGroup.of(id) ?: continue
          val written = group.keys.all { key -> sent(signed, key, JsonPrimitive(groupValue(group, key))) }
          if (written) update { copy(pending = pending - id) }
        }
        for (key in now.pendingStreams) {
          // The afternoon is the account's own, sent by `Account`.
          if (key == MIDPOINT || sent(signed, key, keptValue(key))) update { copy(pendingStreams = pendingStreams - key) }
        }
        update { copy(placePending = false) }
        return@withLock
      }
      val device = now.device ?: return@withLock
      val place = city.place.value
      val arguments =
        buildJsonObject {
          put("p_device", device)
          put("p_secret", vault.read(SECRET)?.let(::JsonPrimitive) ?: JsonNull)
          put("p_enabled", true)
          put("p_settings", Choices.guestSettings(chosen.value, ::stream, pausedNow.value, leadNow.value, city.midpoint.value, soundNow.value))
          if (place != null) {
            put("p_place", buildJsonObject {
              put("label", place.label)
              put("latitude", place.latitude)
              put("longitude", place.longitude)
              put("timeZone", place.timeZone)
            })
          } else if (now.placePending) {
            put("p_forget_place", true)
          }
        }
      if (runCatching { rest.perform("set_notification_device", arguments) }.isSuccess) {
        update { copy(pending = pending - now.pending, pendingStreams = pendingStreams - now.pendingStreams, placePending = placePending && city.place.value != place) }
      }
    }

  /**
   * Asks the worker to send one stream to this phone now, as the site's test does: `verse` or
   * `prayer`. A guest proves the device with its secret. Null once asked, else what stopped it.
   */
  suspend fun requestTest(stream: String): String? {
    val device = now().device ?: return "no device registered"
    val signed = account.signedTables()
    val arguments =
      buildJsonObject {
        put("p_device", device)
        put("p_stream", stream)
        if (signed == null) put("p_secret", vault.read(SECRET)?.let(::JsonPrimitive) ?: JsonNull)
      }
    return runCatching { (signed ?: rest).perform("send_test_notification", arguments) }.exceptionOrNull()?.let { it.message ?: it.toString() }
  }

  private suspend fun sent(signed: Rest, key: String, value: JsonElement): Boolean =
    runCatching { signed.perform("set_preference", buildJsonObject { put("p_key", key); put("p_value", value) }) }.isSuccess

  /** What a group's switch writes for one of its keys: the switch, but for a stream off until turned on. */
  private fun groupValue(group: NotifyGroup, key: String): Boolean {
    val on = chosen.value[group] ?: true
    return if (key in OFF_BY_DEFAULT) on && stream(key) else on
  }

  /** What the phone holds for a waiting key, as the account keeps it. */
  private fun keptValue(key: String): JsonElement =
    when (key) {
      MASTER -> JsonPrimitive(!pausedNow.value)
      LEAD -> JsonPrimitive(leadNow.value)
      SOUND -> JsonPrimitive(soundNow.value ?: "default")
      else -> JsonPrimitive(stream(key) && (NotifyGroup.entries.firstOrNull { key in it.keys }?.let { chosen.value[it] ?: true } ?: true))
    }

  /** Forgets the device and the choices, as a reset does; the record on the backend is left to lapse. */
  fun reset() {
    store.forget(KEY)
    vault.write(SECRET, null)
    val fresh = Kept()
    chosen.value = fresh.choices
    pausedNow.value = fresh.paused
    leadNow.value = fresh.lead
    streamsNow.value = fresh.streams
    soundNow.value = fresh.sound
    Channels.make(app, fresh.sound)
  }

  /** What the phone keeps of all this, in one record. */
  private data class Kept(
    val choices: Map<NotifyGroup, Boolean> = NotifyGroup.entries.associateWith { true },
    val streams: Map<String, Boolean> = emptyMap(),
    val lead: Int = DEFAULT_LEAD,
    val paused: Boolean = false,
    val sound: String? = null,
    val pending: Set<String> = emptySet(),
    val pendingStreams: Set<String> = emptySet(),
    val placePending: Boolean = false,
    val device: String? = null,
    val asked: Boolean = false,
  )

  @Volatile private var held: Kept = initial

  private fun now(): Kept = held

  @Synchronized
  private fun update(change: Kept.() -> Kept) {
    held = held.change()
    val k = held
    store.keep(
      KEY,
      buildJsonObject {
        put("choices", JsonObject(k.choices.map { (g, on) -> g.id to JsonPrimitive(on) }.toMap()))
        put("streams", JsonObject(k.streams.mapValues { JsonPrimitive(it.value) }))
        put("lead", k.lead)
        put("paused", k.paused)
        k.sound?.let { put("sound", it) }
        put("pending", kotlinx.serialization.json.JsonArray(k.pending.map(::JsonPrimitive)))
        put("pending_streams", kotlinx.serialization.json.JsonArray(k.pendingStreams.map(::JsonPrimitive)))
        put("place_pending", k.placePending)
        k.device?.let { put("device", it) }
        put("asked", k.asked)
      },
    )
  }

  private fun read(): Kept {
    val o = store.record(KEY) as? JsonObject ?: return Kept()
    fun strings(name: String) = (o[name] as? kotlinx.serialization.json.JsonArray)?.mapNotNull { it.jsonPrimitive.contentOrNull }?.toSet().orEmpty()
    val choices = (o["choices"] as? JsonObject).orEmpty()
    return Kept(
      choices = NotifyGroup.entries.associateWith { (choices[it.id] as? JsonPrimitive)?.booleanOrNull ?: true },
      streams = (o["streams"] as? JsonObject).orEmpty().mapNotNull { (k, v) -> (v as? JsonPrimitive)?.booleanOrNull?.let { k to it } }.toMap(),
      lead = (o["lead"] as? JsonPrimitive)?.intOrNull?.takeIf { it in LEADS } ?: DEFAULT_LEAD,
      paused = (o["paused"] as? JsonPrimitive)?.booleanOrNull ?: false,
      sound = (o["sound"] as? JsonPrimitive)?.contentOrNull?.takeIf { s -> SOUNDS.any { it.id == s } },
      pending = strings("pending"),
      pendingStreams = strings("pending_streams"),
      placePending = (o["place_pending"] as? JsonPrimitive)?.booleanOrNull ?: false,
      device = (o["device"] as? JsonPrimitive)?.contentOrNull,
      asked = (o["asked"] as? JsonPrimitive)?.booleanOrNull ?: false,
    )
  }

  companion object {
    private const val KEY = "notifications"
    private const val SECRET = "notify.secret"
    const val MASTER = "notify.all"
    const val LEAD = "notify.prayer.lead"
    const val SOUND = "notify.sound"
    const val MIDPOINT = "practice.midpoint"
    const val DAILY_VERSE = "notify.day.verse"
    const val CONTRIBUTIONS = "notify.account"
    /** `PRAYER_LEADS` in the contract. */
    val LEADS = listOf(0, 5, 10, 15, 30)
    const val DEFAULT_LEAD = 10
    /** The streams off until turned on (`default: false` in the contract). */
    val OFF_BY_DEFAULT = setOf("notify.sunrise")

    /** `NOTIFICATION_SOUNDS` in the contract, each the file the app keeps in `res/raw`. */
    val SOUNDS =
      listOf(
        Sound("brass-chime", R.string.sound_brass_chime, R.raw.notify_brass_chime),
        Sound("courtyard-bell", R.string.sound_courtyard_bell, R.raw.notify_courtyard_bell),
        Sound("gentle-daf", R.string.sound_gentle_daf, R.raw.notify_gentle_daf),
        Sound("lantern-bells", R.string.sound_lantern_bells, R.raw.notify_lantern_bells),
        Sound("oud-and-bells", R.string.sound_oud_and_bells, R.raw.notify_oud_and_bells),
        Sound("oud-reminder", R.string.sound_oud_reminder, R.raw.notify_oud_reminder),
      )

    /** `EMAIL_STREAMS` in the contract, in the notifications' order, each on or off until chosen. */
    val EMAILS =
      listOf(
        EmailKind("email.prayer", R.string.notify_prayer, R.drawable.sunset_glyph, false),
        EmailKind("email.fasting", R.string.notify_fasting, R.drawable.moon_glyph, false),
        EmailKind("email.day.verse", R.string.daily_verse, R.drawable.book_outline, false),
        EmailKind("email.announcements", R.string.notify_announcements, R.drawable.megaphone_glyph, true),
        EmailKind("email.account", R.string.notify_contributions, R.drawable.edit_glyph, true),
      )

    /** How many kinds of email are on, each chosen or at its default. */
    fun emailsOn(chosen: Map<String, Boolean>): Int = EMAILS.count { chosen[it.key] ?: it.on }
  }
}

/** One of the app's notification sounds: its id in the contract, its name, and its file. */
data class Sound(val id: String, @StringRes val title: Int, @RawRes val raw: Int)

/** One kind of email an account may take: its preference key, name, glyph, and whether it is on until chosen. */
data class EmailKind(val key: String, @StringRes val title: Int, @DrawableRes val glyph: Int, val on: Boolean)

/** The account's switches read from its rows, and a guest device's settings written whole. */
object Choices {
  data class Read(val choices: Map<NotifyGroup, Boolean>, val paused: Boolean, val lead: Int, val streams: Map<String, Boolean>, val sound: String? = null)

  /** The account's `notify.` rows: each group on where nothing is stored, as the contract's defaults are. */
  fun of(rows: List<Pair<String, JsonElement>>): Read {
    val switches = rows.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.booleanOrNull?.let { k to it } }.toMap()
    val lead = rows.firstOrNull { it.first == Notifications.LEAD }?.second?.let { (it as? JsonPrimitive)?.intOrNull }?.takeIf { it in Notifications.LEADS } ?: Notifications.DEFAULT_LEAD
    return Read(
      choices = NotifyGroup.entries.associateWith { g -> g.keys.any { switches[it] ?: (it !in Notifications.OFF_BY_DEFAULT) } },
      paused = !(switches[Notifications.MASTER] ?: true),
      lead = lead,
      streams = switches,
      sound = rows.firstOrNull { it.first == Notifications.SOUND }?.second?.let { (it as? JsonPrimitive)?.contentOrNull }?.takeIf { s -> Notifications.SOUNDS.any { it.id == s } },
    )
  }

  /**
   * A guest's device holds all its switches together, so they go as one: the master switch, each
   * group's keys, each stream under its group, the lead and the afternoon.
   */
  fun guestSettings(choices: Map<NotifyGroup, Boolean>, stream: (String) -> Boolean, paused: Boolean, lead: Int, midpoint: Boolean, sound: String? = null): JsonObject =
    buildJsonObject {
      put(Notifications.MASTER, !paused)
      for ((group, on) in choices) for (key in group.keys) put(key, on && stream(key))
      put(Notifications.LEAD, lead)
      put(Notifications.MIDPOINT, midpoint)
      put(Notifications.SOUND, sound ?: "default")
    }
}
