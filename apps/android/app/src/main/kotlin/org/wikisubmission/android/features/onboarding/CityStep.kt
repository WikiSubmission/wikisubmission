package org.wikisubmission.android.features.onboarding

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.entering
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.practices.CitySearch
import org.wikisubmission.android.features.practices.LocalCity
import org.wikisubmission.android.features.practices.LocalPlaces
import org.wikisubmission.android.features.practices.PlaceMap
import org.wikisubmission.android.features.practices.Places
import org.wikisubmission.android.features.practices.PracticePlace
import org.wikisubmission.android.features.practices.mapAvailable
import org.wikisubmission.tokens.WSTokens

/**
 * The city prayer times and fasting are timed for, as the iOS app's `CityStep`. The map fills the
 * step's room (`PlaceMap`): a place is set by moving it under the pin, by the phone's location,
 * which then follows the person, or by a city typed from the map's bar, shown under the pin
 * first. The phone's location leads and is kept at once, the step moving on, since it is where
 * the person is; Continue keeps the city under the pin. Not now leaves it to Settings.
 *
 * A build without Google's map has Choose a city in the map's place, whose city is kept at once.
 */
@Composable
fun CityStep(done: () -> Unit) {
  val account = LocalAccount.current
  val places = LocalPlaces.current
  val kept = LocalCity.current.place.value
  val scope = rememberCoroutineScope()
  var appeared by remember { mutableStateOf(false) }
  var locating by remember { mutableStateOf(false) }
  var problem by remember { mutableStateOf<Places.Problem?>(null) }
  var choosing by remember { mutableStateOf(false) }
  var shown by remember { mutableStateOf<PracticePlace?>(null) }
  var underPin by remember { mutableStateOf<PracticePlace?>(null) }
  LaunchedEffect(Unit) { appeared = true }

  fun keep(place: PracticePlace, located: Boolean) {
    // The city the account brought back, still under the pin, is kept as it is.
    if (!located && place.sameAs(kept)) return done()
    account.keepPlace(place, follows = located)
    done()
  }

  fun locate() {
    locating = true
    problem = null
    scope.launch {
      when (val found = places.locate()) {
        is Places.Found.Place -> keep(found.place, located = true)
        is Places.Found.Missed -> problem = found.problem
      }
      locating = false
    }
  }
  val asking = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted -> if (granted) locate() else problem = Places.Problem.Off }

  Column(Modifier.widthIn(max = WSTokens.Screen.sheet).fillMaxSize().padding(horizontal = WSTokens.Space.xl)) {
    Column(Modifier.padding(top = WSTokens.Space.xl).entering(appeared, 400), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      RoleText(stringResource(R.string.your_city), WSTokens.Role.display, Modifier.semantics { heading() })
      RoleText(stringResource(R.string.city_step_lead), WSTokens.Role.lead, tone = WSTokens.Color.ink2)
      problem?.let {
        RoleText(stringResource(if (it == Places.Problem.Off) R.string.city_step_off else R.string.city_step_unfound), WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
      }
    }
    if (mapAvailable) {
      PlaceMap(
        places,
        initial = kept,
        shown = shown,
        Modifier.fillMaxWidth().weight(1f).heightIn(min = WSTokens.Figure.section).padding(top = WSTokens.Space.lg).entering(appeared, 600),
        // Let go first, so the same city typed again after the map was moved is shown again.
        search = {
          shown = null
          choosing = true
        },
        reads = { underPin = it },
      )
    } else {
      Spacer(Modifier.weight(1f))
    }
    Column(
      Modifier.fillMaxWidth().padding(vertical = WSTokens.Space.md).entering(appeared, 800),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    ) {
      PrimaryAction(
        stringResource(R.string.use_my_location),
        onClick = { if (places.allowed) locate() else asking.launch(Manifest.permission.ACCESS_COARSE_LOCATION) },
        busy = locating,
        glyph = R.drawable.location_glyph,
      )
      if (mapAvailable) {
        GlassAction(stringResource(R.string.continue_on), null, onClick = { underPin?.let { keep(it, located = false) } }, Modifier.fillMaxWidth(), large = true, enabled = underPin != null && !locating)
      } else {
        GlassAction(stringResource(R.string.choose_city), R.drawable.place_glyph, onClick = { choosing = true }, Modifier.fillMaxWidth(), large = true, enabled = !locating)
      }
      GlassAction(stringResource(R.string.not_now), null, onClick = done, Modifier.fillMaxWidth(), large = true, enabled = !locating)
    }
  }
  if (choosing) {
    CitySearch(onClose = { choosing = false }) { place ->
      if (mapAvailable) {
        scope.launch {
          // The sheet lowers first, so the map's move to the city is seen.
          delay(WSTokens.Motion.Duration.form.toLong())
          shown = place
        }
      } else {
        keep(place, located = false)
      }
    }
  }
}
