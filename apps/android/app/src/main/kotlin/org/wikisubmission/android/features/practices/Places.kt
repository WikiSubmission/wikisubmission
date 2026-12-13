package org.wikisubmission.android.features.practices

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Address
import android.location.Geocoder
import android.location.LocationManager
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import java.io.IOException
import org.wikisubmission.android.R
import java.util.Locale
import kotlin.coroutines.resume
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Where the phone is, and what places are called, as the iOS app's `Locator` and its geocoder: one
 * fix taken now, never the last one the phone remembers (which for someone who has driven since is
 * the city they left), named by Android's geocoder and given its clock by `Zones`. The approximate
 * location alone is asked for, since the city is all that is wanted.
 */
class Places(private val context: Context, private val zones: suspend () -> Zones) {
  /** Why a look found nothing: location is off for the app, or no fix came. */
  enum class Problem { Off, Unfound }

  sealed interface Found {
    data class Place(val place: PracticePlace) : Found

    data class Missed(val problem: Problem) : Found
  }

  /** Whether location is allowed for the app. */
  val allowed: Boolean
    get() = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

  /** Where the phone is now, named; the permission is asked by the screen before this. */
  @SuppressLint("MissingPermission")
  suspend fun locate(): Found {
    if (!allowed) return Found.Missed(Problem.Off)
    // Location turned off for the phone never brings a fix: say so now rather than after the wait.
    val manager = context.getSystemService(LocationManager::class.java)
    if (manager != null && !LocationManagerCompat.isLocationEnabled(manager)) return Found.Missed(Problem.Off)
    val request =
      CurrentLocationRequest.Builder()
        .setPriority(Priority.PRIORITY_BALANCED_POWER_ACCURACY)
        // A fix taken within two minutes is where the phone is now; older is a city left behind.
        .setMaxUpdateAgeMillis(FRESH)
        .setDurationMillis(PATIENCE)
        .build()
    val cancel = CancellationTokenSource()
    val location =
      suspendCancellableCoroutine<android.location.Location?> { going ->
        going.invokeOnCancellation { cancel.cancel() }
        LocationServices.getFusedLocationProviderClient(context)
          .getCurrentLocation(request, cancel.token)
          .addOnSuccessListener { going.resume(it) }
          .addOnFailureListener { going.resume(null) }
      } ?: return Found.Missed(Problem.Unfound)
    val address = runCatching { at(location.latitude, location.longitude) }.getOrNull()
    val label = address?.let(::label) ?: context.getString(R.string.your_location)
    return Found.Place(PracticePlace(label, location.latitude, location.longitude, zones().at(location.latitude, location.longitude)))
  }

  /** The place at a point, as the map's pin names it; nil where nothing is named, as at sea. Throws where the geocoder cannot be reached. */
  suspend fun placeAt(latitude: Double, longitude: Double): PracticePlace? {
    val address = at(latitude, longitude) ?: return null
    val label = label(address) ?: return null
    return PracticePlace(label, latitude, longitude, zones().at(latitude, longitude))
  }

  /** The address of a point, in the phone's language. Throws where the geocoder cannot be reached. */
  /** The clock a point falls in, by its zone's id. */
  suspend fun zone(latitude: Double, longitude: Double): String = zones().at(latitude, longitude)

  suspend fun at(latitude: Double, longitude: Double): Address? =
    (geocode { geocoder, done ->
      if (Build.VERSION.SDK_INT >= 33) {
        geocoder.getFromLocation(latitude, longitude, 1, object : Geocoder.GeocodeListener {
          override fun onGeocode(addresses: MutableList<Address>) = done(addresses)

          override fun onError(errorMessage: String?) = done(null)
        })
      } else {
        @Suppress("DEPRECATION")
        done(runCatching { geocoder.getFromLocation(latitude, longitude, 1) }.getOrNull())
      }
    } ?: throw IOException("The geocoder did not answer")).firstOrNull()

  /** Places the words name, a city typed whole among them; cities and regions, never street addresses. */
  suspend fun search(words: String): List<Suggestion> {
    val found =
      geocode { geocoder, done ->
        if (Build.VERSION.SDK_INT >= 33) {
          geocoder.getFromLocationName(words, 8, object : Geocoder.GeocodeListener {
            override fun onGeocode(addresses: MutableList<Address>) = done(addresses)

            override fun onError(errorMessage: String?) = done(null)
          })
        } else {
          @Suppress("DEPRECATION")
          done(runCatching { geocoder.getFromLocationName(words, 8) }.getOrNull())
        }
      } ?: throw IOException("The geocoder did not answer")
    return found
      .filter { it.hasLatitude() && it.hasLongitude() && it.thoroughfare == null }
      .mapNotNull { a ->
        val title = a.locality ?: a.subAdminArea ?: a.adminArea ?: a.featureName ?: return@mapNotNull null
        val where = listOfNotNull(a.adminArea, a.countryName).filter { it != title }.joinToString(", ")
        Suggestion(title, where, a.latitude, a.longitude, label(a) ?: listOf(title, where).filter { it.isNotEmpty() }.joinToString(", "))
      }
      .distinctBy { it.title to it.subtitle }
  }

