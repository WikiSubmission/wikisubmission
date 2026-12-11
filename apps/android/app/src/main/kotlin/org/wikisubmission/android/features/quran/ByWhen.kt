package org.wikisubmission.android.features.quran

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import java.time.Instant
import java.time.LocalDate
import java.time.Month
import java.time.ZoneId
import java.time.format.TextStyle
import java.util.Locale
import org.wikisubmission.android.R

/** The period a row falls in by when, as the site's `byWhen` and the iOS app name them. */
sealed interface When {
  data object Today : When

  data object Yesterday : When

  data object Week : When

  data object Month : When

  /** A month by itself, with its year where it is not this one. */
  data class MonthOf(val month: Int, val year: Int, val thisYear: Boolean) : When

  companion object {
    fun of(at: Instant, today: LocalDate, zone: ZoneId): When {
      val day = at.atZone(zone).toLocalDate()
      return when {
        !day.isBefore(today) -> Today
        !day.isBefore(today.minusDays(1)) -> Yesterday
        !day.isBefore(today.minusDays(7)) -> Week
        !day.isBefore(today.minusDays(30)) -> Month
        else -> MonthOf(day.monthValue, day.year, day.year == today.year)
      }
    }
  }
}

/** A list in groups by when, the list's own order kept, a group for each run of one period. */
fun <T> byWhen(list: List<T>, today: LocalDate, zone: ZoneId, at: (T) -> Instant): List<Pair<When, List<T>>> {
  val groups = mutableListOf<Pair<When, MutableList<T>>>()
  for (item in list) {
    val period = When.of(at(item), today, zone)
    if (groups.lastOrNull()?.first == period) groups.last().second += item else groups += period to mutableListOf(item)
  }
  return groups
}

/** A period's name, as a list's header says it: today, yesterday, the last week or month, a month. */
@Composable
fun When.title(): String =
  when (this) {
    When.Today -> stringResource(R.string.when_today)
    When.Yesterday -> stringResource(R.string.when_yesterday)
    When.Week -> stringResource(R.string.when_week)
    When.Month -> stringResource(R.string.when_month)
    is When.MonthOf ->
      Month.of(month).getDisplayName(TextStyle.FULL_STANDALONE, Locale.getDefault()) +
        if (thisYear) "" else " $year"
  }
