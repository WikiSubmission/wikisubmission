package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Test
import org.wikisubmission.android.features.communities.moved

class CommunityEditorTest {
  @Test
  fun aRowMovedUpOrDownKeepsTheRestInOrder() {
    val ids = listOf("a", "b", "c", "d")
    assertEquals(listOf("a", "c", "b", "d"), ids.moved(2, 1))
    assertEquals(listOf("b", "a", "c", "d"), ids.moved(0, 1))
    assertEquals(listOf("a", "b", "d", "c"), ids.moved(3, 2))
  }
}
