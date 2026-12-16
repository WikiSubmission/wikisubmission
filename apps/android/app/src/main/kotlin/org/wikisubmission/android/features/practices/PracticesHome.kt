package org.wikisubmission.android.features.practices

import androidx.lifecycle.compose.LifecycleEventEffect
import android.Manifest
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.MapStyleOptions
import com.google.maps.android.compose.ComposeMapColorScheme
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.MapProperties
import com.google.maps.android.compose.MapUiSettings
import com.google.maps.android.compose.Marker
import com.google.maps.android.compose.MarkerState
import com.google.maps.android.compose.rememberCameraPositionState
import java.time.Instant
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.design.Backdrop
import org.wikisubmission.android.design.DRAWN_GONE
import org.wikisubmission.android.design.Drawing
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.Remote
import org.wikisubmission.android.design.rememberRemoteImage
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.ui.layout.ContentScale
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomBar
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.drawnHead
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.design.motionReduced
import org.wikisubmission.android.design.risenOf
import org.wikisubmission.android.features.account.CommunitySheet
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.communities.Community
import org.wikisubmission.android.features.communities.CommunityReads
import org.wikisubmission.android.features.communities.rememberCommunities
import org.wikisubmission.android.backend.Load
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** The ways Practices leads out of its front: its pushed pages, and a link shown in another room. */
class PracticesWays(val onFasting: () -> Unit, val onQibla: () -> Unit, val onOpen: (Route) -> Unit)

/** The minute, moved on at each minute's turn, as the iOS app's `TimelineView(.everyMinute)`. */
@Composable
fun rememberMinute(): Instant =
  produceState(Instant.now()) {
    while (true) {
      value = Instant.now()
      delay(60_000 - System.currentTimeMillis() % 60_000)
    }
  }.value

/**
 * Practices, as the iOS app's `PracticesHome`: opening on the dawn in the amber, the day's head,
 * its five prayers as a card with the next 30 days a sheet away, the modules, the city on the map,
 * a Submitter's community, the afternoon's method and Any place. Without a city, one action:
 * Choose a city.
 */
@Composable
fun PracticesHome(reads: CommunityReads, ways: PracticesWays) {
  val account = LocalAccount.current
  val city = LocalCity.current
  val place by city.place.collectAsStateWithLifecycle()
  var choosing by rememberSaveable { mutableStateOf(false) }
  val list = rememberLazyListState()
  val risen by risenOf(list)
  rememberClockSetting()
  // Looking at the prayers is when a followed city matters, so it is checked as Practices opens
  // or comes back to the front, whenever the last look was: opening it is the person asking.
  val lifecycle = LocalLifecycleOwner.current.lifecycle
  LaunchedEffect(lifecycle) { lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { account.followPlace(now = true) } }
  RoomScaffold(bar = { RoomBar(stringResource(R.string.practices), ground = risen > 0f, notices = true) }) { bars ->
    if (risen < DRAWN_GONE) {
      Backdrop(
        Drawing.Dawn,
        Modifier.fillMaxWidth().height(WSTokens.Figure.hero * 1.2f).drawnHead(bars.calculateTopPadding(), WSTokens.Figure.hero * 0.46f) { risen },
        hue = WSTokens.Color.tileAmber,
        prominence = 1.5f,
      )
    }
    val direction = LocalLayoutDirection.current
    LazyColumn(
      state = list,
      contentPadding =
        PaddingValues(
          start = bars.calculateStartPadding(direction) + WSTokens.Space.pageMargin,
          top = bars.calculateTopPadding(),
          end = bars.calculateEndPadding(direction) + WSTokens.Space.pageMargin,
          bottom = bars.calculateBottomPadding() + WSTokens.Space.xl,
        ),
      horizontalAlignment = Alignment.CenterHorizontally,
    ) {
      val kept = place
      if (kept == null) {
        item(key = "empty") {
          Box(Modifier.widthIn(max = WSTokens.Screen.reading).padding(top = WSTokens.Space.lg)) {
            EmptyState(stringResource(R.string.city_timed)) { GlassAction(stringResource(R.string.choose_city), null, onClick = { choosing = true }) }
          }
        }
      } else {
        item(key = "times") {
          Box(Modifier.widthIn(max = WSTokens.Screen.reading)) { PrayerTimes(kept, reads, ways, change = { choosing = true }) }
        }
      }
    }
  }
  if (choosing) CitySheet(onClose = { choosing = false })
}

