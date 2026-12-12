package org.wikisubmission.android.features.practices

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.ChoiceRow
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.SearchField
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** The city and the ways to place one, shared by every screen that asks for it. */
val LocalCity = staticCompositionLocalOf<City> { error("No city provided") }
val LocalPlaces = staticCompositionLocalOf<Places> { error("No places provided") }

/**
 * Your city, as the iOS app's `CitySheet` and the site's dialog have it: a field that finds cities
 * as they are typed, Use my location, and Remove once there is a city; and before anything is
 * typed, the map, which sets a place by moving it under its pin (`PlaceMap`). A city typed is
 * shown on the map first, and Set there keeps it; the phone's own location is the place itself,
 * so it is kept at once. A build without Google's map keeps a city typed at once.
 */
@Composable
fun CitySheet(onClose: () -> Unit) {
  val account = LocalAccount.current
  val city = LocalCity.current
  val places = LocalPlaces.current
  val place by city.place.collectAsStateWithLifecycle()
  val follows by city.follows.collectAsStateWithLifecycle()
  var query by rememberSaveable { mutableStateOf("") }
  // A city typed, shown on the map to be confirmed.
  var shown by remember { mutableStateOf<PracticePlace?>(null) }
  var confirmsRemoval by rememberSaveable { mutableStateOf(false) }
  var locating by remember { mutableStateOf(false) }
  var problem by remember { mutableStateOf<Places.Problem?>(null) }
  val scope = rememberCoroutineScope()
  val following = follows && place != null && places.allowed

  /** Kept as the person's city, following them only where it came from where they are. */
  fun finish(chosen: PracticePlace, located: Boolean) {
    account.keepPlace(chosen, follows = located)
    onClose()
  }

  fun locate() {
    locating = true
    problem = null
    scope.launch {
      when (val found = places.locate()) {
        is Places.Found.Place -> finish(found.place, located = true)
        is Places.Found.Missed -> problem = found.problem
      }
      locating = false
    }
  }
  val asking = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted -> if (granted) locate() else problem = Places.Problem.Off }

  // A city that follows the phone is looked at again as the sheet opens, so the map speaks of
  // where the phone is now; where that moved it, the map goes there too.
  LaunchedEffect(Unit) {
    if (!following) return@LaunchedEffect
    val before = city.place.value
    account.followPlace(now = true)
    val now = city.place.value
    if (now != null && now != before && query.isEmpty() && shown == null) shown = now
  }

  Sheet(onDismiss = onClose, detents = Detents.Large) {
    val focus = LocalFocusManager.current
    SheetBar(stringResource(R.string.your_city), leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) })
    SearchField(
      query,
      onValue = { query = it },
      prompt = stringResource(R.string.city_prompt),
      onSubmit = { focus.clearFocus() },
      modifier = Modifier.padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs),
    )
    if (query.isBlank()) {
      Here(place, shown, located = if (following) place else null, pick = { finish(it, located = false) })
      Column(
        Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm),
        verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
        horizontalAlignment = Alignment.CenterHorizontally,
      ) {
        when (problem) {
          // Not an error to be scolded for: a setting, and the way to it.
          Places.Problem.Off -> {
            val context = LocalContext.current
            RoleText(stringResource(R.string.location_off), WSTokens.Role.subhead, tone = WSTokens.Color.ink2, align = TextAlign.Center)
            PrimaryAction(stringResource(R.string.open_settings), onClick = {
              context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)))
            })
          }
          Places.Problem.Unfound -> RoleText(stringResource(R.string.location_unfound), WSTokens.Role.subhead, tone = WSTokens.Color.ink2, align = TextAlign.Center)
          null -> Unit
        }
        if (following) {
          // Already moving with the phone: nothing to ask for, so the state is said instead.
          Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
            Icon(painterResource(R.drawable.location_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink2.color)
            RoleText(stringResource(R.string.using_live_location), WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
          }
        } else if (problem != Places.Problem.Off) {
          PrimaryAction(
            stringResource(R.string.use_my_location),
            onClick = { if (places.allowed) locate() else asking.launch(Manifest.permission.ACCESS_COARSE_LOCATION) },
            busy = locating,
            glyph = R.drawable.location_glyph,
          )
        }
        if (place != null) {
          GlassAction(
            stringResource(R.string.remove),
            R.drawable.trash_glyph,
            onClick = { confirmsRemoval = true },
            Modifier.fillMaxWidth(),
            large = true,
            tone = WSTokens.Color.danger,
          )
        }
      }
    } else {
      Matches(places, query, Modifier.weight(1f)) { chosen ->
        if (mapAvailable) {
          query = ""
          focus.clearFocus()
          shown = chosen
        } else {
          finish(chosen, located = false)
        }
      }
    }
  }
  if (confirmsRemoval) {
    AlertDialog(
      onDismissRequest = { confirmsRemoval = false },
      title = { Text(stringResource(R.string.city_remove_question, place?.label.orEmpty())) },
      confirmButton = {
        TextButton(onClick = {
          confirmsRemoval = false
          account.keepPlace(null, follows = false)
          onClose()
        }) { Text(stringResource(R.string.remove), color = WSTokens.Color.danger.color) }
      },
      dismissButton = { TextButton(onClick = { confirmsRemoval = false }) { Text(stringResource(R.string.cancel)) } },
    )
  }
}

