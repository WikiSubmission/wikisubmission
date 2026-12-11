package org.wikisubmission.android

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.features.player.PlayItem
import org.wikisubmission.android.features.player.PlayState
import org.wikisubmission.android.features.quran.runsOn

class RunsOnTest {
  private fun items(vararg verses: Int) = verses.map { PlayItem("2:$it", "", "", "") }

  @Test fun `the next verse of the same recitation runs on`() {
    val queue = items(1, 2, 3)
    assertTrue(runsOn(PlayState(queue, 0), PlayState(queue, 1)))
  }

  @Test fun `a step elsewhere or a recitation begun anew does not`() {
    val queue = items(1, 2, 3)
    assertFalse(runsOn(PlayState(queue, 0), PlayState(queue, 2)))
    assertFalse(runsOn(PlayState(queue, 1), PlayState(items(2, 3), 1)))
    assertFalse(runsOn(null, PlayState(queue, 1)))
  }
}