/** Whether the head's line has been typed this launch; after, it stands whole. */
private object PracticesEntrance {
  var typed = false
}

/**
 * A day's prayers at the kept city, as the iOS app's `PrayerTimesView`: the head, today as one
 * card with its footnote, Prayer direction, Fasting, the city on the map, a Submitter's community,
 * the afternoon's method, Any place and the way to the Prayer times widget.
 */
@Composable
private fun PrayerTimes(place: PracticePlace, reads: CommunityReads, ways: PracticesWays, change: () -> Unit) {
  val city = LocalCity.current
  val midpoint by city.midpoint.collectAsStateWithLifecycle()
  val stored by city.qiblaMethod.collectAsStateWithLifecycle()
  val now = rememberMinute()
  var scheduling by rememberSaveable { mutableStateOf(false) }
  var explaining by rememberSaveable { mutableStateOf(false) }
  var lookingUp by rememberSaveable { mutableStateOf(false) }
  val locate = rememberUseLocation()
  val day = remember(place, now, midpoint) { PrayerDay.of(place, now, midpoint) }
  if (day == null) {
    Box(Modifier.padding(top = WSTokens.Space.lg)) { EmptyState(stringResource(R.string.pr_cannot, place.label)) }
    return
  }
  Column {
    Head(day, now)
    Spacer(Modifier.height(WSTokens.Space.lg))
    // The footnote is the card's caption, close under it, and the gap below it a step smaller.
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      PrayerDayCard(day, now) { scheduling = true }
      Footnote(place, day, now, midpoint, change, locate, explain = { explaining = true })
    }
    Spacer(Modifier.height(WSTokens.Space.md))
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
    val method = Qibla.method(stored, place)
    val qibla = Qibla.bearing(place, method)
    ModuleCard(stringResource(R.string.pr_direction), R.drawable.qibla_glyph, stringResource(R.string.pr_degrees, qibla.toInt()), pointName(qibla), ways.onQibla) {
      ModuleFigure(R.drawable.qibla_arrow_glyph, qibla.toFloat())
    }
    FastingModule(place, day, now, midpoint, ways.onFasting)
    CityCard(place, change, locate)
    YourCommunityCard(reads, ways)
    MidpointCard(midpoint) { explaining = true }
    ModuleCard(stringResource(R.string.pr_any_place), R.drawable.search, stringResource(R.string.pr_anywhere), stringResource(R.string.pr_without), { lookingUp = true }) {
      ModuleFigure(R.drawable.globe_glyph)
    }
    PrayerWidgetTip()
    }
  }
  if (scheduling) ScheduleSheet(place, midpoint) { scheduling = false }
  if (explaining) MidpointSheet { explaining = false }
  if (lookingUp) AnyPlaceSheet { lookingUp = false }
}

/**
 * The head, as Explore opens on its greeting: one line typed in once a launch, where the day stands
 * in the first ink and what comes next in the second, then the bar from the one to the other.
 */
@Composable
private fun Head(day: PrayerDay, now: Instant) {
  val next = day.upcoming ?: day.next ?: return
  val (lead, rest) = standingOf(day, next, now)
  val text = "$lead $rest"
  val still = motionReduced()
  var typed by remember { mutableIntStateOf(if (PracticesEntrance.typed) Int.MAX_VALUE else 0) }
  LaunchedEffect(Unit) {
    if (PracticesEntrance.typed) return@LaunchedEffect
    for (index in text.indices) {
      typed = index + 1
      if (!still) delay(if (text[index] in ",.") WSTokens.Motion.Duration.type * 3L else WSTokens.Motion.Duration.type / 2L)
    }
    typed = Int.MAX_VALUE
    PracticesEntrance.typed = true
  }
  val ink2 = WSTokens.Color.ink2.color
  val shown =
    buildAnnotatedString {
      val part = text.take(typed)
      val split = minOf(lead.length, part.length)
      append(part.substring(0, split))
      withStyle(SpanStyle(color = ink2)) { append(part.substring(split)) }
    }
  Column(Modifier.padding(top = WSTokens.Space.sm), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
    RoleText(shown, WSTokens.Role.title, Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = text; heading() }, features = "tnum")
    day.current?.let { PrayerProgress(it, next, day.zone, now) }
  }
}