/**
 * A city looked up by name and handed back, as the iOS app's `CitySearch`: the city step's way to
 * type a city, which its map then shows under the pin.
 */
@Composable
fun CitySearch(onClose: () -> Unit, chosen: (PracticePlace) -> Unit) {
  var query by rememberSaveable { mutableStateOf("") }
  val focus = LocalFocusManager.current
  Sheet(onDismiss = onClose, detents = Detents.Large) {
    SheetBar(stringResource(R.string.map_enter_city), leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) })
    SearchField(
      query,
      onValue = { query = it },
      prompt = stringResource(R.string.city_prompt),
      onSubmit = { focus.clearFocus() },
      modifier = Modifier.padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs),
    )
    if (query.isNotBlank()) {
      Matches(LocalPlaces.current, query, Modifier.weight(1f)) {
        chosen(it)
        onClose()
      }
    } else {
      Spacer(Modifier.weight(1f))
    }
  }
}

/**
 * Before anything is typed: the map in the sheet's room, framed on the kept city with its address
 * beneath, to set a place by moving it under its pin; where the build has no map, the kept city
 * named, with its address.
 */
@Composable
private fun ColumnScope.Here(place: PracticePlace?, shown: PracticePlace?, located: PracticePlace?, pick: (PracticePlace) -> Unit) {
  val places = LocalPlaces.current
  val address by produceState<String?>(null, place) { value = place?.let { places.addressLine(it) } }
  Column(Modifier.weight(1f).fillMaxWidth().padding(horizontal = WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    if (mapAvailable) {
      PlaceMap(places, initial = place, shown = shown, Modifier.fillMaxWidth().weight(1f), located = located, pick = pick)
    } else if (place != null) {
      Spacer(Modifier.size(WSTokens.Space.md))
      RoleText(place.label, WSTokens.Role.heading, Modifier.padding(horizontal = WSTokens.Space.xs))
    }
    if (place != null) {
      address?.let { RoleText(it, WSTokens.Role.caption, Modifier.padding(horizontal = WSTokens.Space.xs), tone = WSTokens.Color.ink3) }
    }
  }
}

/**
 * The places the words typed match, as rows; a tap hands the city on, with its point and clock.
 * The geocoder is asked once the words have rested, since it answers whole names, not letters.
 */
@Composable
internal fun Matches(places: Places, query: String, modifier: Modifier, chosen: (PracticePlace) -> Unit) {
  val scope = rememberCoroutineScope()
  var found by remember { mutableStateOf<List<Places.Suggestion>?>(null) }
  var failed by remember { mutableStateOf(false) }
  var unavailable by remember { mutableStateOf(false) }
  LaunchedEffect(query) {
    found = null
    failed = false
    delay(SETTLE)
    try {
      found = places.search(query.trim())
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (absent: Places.Unavailable) {
      unavailable = true
    } catch (unreached: IOException) {
      failed = true
    }
  }
  Box(modifier.fillMaxSize()) {
    when {
      unavailable -> EmptyState(stringResource(R.string.city_names_unavailable), Modifier.padding(WSTokens.Space.md))
      failed -> EmptyState(stringResource(R.string.city_not_found, query.trim()), Modifier.padding(WSTokens.Space.md))
      found == null -> CircularProgressIndicator(Modifier.align(Alignment.Center).size(WSTokens.Icon.lg), color = WSTokens.Color.ink3.color, strokeWidth = WSTokens.hairline * 2)
      found!!.isEmpty() -> EmptyState(stringResource(R.string.city_no_matches, query.trim()), Modifier.padding(WSTokens.Space.md))
      else ->
        LazyColumn(Modifier.fillMaxSize()) {
          item {
            Spacer(Modifier.size(WSTokens.Space.xs))
            GroupedSection(
              rows =
                found!!.map { suggestion ->
                  {
                    ChoiceRow(suggestion.title, chosen = false, onClick = { scope.launch { chosen(places.place(suggestion)) } }, detail = suggestion.subtitle.ifEmpty { null })
                  }
                },
            )
          }
        }
    }
  }
}

/** How long the words rest before the geocoder is asked. */
private const val SETTLE = 500L

/** When the phone's location last set the city, said loosely, as the iOS app's `locatedPhrase`. */
@Composable
fun locatedPhrase(at: Long, now: Long = System.currentTimeMillis()): String {
  val zone = java.time.ZoneId.systemDefault()
  val day = java.time.Instant.ofEpochMilli(at).atZone(zone).toLocalDate()
  val today = java.time.Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
  return stringResource(
    when {
      now - at < 3_600_000 -> R.string.updated_recently
      day == today -> R.string.updated_today
      day == today.minusDays(1) -> R.string.updated_yesterday
      else -> R.string.updated_while_ago
    },
  )
}
