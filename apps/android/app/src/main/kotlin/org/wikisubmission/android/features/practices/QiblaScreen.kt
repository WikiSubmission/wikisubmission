package org.wikisubmission.android.features.practices

import android.content.Context
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.Surface
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.LatLngBounds
import com.google.android.gms.maps.model.MapStyleOptions
import com.google.maps.android.compose.ComposeMapColorScheme
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.MapProperties
import com.google.maps.android.compose.MapUiSettings
import com.google.maps.android.compose.Marker
import com.google.maps.android.compose.MarkerState
import com.google.maps.android.compose.Polyline
import com.google.maps.android.compose.rememberCameraPositionState
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.Segmented
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** Where the phone points, as the iOS app's `Compass` gives it: true north, and whether the reading is rough. */
private class Heading(val degrees: Double, val rough: Boolean)

/**
 * The phone's heading from its rotation sensor, turned to true north by the city's magnetic
 * declination, so it needs no location of its own; read as the top of the screen points.
 * Null until a reading comes, and while the sensor says it cannot be trusted at all.
 */
@Composable
private fun rememberHeading(place: PracticePlace): Pair<Boolean, Heading?> {
  val context = LocalContext.current
  val manager = remember { context.getSystemService(Context.SENSOR_SERVICE) as SensorManager }
  val sensor = remember { manager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR) }
  var heading by remember { mutableStateOf<Heading?>(null) }
  val declination = remember(place) { GeomagneticField(place.latitude.toFloat(), place.longitude.toFloat(), 0f, System.currentTimeMillis()).declination.toDouble() }
  val view = LocalView.current
  DisposableEffect(sensor, declination) {
    if (sensor == null) return@DisposableEffect onDispose {}
    var accuracy = SensorManager.SENSOR_STATUS_ACCURACY_HIGH
    val matrix = FloatArray(9)
    val turned = FloatArray(9)
    val angles = FloatArray(3)
    val listener =
      object : SensorEventListener {
        override fun onSensorChanged(event: SensorEvent) {
          SensorManager.getRotationMatrixFromVector(matrix, event.values)
          // Read as the top of the screen points, so a phone turned on its side still faces right.
          @Suppress("DEPRECATION")
          val rotation = (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) view.display?.rotation else view.display?.rotation) ?: Surface.ROTATION_0
          val (x, y) =
            when (rotation) {
              Surface.ROTATION_90 -> SensorManager.AXIS_Y to SensorManager.AXIS_MINUS_X
              Surface.ROTATION_180 -> SensorManager.AXIS_MINUS_X to SensorManager.AXIS_MINUS_Y
              Surface.ROTATION_270 -> SensorManager.AXIS_MINUS_Y to SensorManager.AXIS_X
              else -> SensorManager.AXIS_X to SensorManager.AXIS_Y
            }
          SensorManager.remapCoordinateSystem(matrix, x, y, turned)
          SensorManager.getOrientation(turned, angles)
          val magnetic = Math.toDegrees(angles[0].toDouble())
          if (accuracy == SensorManager.SENSOR_STATUS_UNRELIABLE) {
            heading = null
            return
          }
          heading = Heading((magnetic + declination + 360) % 360, rough = accuracy <= SensorManager.SENSOR_STATUS_ACCURACY_LOW)
        }

        override fun onAccuracyChanged(changed: Sensor, value: Int) {
          accuracy = value
        }
      }
    manager.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
    onDispose { manager.unregisterListener(listener) }
  }
  return (sensor != null) to heading
}

/**
 * Prayer direction, as the iOS app's `QiblaView`: the qibla from the kept city and the method that
 * works it out; then a dial whose dot is the Kaaba and whose notch is where the phone points, meeting
 * in the accent while the phone faces it, beside the status and the heading or how far off; then
 * the map turned as the phone is held, the way drawn from the city to the Kaaba. Each thirty
 * degrees turned is felt, and each closer zone.
 */