/**
 * Under the day's card, as on iOS: the city a step bolder, and for a city chosen by hand a pencil
 * to change it and Use live location at the trailing end; the midpoint's line while it is in use;
 * when the times were read, with the zone; and when the sun rises, which the card leaves out.
 */
@Composable
private fun Footnote(place: PracticePlace, day: PrayerDay, now: Instant, midpoint: Boolean, change: () -> Unit, locate: UseLocation, explain: () -> Unit) {
  val follows = rememberFollowing()
  Column(Modifier.padding(horizontal = WSTokens.Space.xs), verticalArrangement = Arrangement.spacedBy(WSTokens.hairline * 2)) {
    Row(Modifier.heightIn(min = WSTokens.Space.md), verticalAlignment = Alignment.CenterVertically) {
      RoleText(place.label, WSTokens.Role.caption, tone = WSTokens.Color.ink3, weight = FontWeight.Medium, maxLines = 1)
      if (!follows) {
        val changeCity = stringResource(R.string.pr_change_city)
        Box(
          Modifier.clip(RoundedCornerShape(WSTokens.Radius.control)).clickable(onClickLabel = changeCity, role = Role.Button, onClick = change)
            .semantics { contentDescription = changeCity }.padding(horizontal = WSTokens.Space.xs, vertical = WSTokens.hairline * 2),
        ) {
          Icon(painterResource(R.drawable.edit_glyph), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.accent.color)
        }
        Spacer(Modifier.weight(1f))
        Row(
          Modifier.clip(RoundedCornerShape(WSTokens.Radius.control)).clickable(enabled = !locate.locating, role = Role.Button, onClick = locate.start).padding(WSTokens.hairline * 2),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
        ) {
          Box(Modifier.size(WSTokens.Icon.sm), contentAlignment = Alignment.Center) {
            if (locate.locating) CircularProgressIndicator(Modifier.size(WSTokens.Icon.sm), color = WSTokens.Color.accent.color, strokeWidth = WSTokens.hairline * 2)
            else Icon(painterResource(R.drawable.location_glyph), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.accent.color)
          }
          RoleText(stringResource(R.string.pr_use_live), WSTokens.Role.caption, tone = WSTokens.Color.accent, maxLines = 1)
        }
      }
    }
    if (midpoint) {
      Row(
        Modifier.clip(RoundedCornerShape(WSTokens.Radius.control)).clickable(role = Role.Button, onClick = explain),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
      ) {
        RoleText(stringResource(R.string.pr_midpoint_line), WSTokens.Role.caption, tone = WSTokens.Color.ink3, maxLines = 1)
        Icon(painterResource(R.drawable.info_glyph), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
      }
    }
    RoleText("${Clock.time(now, day.zone)} ${Clock.zoneShort(day.zone, now)}", WSTokens.Role.caption, tone = WSTokens.Color.ink3, maxLines = 1)
    day.times[PrayerEvent.Sunrise]?.let { sunrise ->
      Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        Icon(painterResource(R.drawable.noon_glyph), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
        RoleText(stringResource(R.string.pr_sunrise_at, Clock.time(sunrise, day.zone), Clock.zoneShort(day.zone, sunrise)), WSTokens.Role.caption, tone = WSTokens.Color.ink3, maxLines = 1)
      }
    }
  }
}

/** Fasting, where the month stands, opening the month for the kept city. */
@Composable
private fun FastingModule(place: PracticePlace, day: PrayerDay, now: Instant, midpoint: Boolean, open: () -> Unit) {
  val month = remember(place, day.day, midpoint) { FastingMonth.current(place, now, midpoint) } ?: return
  val zone = day.zone
  val (lead, rest) =
    when (val standing = month.standing(zone, now)) {
      is FastingMonth.Standing.Before ->
        (if (standing.days == 1L) stringResource(R.string.pr_f_tomorrow) else stringResource(R.string.pr_f_in, daySpan(month.first.minusDays(standing.days), month.first))) to
          stringResource(R.string.pr_f_begins, dayLabel(month.first, year = true))
      is FastingMonth.Standing.Fasting -> {
        val lead = stringResource(R.string.pr_f_day, standing.day, standing.of)
        val dawn = standing.today.dawn
        val sunset = standing.today.sunset
        lead to
          when {
            standing.beforeDawn && dawn != null -> stringResource(R.string.pr_f_begins_dawn, Clock.time(dawn, zone))
            sunset != null -> stringResource(R.string.pr_f_breaks, Clock.time(sunset, zone), Clock.span(java.time.Duration.between(now, sunset)))
            else -> stringResource(R.string.pr_fasting)
          }
      }
      is FastingMonth.Standing.Broken -> {
        val dawn = standing.tomorrow?.dawn
        stringResource(R.string.pr_f_day, standing.day, standing.of) to
          (if (dawn != null) stringResource(R.string.pr_f_broken_next, Clock.time(dawn, zone)) else stringResource(R.string.pr_f_broken))
      }
    }
  ModuleCard(stringResource(R.string.pr_fasting), R.drawable.night_glyph, lead, rest, open) { ModuleFigure(R.drawable.moon_glyph) }
}

/**
 * Whether the kept city moves with the phone now: it came from the phone's location, and Android
 * still allows it. The choice outlives the permission, so a screen that says live asks this, read
 * again as the app comes back from the system's settings.
 */
@Composable
fun rememberFollowing(): Boolean {
  val places = LocalPlaces.current
  val follows by LocalCity.current.follows.collectAsStateWithLifecycle()
  var allowed by remember { mutableStateOf(places.allowed) }
  LaunchedEffect(follows) { allowed = places.allowed }
  LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { allowed = places.allowed }
  return follows && allowed
}

/** Use live location, as the iOS app's: the phone's location as the city, which then follows it. */
class UseLocation(val locating: Boolean, val start: () -> Unit)

@Composable
fun rememberUseLocation(): UseLocation {
  val account = LocalAccount.current
  val places = LocalPlaces.current
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  var locating by remember { mutableStateOf(false) }
  fun settings() = context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)))
  fun locate() {
    locating = true
    scope.launch {
      when (val found = places.locate()) {
        is Places.Found.Place -> account.keepPlace(found.place, follows = true)
        is Places.Found.Missed -> if (found.problem == Places.Problem.Off) context.startActivity(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
      }
      locating = false
    }
  }
  val asking = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted -> if (granted) locate() else settings() }
  return UseLocation(locating) { if (places.allowed) locate() else asking.launch(Manifest.permission.ACCESS_COARSE_LOCATION) }
}