  /** A suggestion placed: named as a located place is ("Tucson, AZ"), its clock from where it stands. */
  suspend fun place(of: Suggestion): PracticePlace = PracticePlace(of.label, of.latitude, of.longitude, zones().at(of.latitude, of.longitude))

  /** A point's address in one line, for the map's footnote: its town, region and postal code, and country. */
  suspend fun addressLine(place: PracticePlace): String? {
    val a = runCatching { at(place.latitude, place.longitude) }.getOrNull() ?: return null
    val region = listOfNotNull(a.adminArea, a.postalCode).joinToString(" ")
    return listOfNotNull(a.locality, region.ifEmpty { null }, a.countryName).joinToString(", ").ifEmpty { null }
  }

  private fun label(a: Address): String? = PracticePlace.name(a.locality, a.subAdminArea, a.adminArea, a.countryName, a.countryCode)

  // Asking whether a geocoder is present is itself a call to another process, which can stall,
  // so all of it, that question included, stays off the main thread. The service behind it can
  // also never answer (an emulator's often does not), so an answer not in by `NAMING` is none.
  private suspend fun geocode(ask: (Geocoder, (List<Address>?) -> Unit) -> Unit): List<Address>? =
    withContext(Dispatchers.IO) {
      if (!Geocoder.isPresent()) throw Unavailable()
      val geocoder = Geocoder(context, Locale.getDefault())
      withTimeoutOrNull(NAMING) {
        suspendCancellableCoroutine { going ->
          var answered = false
          ask(geocoder) { addresses ->
            if (!answered) {
              answered = true
              going.resume(addresses)
            }
          }
        }
      }
    }

  /** This phone has no geocoder, so places cannot be named or found by name on it. */
  class Unavailable : IOException("No geocoder on this phone")

  /** One city offered as words are typed. */
  data class Suggestion(val title: String, val subtitle: String, val latitude: Double, val longitude: Double, val label: String)

  private companion object {
    const val FRESH = 120_000L
    const val PATIENCE = 15_000L
    const val NAMING = 8_000L
  }
}

/**
 * The city kept moving with the person where it came from the phone's location, as the iOS app's
 * `PlaceFollower`: a look as the app comes to the front, at most every five minutes, or at once
 * where Practices or Your city is opened, since the person looking is the one the city should be
 * right for, and the five minutes then count from that look. A move of more than twenty
 * kilometers, or the same place named better, replaces the city, and the account is told.
 */
class Follower(private val city: City, private val places: Places) {
  /** When a look last found the phone; one that found nothing is taken again at the next chance. */
  private var lastLook = 0L
  /**
   * One look at a time. The app coming to the front and Practices opening ask together; the one
   * that waited is answered by the look that ended meanwhile, so a move is told to the account once.
   */
  private val lock = Mutex()

  /** Looks where the phone is when the city follows it; the place kept after, or nil when no look was taken. */
  suspend fun look(): PracticePlace? = lock.withLock { take() }

  /** A look unless one was taken lately, or at once where `now`; true where it moved the city. */
  suspend fun refresh(now: Boolean = false): Boolean {
    val asked = System.currentTimeMillis()
    return lock.withLock {
      if (lastLook >= asked) return@withLock false
      if (!now && System.currentTimeMillis() - lastLook < EVERY) return@withLock false
      val before = city.place.value
      val after = take() ?: return@withLock false
      after != before
    }
  }

  private suspend fun take(): PracticePlace? {
    val kept = city.place.value ?: return null
    if (!city.follows.value || !places.allowed) return null
    val found = (places.locate() as? Places.Found.Place)?.place ?: return null
    lastLook = System.currentTimeMillis()
    city.located(lastLook)
    if (found.distanceTo(kept) <= MOVED && found.label == kept.label) return kept
    city.keep(found)
    return found
  }

  private companion object {
    const val EVERY = 5 * 60_000L
    const val MOVED = 20_000.0
  }
}
