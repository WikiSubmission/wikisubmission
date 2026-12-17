package org.wikisubmission.android

import java.io.File
import java.io.IOException
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.wikisubmission.android.app.AppActivity
import org.wikisubmission.android.app.LocalStore

class AppActivityTest {
  @get:Rule val folder = TemporaryFolder()

  @Test fun pauseAndUnknownSettingSkipReports() = runBlocking {
    val activity = AppActivity(LocalStore(File(folder.root, "local.json")))
    val reports = mutableListOf<Pair<Int, Int>>()
    for ((day, setting) in listOf(100 to true, 101 to null, 102 to false)) {
      activity.count(day, { setting }) { gap ->
        reports.add(day to gap)
        day
      }
    }
    assertEquals(listOf(102 to 31), reports)
  }

  @Test fun independentDaysAcrossLaunches() = runBlocking {
    val file = File(folder.root, "local.json")
    val sent = mutableListOf<String>()
    for (day in listOf(100, 100, 101, 102)) {
      val activity = AppActivity(LocalStore(file))
      for (kind in AppActivity.Kind.entries) {
        activity.count(day, { if (kind == AppActivity.Kind.SEARCH) null else kind == AppActivity.Kind.READING }, kind) {
          sent.add(kind.wire)
          day + 1
        }
      }
    }
    assertEquals(listOf("open", "listening", "open", "listening"), sent)
  }

  @Test fun countsOnlyOnceAfterSuccess() = runBlocking {
    val file = File(folder.root, "local.json")
    val activity = AppActivity(LocalStore(file))
    val gaps = mutableListOf<Int>()
    activity.count(100, { false }) { throw IOException() }
    activity.count(100, { false }) { gap ->
      activity.count(100, { false }) { gaps.add(it); 100 }
      gaps.add(gap)
      100
    }
    for (day in listOf(100, 101, 108, 138, 200)) {
      AppActivity(LocalStore(file)).count(day, { false }) { gap ->
        gaps.add(gap)
        day
      }
    }
    assertEquals(listOf(31, 1, 7, 30, 31), gaps)
  }
}
