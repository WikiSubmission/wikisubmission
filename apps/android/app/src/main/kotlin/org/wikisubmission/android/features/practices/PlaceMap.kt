package org.wikisubmission.android.features.practices

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.MapStyleOptions
import com.google.maps.android.compose.ComposeMapColorScheme
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.MapProperties
import com.google.maps.android.compose.MapUiSettings
import com.google.maps.android.compose.rememberCameraPositionState
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import org.wikisubmission.android.BuildConfig
import org.wikisubmission.android.R
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * A place chosen by moving Google's map under a pin at its center, as the iOS app's `PlaceMap`
 * moves Apple's: the pin lifts while the map moves; once it rests, the geocoder names what lies
 * beneath, and Set beside the name keeps it. A place chosen another way (typed or located) is
 * handed in as `shown`: the map moves to it and names it as it was named there.
 *
 * As on iOS: the geocoder is asked only once the map has rested a moment; zoomed out past a
 * region the pin stands over too much to be a city, so the bar says to zoom in; over the sea, or
 * wherever nothing is named, it asks for land; a question that fails says so, with Try again.
 */
@Composable
fun PlaceMap(
  places: Places,
  initial: PracticePlace?,
  shown: PracticePlace?,
  modifier: Modifier = Modifier,
  /** The kept city where it follows the phone: while the pin rests on it, the bar says so. */
  located: PracticePlace? = null,
  search: (() -> Unit)? = null,
  /** Told of the place under the pin as it is named, and of none while the map moves or names nothing. */
  reads: (PracticePlace?) -> Unit = {},
  /** Set in the bar keeps the place named; without it the screen around the map keeps it, as the city step's Continue does. */
  pick: ((PracticePlace) -> Unit)? = null,
) {
  val start = shown ?: initial
  val camera = rememberCameraPositionState {
    position = start?.let { CameraPosition.fromLatLngZoom(LatLng(it.latitude, it.longitude), CITY_ZOOM) } ?: CameraPosition.fromLatLngZoom(LatLng(WORLD_LAT, 0.0), WORLD_ZOOM)
  }
  var reading by remember { mutableStateOf<Reading>(start?.let { Reading.Named(it) } ?: Reading.Moving) }
  // The place handed in while the map moves to it, so its own motion is not read as the person's.
  var steering by remember { mutableStateOf(shown) }
  var tries by remember { mutableIntStateOf(0) }
  val allowed = places.allowed
  LaunchedEffect(reading) { reads((reading as? Reading.Named)?.place) }

  LaunchedEffect(shown) {
    val place = shown ?: return@LaunchedEffect
    reading = Reading.Named(place)
    steering = place
    camera.animate(CameraUpdateFactory.newLatLngZoom(LatLng(place.latitude, place.longitude), CITY_ZOOM), WSTokens.Motion.Duration.turn)
  }
  LaunchedEffect(camera.isMoving) {
    if (camera.isMoving) {
      if (steering == null) reading = Reading.Moving
      return@LaunchedEffect
    }
    // The map came to the place handed to it: it keeps the name it came with.
    steering?.let { place ->
      steering = null
      val at = camera.position.target
      if (PracticePlace.meters(at.latitude, at.longitude, place.latitude, place.longitude) < 1_000) return@LaunchedEffect
    }
    if (reading !is Reading.Moving) return@LaunchedEffect
    tries++
  }
  LaunchedEffect(tries) {
    if (tries == 0) return@LaunchedEffect
    val bounds = camera.projection?.visibleRegion?.latLngBounds
    if (bounds != null && bounds.northeast.latitude - bounds.southwest.latitude > WIDEST) {
      reading = Reading.ZoomIn
      return@LaunchedEffect
    }
    delay(REST)
    reading = Reading.Asking
    val at = camera.position.target
    reading =
      try {
        places.placeAt(at.latitude, at.longitude)?.let { Reading.Named(it) } ?: Reading.Nothing
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (failed: IOException) {
        Reading.Failed
      }
  }

  val dark = LocalDarkAppearance.current
  val label = stringResource(R.string.map_label)
  Box(modifier.clip(RoundedCornerShape(WSTokens.Radius.card)).semantics { contentDescription = label }) {
    GoogleMap(
      cameraPositionState = camera,
      properties = MapProperties(isMyLocationEnabled = allowed, mapStyleOptions = MapStyleOptions(NO_PLACES)),
      uiSettings = MapUiSettings(myLocationButtonEnabled = allowed, zoomControlsEnabled = false, mapToolbarEnabled = false, compassEnabled = true),
      mapColorScheme = if (dark) ComposeMapColorScheme.DARK else ComposeMapColorScheme.LIGHT,
    )
    Pin(lifted = reading is Reading.Moving, Modifier.align(Alignment.Center))
    Bar(reading, located, search, retry = { tries++ }, pick, Modifier.align(Alignment.BottomCenter).padding(WSTokens.Space.sm))
  }
}

/** Whether this build has Google's map; without its key the city is chosen by name and location alone. */
val mapAvailable: Boolean get() = BuildConfig.HAS_MAPS

/** What lies under the pin, as far as it is known. */
private sealed interface Reading {
  data object Moving : Reading

  data object Asking : Reading

  data class Named(val place: PracticePlace) : Reading

  data object ZoomIn : Reading

  data object Nothing : Reading

  data object Failed : Reading
}

/** The pin at the map's center, its point on the center, lifted a little while the map moves. */
@Composable
private fun Pin(lifted: Boolean, modifier: Modifier) {
  val lift by animateFloatAsState(if (lifted) 1f else 0f, tween(WSTokens.Motion.Duration.fast), label = "pin")
  Column(modifier.offset(y = -WSTokens.Icon.lg / 2), horizontalAlignment = Alignment.CenterHorizontally) {
    Icon(painterResource(R.drawable.place_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.lg).offset(y = -WSTokens.Space.xs * lift), tint = WSTokens.Color.accent.color)
    Box(Modifier.size(WSTokens.hairline * 4).clip(CircleShape).background(WSTokens.Color.ink3.color))
  }
}

/** What lies under the pin, and Set where it can be kept, on glass at the map's foot. */
@Composable
private fun Bar(reading: Reading, located: PracticePlace?, search: (() -> Unit)?, retry: () -> Unit, pick: ((PracticePlace) -> Unit)?, modifier: Modifier) {
  Row(
    modifier.fillMaxWidth().glassSurface().padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    @Composable
    fun Said(words: Int) = RoleText(stringResource(words), WSTokens.Role.subhead, Modifier.weight(1f), tone = WSTokens.Color.ink2, maxLines = 2)
    when (reading) {
      Reading.Moving -> Said(R.string.map_move)
      Reading.Asking -> {
        CircularProgressIndicator(Modifier.size(WSTokens.Icon.sm), color = WSTokens.Color.ink3.color, strokeWidth = WSTokens.hairline * 2)
        Said(R.string.map_finding)
      }
      Reading.ZoomIn ->
        if (search != null) {
          Row(
            Modifier.weight(1f).clickable(role = Role.Button, onClick = search),
            horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Icon(painterResource(R.drawable.search), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
            RoleText(stringResource(R.string.map_enter_city), WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
          }
        } else {
          Said(R.string.map_zoom_in)
        }
      Reading.Nothing -> Said(R.string.map_land)
      Reading.Failed -> {
        Said(R.string.map_failed)
        GlassAction(stringResource(R.string.try_again), null, onClick = retry)
      }
      is Reading.Named -> {
        val here = located != null && reading.place.distanceTo(located) < 1_000
        Icon(
          painterResource(if (here) R.drawable.location_glyph else R.drawable.place_glyph),
          contentDescription = null,
          Modifier.size(WSTokens.Icon.sm),
          tint = WSTokens.Color.ink1.color,
        )
        RoleText(reading.place.label, WSTokens.Role.subhead, Modifier.weight(1f), maxLines = 1)
        if (here) {
          Icon(painterResource(R.drawable.done_glyph), stringResource(R.string.device_location), Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.success.color)
        } else if (pick != null) {
          GlassAction(stringResource(R.string.set), null, onClick = { pick(reading.place) })
        }
      }
    }
    // Wherever the bar is not already the field, the way to type a city stays at its end.
    if (search != null && reading != Reading.ZoomIn) {
      Box(Modifier.size(WSTokens.Space.hitSm).clickable(role = Role.Button, onClick = search), contentAlignment = Alignment.Center) {
        Icon(painterResource(R.drawable.search), stringResource(R.string.map_enter_city), Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink2.color)
      }
    }
  }
}

/** A city's room on the map: about forty kilometers across. */
private const val CITY_ZOOM = 10f
private const val WORLD_ZOOM = 1f
private const val WORLD_LAT = 20.0
/** Wider than this many degrees of latitude, the pin stands over a region, not a city. */
private const val WIDEST = 2.0
/** How long the map rests before the geocoder is asked, which refuses questions asked too often. */
private const val REST = 450L
/** Points of interest left off, as the iOS map excludes them: the map is for a city, not a shop. */
internal const val NO_PLACES = """[{"featureType":"poi","stylers":[{"visibility":"off"}]}]"""