/**
 * The kept city on the map, its pin in the accent, with its name and Change beneath, as the iOS
 * app's `CityCard`; moved off the city by hand, the way back. Beneath the card, where the city came
 * from: the phone's location and when, or chosen by hand with the way to use the location.
 */
@Composable
private fun CityCard(place: PracticePlace, change: () -> Unit, locate: UseLocation) {
  val city = LocalCity.current
  val follows by city.follows.collectAsStateWithLifecycle()
  val locatedAt by city.locatedAt.collectAsStateWithLifecycle()
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(WSTokens.Radius.card)).glassSurface()) {
      if (mapAvailable) CityMap(place)
      Row(Modifier.fillMaxWidth().padding(WSTokens.Space.md), verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.hairline * 2)) {
          SmallHead(stringResource(R.string.pr_your_city), R.drawable.place_glyph)
          RoleText(place.label, WSTokens.Role.label)
        }
        GlassAction(stringResource(R.string.pr_change), null, onClick = change)
      }
    }
    val note = Modifier.padding(horizontal = WSTokens.Space.xs)
    if (rememberFollowing()) {
      RoleText(locatedAt?.let { stringResource(R.string.pr_from_location, locatedPhrase(it)) } ?: stringResource(R.string.pr_follows), WSTokens.Role.caption, note, tone = WSTokens.Color.ink3)
    } else {
      val link = stringResource(R.string.pr_manual_link)
      val words = stringResource(if (follows) R.string.pr_live_off else R.string.pr_manual, link)
      val accent = WSTokens.Color.accent.color
      val text =
        buildAnnotatedString {
          val at = words.indexOf(link)
          append(words.substring(0, maxOf(at, 0)))
          if (at >= 0) {
            withLink(LinkAnnotation.Clickable("locate", TextLinkStyles(SpanStyle(color = accent))) { if (!locate.locating) locate.start() }) { append(link) }
            append(words.substring(at + link.length))
          }
        }
      RoleText(text, WSTokens.Role.caption, note, tone = WSTokens.Color.ink2)
    }
  }
}