@Composable
fun QiblaScreen(onBack: () -> Unit) {
  val city = LocalCity.current
  val kept by city.place.collectAsStateWithLifecycle()
  val stored by city.qiblaMethod.collectAsStateWithLifecycle()
  val title = stringResource(R.string.pr_direction)
  RoomScaffold(bar = { StackBar(onBack, title = { RoleText(title, WSTokens.Role.label, Modifier.semantics { heading() }, maxLines = 1) }) }) { bars ->
    val place = kept ?: return@RoomScaffold
    val method = Qibla.method(stored, place)
    val qibla = Qibla.bearing(place, method)
    val (available, heading) = rememberHeading(place)
    val difference = heading?.let { Qibla.difference(it.degrees, qibla) }
    val standing = difference?.let { Qibla.standing(it) }
    val view = LocalView.current
    // The marks and the closer zones, felt.
    var mark by remember { mutableStateOf<Int?>(null) }
    var zone by remember { mutableStateOf<Qibla.Standing?>(null) }
    LaunchedEffect(heading?.degrees?.toInt()) {
      val now = heading ?: return@LaunchedEffect
      val next = Qibla.mark(now.degrees, mark)
      if (next != null && next != mark) view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
      mark = next
    }
    LaunchedEffect(standing) {
      val old = zone
      val closer = standing != null && (if (old == null) standing <= Qibla.Standing.VeryClose else standing < old)
      if (closer) view.performHapticFeedback(if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.LONG_PRESS)
      zone = standing
    }
    Box(Modifier.fillMaxSize().padding(bars), contentAlignment = Alignment.TopCenter) {
      Column(
        Modifier.widthIn(max = WSTokens.Screen.reading).fillMaxSize().padding(horizontal = WSTokens.Space.pageMargin).padding(top = WSTokens.Space.sm, bottom = WSTokens.Space.md),
        verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
      ) {
        Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
          Column {
            RoleText(directionWords(qibla), WSTokens.Role.heading)
            RoleText(place.label, WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
          }
          Segmented(
            Qibla.Method.entries.map { it to stringResource(if (it == Qibla.Method.Worldwide) R.string.pr_worldwide else R.string.pr_north_america) },
            method,
            { city.keepQiblaMethod(it) },
          )
        }
        if (available) Pointer(qibla, heading, difference, standing) else EmptyState(stringResource(R.string.pr_no_compass))
        if (mapAvailable) QiblaMap(place, method, heading?.degrees, standing == Qibla.Standing.Aligned, Modifier.weight(1f))
      }
    }
  }
}

/** The dial beside the status, and the heading or which way to turn. */
@Composable
private fun Pointer(qibla: Double, heading: Heading?, difference: Double?, standing: Qibla.Standing?) {
  val aligned = standing == Qibla.Standing.Aligned
  val status =
    when (standing) {
      null -> stringResource(R.string.pr_finding_north)
      Qibla.Standing.Aligned -> stringResource(R.string.pr_facing)
      Qibla.Standing.VeryClose, Qibla.Standing.Close -> stringResource(R.string.pr_close)
      Qibla.Standing.Far -> stringResource(R.string.pr_keep_turning)
    }
  val turn = heading?.let { Qibla.turnsLeft(it.degrees, qibla) }?.let { stringResource(if (it) R.string.pr_turn_left else R.string.pr_turn_right) }
  val detail =
    when {
      heading == null -> stringResource(R.string.pr_turn_slowly)
      heading.rough -> stringResource(R.string.pr_low_accuracy)
      difference != null && Qibla.saysTurn(difference) && turn != null -> stringResource(R.string.pr_off_by, turn, difference.toInt())
      else -> stringResource(R.string.pr_heading, heading.degrees.toInt())
    }
  Row(
    Modifier.fillMaxWidth().glassSurface().padding(WSTokens.Space.md).clearAndSetSemantics {
      contentDescription = "$status. $detail"
      liveRegion = LiveRegionMode.Polite
    },
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
  ) {
    Dial(heading?.let { qibla - it.degrees }, aligned)
    Column {
      RoleText(status, WSTokens.Role.heading, tone = if (aligned) WSTokens.Color.accent else WSTokens.Color.ink1, maxLines = 1)
      RoleText(detail, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 1, features = "tnum")
    }
  }
}

/**
 * The way to the Kaaba as a dial, read as a compass is: the notch at the top is where the phone
 * points, and the dot on the ring is the Kaaba, meeting the notch as the phone faces it, when the
 * ring and the dot take the accent. Before north is found the ring stands empty.
 */
