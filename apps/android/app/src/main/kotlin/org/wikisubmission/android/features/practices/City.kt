package org.wikisubmission.android.features.practices

import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.features.communities.Community

/**
 * A place the practices are worked out for, as the iOS app's `PracticePlace` and a row of
 * `practice_places`: a city's name, its coordinates and its clock.
 */
@Serializable
data class PracticePlace(
  val label: String,
  val latitude: Double,
  val longitude: Double,
  @SerialName("time_zone") val timeZone: String,
) {
  /** The city alone, without what follows it ("Tehran" of "Tehran, Tehran Province"), as the iOS app's `names`. */
  val city: String get() = label.substringBefore(", ").trim().ifEmpty { label }

  /** Meters to another place, along the Earth's surface. */
  fun distanceTo(other: PracticePlace): Double = meters(latitude, longitude, other.latitude, other.longitude)

  /** Whether two places are the one city: the same name within a kilometer, as the iOS app's `same`. */
  fun sameAs(other: PracticePlace?): Boolean = other != null && label == other.label && distanceTo(other) < 1_000

  companion object {
    private const val EARTH = 6_371_000.0

    fun meters(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Double {
      val a = sin(Math.toRadians(lat2 - lat1) / 2).pow(2) + cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(Math.toRadians(lng2 - lng1) / 2).pow(2)
      return 2 * EARTH * asin(sqrt(a))
    }

    /**
     * A place as it is named, as the iOS app names one under its map's pin and from the phone's
     * location: the city and its state's code where the country writes one ("Tucson, AZ"), else
     * its region ("Istanbul"); a district or the region where there is no city, with the country
     * where nothing narrower stands beside it. Nil where nothing is named, as at sea.
     */
    fun name(locality: String?, district: String?, region: String?, country: String?, countryCode: String?): String? {
      fun clean(s: String?) = s?.trim()?.takeIf { it.isNotEmpty() }
      val place = clean(locality) ?: clean(district)
      val state = clean(region)?.let { r -> Community.codeOf(countryCode.orEmpty(), r).ifEmpty { r } }
      val parts = listOfNotNull(place, state, if (place == null) clean(country) else null)
      return parts.distinct().takeIf { it.isNotEmpty() }?.joinToString(", ")
    }
  }
}

/**
 * The city prayer times and fasting are timed for, kept on the phone as the iOS app keeps it in
 * `local.json`: the place, whether it follows where the phone is, when the phone last placed it,
 * and whether a change has yet to reach the account (`pending`), so a change made with no
 * connection is sent when one returns. The account's own copy is `practice_places`
 * (`Account.syncPlace`).
 */
class City(private val store: LocalStore) {
  private val held = MutableStateFlow(read())
  val place: StateFlow<PracticePlace?> = held
  private val following = MutableStateFlow(flag(FOLLOWS))
  /** Whether the place came from where the phone is, so it moves with the person. */
  val follows: StateFlow<Boolean> = following
  private val located = MutableStateFlow((store.record(LOCATED_AT) as? JsonPrimitive)?.longOrNull)
  /** When the phone's location last set or confirmed the place, in epoch milliseconds. */
  val locatedAt: StateFlow<Long?> = located

  private val halfway = MutableStateFlow(flag(MIDPOINT))
  /**
   * Whether the afternoon prayer is at the midpoint between noon and sunset (`practice.midpoint`),
   * off until chosen: the phone's, and the account's preference once signed in.
   */
  val midpoint: StateFlow<Boolean> = halfway

  /** Whether the afternoon's method has yet to reach the account. */
  var midpointPending: Boolean
    get() = flag(MIDPOINT_PENDING)
    set(value) { store.keep(MIDPOINT_PENDING, JsonPrimitive(value)) }

  fun keepMidpoint(on: Boolean) {
    halfway.value = on
    store.keep(MIDPOINT, JsonPrimitive(on))
  }

  private val qibla = MutableStateFlow((store.record(QIBLA_METHOD) as? JsonPrimitive)?.contentOrNull)
  /** The Qibla's method as picked (`Qibla.Method.id`); none until one is, when the city decides. */
  val qiblaMethod: StateFlow<String?> = qibla

  fun keepQiblaMethod(method: Qibla.Method) {
    qibla.value = method.id
    store.keep(QIBLA_METHOD, JsonPrimitive(method.id))
  }

  private val tipClosed = MutableStateFlow(flag(WIDGET_TIP_CLOSED))
  /** Whether the way to the Prayer times widget was closed, which puts it away for good (`PrayerWidgetTip`). */
  val widgetTipClosed: StateFlow<Boolean> = tipClosed

  fun closeWidgetTip() {
    tipClosed.value = true
    store.keep(WIDGET_TIP_CLOSED, JsonPrimitive(true))
  }

  /** Whether the place, or its removal, has yet to reach the account. */
  var pending: Boolean
    get() = flag(PENDING)
    set(value) { store.keep(PENDING, JsonPrimitive(value)) }

  /**
   * Keeps a place on the phone, or with nil forgets it. `follows` says whether it came from where
   * the phone is; nil leaves that as it stands. The account learns of it after (`Account.keepPlace`).
   */
  fun keep(place: PracticePlace?, follows: Boolean? = null) {
    held.value = place
    if (place == null) store.forget(PLACE) else store.keep(PLACE, Json.encodeToJsonElement(PracticePlace.serializer(), place))
    if (follows != null) {
      following.value = follows
      store.keep(FOLLOWS, JsonPrimitive(follows))
      located(if (follows) System.currentTimeMillis() else null)
    }
  }

  /** A look at where the phone is, which confirmed the place without moving it. */
  fun located(at: Long?) {
    located.value = at
    if (at == null) store.forget(LOCATED_AT) else store.keep(LOCATED_AT, JsonPrimitive(at))
  }

  /**
   * Whether a first launch asks for the city, as the iOS app's `asksCity`: always without one, and
   * with one unless it follows this phone already. An account brings back its city after a
   * reinstall, never that the city followed the phone, which is each phone's own, and Android
   * forgets the permission with the app.
   */
  fun asked(allowed: Boolean): Boolean = held.value == null || !(following.value && allowed)

  /** Back to a fresh install's: no city. */
  fun reset() {
    store.forget(PLACE, FOLLOWS, LOCATED_AT, PENDING, MIDPOINT, MIDPOINT_PENDING, QIBLA_METHOD, WIDGET_TIP_CLOSED)
    held.value = null
    tipClosed.value = false
    halfway.value = false
    qibla.value = null
    following.value = false
    located.value = null
  }

  private fun flag(key: String) = (store.record(key) as? JsonPrimitive)?.booleanOrNull ?: false

  private fun read(): PracticePlace? =
    (store.record(PLACE) as? JsonObject)?.let { runCatching { Json.decodeFromJsonElement(PracticePlace.serializer(), it) }.getOrNull() }

  private companion object {
    // As the iOS app's local.json names them.
    const val PLACE = "place"
    const val FOLLOWS = "follows_location"
    const val LOCATED_AT = "located_at"
    const val PENDING = "place_pending"
    const val MIDPOINT = "midpoint"
    const val MIDPOINT_PENDING = "midpoint_pending"
    const val QIBLA_METHOD = "qibla_method"
    // Android's own: the iOS app keeps its tip's state in TipKit.
    const val WIDGET_TIP_CLOSED = "prayer_widget_tip_closed"
  }
}