/** A card's small head: its glyph and name in small capitals in the third ink. */
@Composable
private fun SmallHead(name: String, glyph: Int) {
  Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    Icon(painterResource(glyph), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
    RoleText(name.uppercase(java.util.Locale.getDefault()), WSTokens.Role.caption, tone = WSTokens.Color.ink3, weight = FontWeight.SemiBold)
  }
}

/** The city on Google's map, at the iOS card's height, with the way back once moved off it. */
@Composable
private fun CityMap(place: PracticePlace) {
  val pin = LatLng(place.latitude, place.longitude)
  val home = CameraPosition.fromLatLngZoom(pin, CITY_ZOOM)
  val camera = rememberCameraPositionState(key = "${place.latitude},${place.longitude}") { position = home }
  val scope = rememberCoroutineScope()
  val dark = LocalDarkAppearance.current
  val moved = !camera.isMoving && (PracticePlace.meters(camera.position.target.latitude, camera.position.target.longitude, pin.latitude, pin.longitude) > 1_000 || kotlin.math.abs(camera.position.zoom - CITY_ZOOM) > 0.5f)
  val label = stringResource(R.string.pr_map_of, place.label)
  Box(Modifier.fillMaxWidth().height(WSTokens.Space.xl * 4).semantics { contentDescription = label }) {
    GoogleMap(
      cameraPositionState = camera,
      properties = MapProperties(mapStyleOptions = MapStyleOptions(NO_PLACES)),
      uiSettings = MapUiSettings(zoomControlsEnabled = false, mapToolbarEnabled = false, compassEnabled = false, myLocationButtonEnabled = false),
      mapColorScheme = if (dark) ComposeMapColorScheme.DARK else ComposeMapColorScheme.LIGHT,
    ) {
      Marker(state = remember(pin) { MarkerState(pin) }, title = place.label)
    }
    if (moved) {
      GlassAction(
        null,
        R.drawable.location_glyph,
        onClick = { scope.launch { camera.animate(CameraUpdateFactory.newCameraPosition(home)) } },
        Modifier.align(Alignment.BottomEnd).padding(WSTokens.Space.sm),
        description = stringResource(R.string.pr_back_to, place.label),
      )
    }
  }
}

/**
 * A signed-in Submitter's community under the city, as the iOS app's `YourCommunityCard`: its
 * picture above, its city and where it is, and Change; without one, the way to choose. Anyone
 * else sees nothing.
 */
