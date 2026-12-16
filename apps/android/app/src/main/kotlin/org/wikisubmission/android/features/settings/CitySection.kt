package org.wikisubmission.android.features.settings

import org.wikisubmission.android.features.practices.rememberFollowing
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.features.practices.CitySheet
import org.wikisubmission.android.features.practices.LocalCity
import org.wikisubmission.android.features.practices.locatedPhrase
import org.wikisubmission.tokens.WSTokens

/**
 * Practices in Settings, as the iOS app has it: the city, which opens Your city; with none, one
 * quiet line and the way to choose one, not a row reading None. Beneath, where the city comes
 * from: the phone, which it then follows, saying when it last looked within the day, or a choice
 * by hand, which stays where it was put; one that followed the phone until Android stopped allowing
 * it says that.
 */
@Composable
fun CitySection() {
  val city = LocalCity.current
  val place by city.place.collectAsStateWithLifecycle()
  val follows by city.follows.collectAsStateWithLifecycle()
  val following = rememberFollowing()
  val locatedAt by city.locatedAt.collectAsStateWithLifecycle()
  var choosing by rememberSaveable { mutableStateOf(false) }
  val footer =
    when {
      place == null -> null
      follows && !following -> stringResource(R.string.city_live_off)
      follows -> locatedAt?.takeIf { System.currentTimeMillis() - it < DAY }?.let { stringResource(R.string.city_live, locatedPhrase(it)) } ?: stringResource(R.string.city_live_plain)
      else -> stringResource(R.string.city_manual)
    }
  GroupedSection(
    header = stringResource(R.string.practices),
    footer = footer,
    rows =
      listOf(
        {
          val kept = place
          if (kept != null) {
            GroupedRow(stringResource(R.string.city), R.drawable.place_glyph, value = kept.city) { choosing = true }
          } else {
            Column(
              Modifier.fillMaxWidth().padding(WSTokens.Space.md),
              verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
              horizontalAlignment = Alignment.CenterHorizontally,
            ) {
              RoleText(stringResource(R.string.city_timed), WSTokens.Role.subhead, tone = WSTokens.Color.ink2, align = TextAlign.Center)
              GlassAction(stringResource(R.string.choose_city), R.drawable.place_glyph, onClick = { choosing = true })
            }
          }
        },
      ),
  )
  if (choosing) CitySheet(onClose = { choosing = false })
}

private const val DAY = 86_400_000L