@Composable
private fun Dial(offset: Double?, aligned: Boolean) {
  val tone = (if (aligned) WSTokens.Color.accent else WSTokens.Color.ink1).color
  val ring = (if (aligned) WSTokens.Color.accent else WSTokens.Color.hairline2).color
  val line = WSTokens.hairline * 3
  Canvas(Modifier.size(WSTokens.Space.hit)) {
    val side = size.minDimension
    val dot = side * 0.24f
    val notch = side * 0.16f
    val stroke = line.toPx()
    val radius = side / 2 - dot / 2
    drawCircle(ring, radius = radius, style = Stroke(stroke))
    drawLine(tone, Offset(center.x, center.y - radius), Offset(center.x, center.y - radius + notch), strokeWidth = stroke)
    if (offset != null) rotate(offset.toFloat()) { drawCircle(tone, radius = dot / 2, center = Offset(center.x, center.y - radius)) }
  }
}

/**
 * The map turned as the phone is held, as the iOS app's: the city at the middle, the top where the
 * phone points, the way to the Kaaba drawn from it (a great circle for Worldwide, straight on the
 * map for North America, whose angle is the flat map's), in the accent while the phone faces it.
 * A hand on the map stops it turning; Whole way shows the city and the Kaaba both, and the city's
 * button takes it back.
 */
@Composable
private fun QiblaMap(place: PracticePlace, method: Qibla.Method, heading: Double?, aligned: Boolean, modifier: Modifier) {
  val here = LatLng(place.latitude, place.longitude)
  val kaaba = LatLng(Qibla.KAABA_LATITUDE, Qibla.KAABA_LONGITUDE)
  val camera = rememberCameraPositionState { position = CameraPosition.fromLatLngZoom(here, OPENING_ZOOM) }
  var following by remember { mutableStateOf(true) }
  val scope = rememberCoroutineScope()
  val dark = LocalDarkAppearance.current
  // A move the reader made, not one the heading did, stops the map following.
  LaunchedEffect(camera.cameraMoveStartedReason) {
    if (camera.cameraMoveStartedReason == com.google.maps.android.compose.CameraMoveStartedReason.GESTURE) following = false
  }
  LaunchedEffect(heading?.toInt(), following) {
    if (!following || heading == null) return@LaunchedEffect
    val at = camera.position
    camera.move(CameraUpdateFactory.newCameraPosition(CameraPosition.builder(at).target(here).bearing(heading.toFloat()).build()))
  }
  val label = stringResource(R.string.pr_map_of, place.label)
  Box(modifier.fillMaxWidth().clip(RoundedCornerShape(WSTokens.Radius.card)).glassSurface().semantics { contentDescription = label }) {
    GoogleMap(
      cameraPositionState = camera,
      properties = MapProperties(mapStyleOptions = MapStyleOptions(NO_PLACES)),
      uiSettings = MapUiSettings(zoomControlsEnabled = false, mapToolbarEnabled = false, compassEnabled = true, myLocationButtonEnabled = false),
      mapColorScheme = if (dark) ComposeMapColorScheme.DARK else ComposeMapColorScheme.LIGHT,
    ) {
      Polyline(listOf(here, kaaba), color = (if (aligned) WSTokens.Color.accent else WSTokens.Color.ink1).color, width = 6f, geodesic = method == Qibla.Method.Worldwide)
      Marker(state = remember(here) { MarkerState(here) }, title = place.label)
      Marker(state = remember { MarkerState(kaaba) }, title = stringResource(R.string.pr_kaaba))
    }
    Row(Modifier.align(Alignment.BottomEnd).padding(WSTokens.Space.sm), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      GlassAction(null, R.drawable.globe_glyph, onClick = {
        following = false
        val both = LatLngBounds.builder().include(here).include(kaaba).build()
        scope.launch { camera.animate(CameraUpdateFactory.newLatLngBounds(both, WHOLE_WAY_PADDING)) }
      }, description = stringResource(R.string.pr_whole_way))
      if (!following) {
        GlassAction(null, R.drawable.location_glyph, onClick = {
          scope.launch { camera.animate(CameraUpdateFactory.newCameraPosition(CameraPosition.fromLatLngZoom(here, OPENING_ZOOM))) }
          following = true
        }, description = stringResource(R.string.pr_back_to, place.label))
      }
    }
  }
}

/** A few hundred kilometers across a phone's map, so the way reads as a direction from the city. */
private const val OPENING_ZOOM = 5f

/** The room kept around the city and the Kaaba in the whole way, in pixels. */
private const val WHOLE_WAY_PADDING = 120 // tokens-allow: the map's own pixel padding, not a layout size