@Composable
private fun YourCommunityCard(reads: CommunityReads, ways: PracticesWays) {
  val account = LocalAccount.current
  val profile by account.profile.collectAsStateWithLifecycle()
  val mine = profile ?: return
  if (mine.religion != "submitter") return
  var choosing by rememberSaveable { mutableStateOf(false) }
  val id = mine.communityId
  if (id == null) {
    EmptyState(stringResource(R.string.pr_community_empty)) { GlassAction(stringResource(R.string.pr_choose_community), null, onClick = { choosing = true }) }
  } else {
    val all = (rememberCommunities(reads, 0) as? Load.Ready)?.value
    // Nothing until the communities are read, so a kept one never flashes as none.
    val community = all?.firstOrNull { it.id == id }
    if (community != null) CommunityCard(community, open = { ways.onOpen(Route.Community(community.id)) }, change = { choosing = true })
  }
  if (choosing) CommunitySheet(mine) { choosing = false }
}

@Composable
private fun CommunityCard(community: Community, open: () -> Unit, change: () -> Unit) {
  val opens = stringResource(R.string.pr_opens_community)
  Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(WSTokens.Radius.card)).glassSurface()) {
    val picture = community.picture
    val point = community.point
    // Without a picture, where it gathers on the map, as the iOS card stands.
    if (picture == null && point != null && mapAvailable) {
      val at = LatLng(point.first, point.second)
      val dark = LocalDarkAppearance.current
      Box(Modifier.fillMaxWidth().height(WSTokens.Space.xl * 4)) {
        GoogleMap(
          cameraPositionState = rememberCameraPositionState(key = community.id) { position = CameraPosition.fromLatLngZoom(at, COMMUNITY_ZOOM) },
          properties = MapProperties(mapStyleOptions = MapStyleOptions(NO_PLACES)),
          uiSettings = MapUiSettings(zoomControlsEnabled = false, mapToolbarEnabled = false, compassEnabled = false, myLocationButtonEnabled = false, scrollGesturesEnabled = false, zoomGesturesEnabled = false, rotationGesturesEnabled = false, tiltGesturesEnabled = false),
          mapColorScheme = if (dark) ComposeMapColorScheme.DARK else ComposeMapColorScheme.LIGHT,
          onMapClick = { open() },
        ) {
          Marker(state = remember(at) { MarkerState(at) }, title = community.city)
        }
      }
    }
    if (picture != null) {
      val image by rememberRemoteImage(picture)
      Box(Modifier.fillMaxWidth().height(WSTokens.Space.xl * 4).background(WSTokens.Color.fill.color).clickable(onClickLabel = opens, onClick = open)) {
        (image as? Remote.Loaded)?.let { Image(it.image, contentDescription = null, Modifier.matchParentSize(), contentScale = ContentScale.Crop) }
      }
    }
    Row(Modifier.fillMaxWidth().padding(WSTokens.Space.md), verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      Column(
        Modifier.weight(1f).clip(RoundedCornerShape(WSTokens.Radius.control)).clickable(onClickLabel = opens, onClick = open).semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(WSTokens.hairline * 2),
      ) {
        SmallHead(stringResource(R.string.community_yours), R.drawable.person)
        RoleText(community.city, WSTokens.Role.label)
        if (community.place.isNotEmpty()) RoleText(community.place, WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
      }
      GlassAction(stringResource(R.string.pr_change), null, onClick = change)
    }
  }
}

/**
 * The afternoon prayer's method, as the iOS app's `MidpointCard`: headed as the modules are, with
 * one plain line, the method in use; no figure and no accent, so it stands back among the cards.
 */
@Composable
private fun MidpointCard(on: Boolean, open: () -> Unit) {
  val name = stringResource(R.string.pr_afternoon_prayer)
  Column(
    Modifier.fillMaxWidth().clip(RoundedCornerShape(WSTokens.Radius.card)).clickable(onClickLabel = name, onClick = open).glassSurface().padding(WSTokens.Space.md)
      .semantics(mergeDescendants = true) {},
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    ModuleHead(name, R.drawable.afternoon_glyph, opens = true)
    RoleText(stringResource(if (on) R.string.pr_midpoint_method else R.string.pr_standard_method), WSTokens.Role.label)
  }
}

/** The map's zoom over a city, some forty kilometers across, as the iOS card opens. */
private const val CITY_ZOOM = 10.5f

/** Some four kilometers across, as the iOS card frames where a community gathers. */
private const val COMMUNITY_ZOOM = 13.5f
