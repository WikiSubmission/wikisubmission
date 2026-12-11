package org.wikisubmission.android

import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.advanceUntilIdle
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.wikisubmission.android.backend.Connection
import org.junit.Test

/** A connection's return is told once, as the iOS app's `Connection` tells it. */
class ConnectionTest {
  @Test fun aReturnAndAMeteredOneGivingWayAreTold() = runTest {
    val connection = Connection()
    var told = 0
    val watching = launch { connection.returned.collect { told++ } }
    advanceUntilIdle()

    connection.take(online = true, costly = false)
    advanceUntilIdle()
    assertEquals("online from the start is no return", 0, told)

    connection.take(online = false, costly = false)
    assertFalse(connection.online.value)
    connection.take(online = true, costly = true)
    advanceUntilIdle()
    assertEquals(1, told)

    connection.take(online = true, costly = true)
    connection.take(online = true, costly = false)
    advanceUntilIdle()
    assertEquals(2, told)
    watching.cancel()
  }
}
