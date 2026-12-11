package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Test
import org.wikisubmission.android.features.explore.GreetingLine

class GreetingTest {
  @Test fun `a line splits into its statement and its turn`() {
    val line = GreetingLine.of("God alone.|Everything else follows.")
    assertEquals("God alone.", line.lead)
    assertEquals("Everything else follows.", line.rest)
    assertEquals("God alone. Everything else follows.", line.text)
  }

  @Test fun `the hour chooses the pool as the iOS app does`() {
    assertEquals(R.array.greeting_anytime, GreetingLine.pool(5, anytime = true))
    assertEquals(R.array.greeting_dawn, GreetingLine.pool(3, anytime = false))
    assertEquals(R.array.greeting_morning, GreetingLine.pool(7, anytime = false))
    assertEquals(R.array.greeting_afternoon, GreetingLine.pool(16, anytime = false))
    assertEquals(R.array.greeting_evening, GreetingLine.pool(20, anytime = false))
    assertEquals(R.array.greeting_night, GreetingLine.pool(2, anytime = false))
  }
}
