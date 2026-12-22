package org.wikisubmission.android

import java.io.File
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.features.music.FavoriteAccount
import org.wikisubmission.android.features.music.Favorites

class FavoritesTest {
  @get:Rule val folder = TemporaryFolder()

  private class Account : FavoriteAccount {
    val saved = mutableSetOf("old")
    var duringRead: () -> Unit = {}

    override suspend fun set(track: String, on: Boolean) {
      if (on) saved.add(track) else saved.remove(track)
    }

    override suspend fun tracks() = saved.toList().also { duringRead() }
  }

  @Test fun undoingAGuestAddLeavesTheAccountsFavoriteAlone() = runTest {
    val account = Account()
    val favorites = Favorites(LocalStore(File(folder.root, "local.json")), this)
    favorites.set("old", true)
    favorites.set("old", false)
    assertTrue(favorites.pending().isEmpty())
    favorites.set("new", true)
    favorites.signedIn(account)
    assertEquals(setOf("old", "new"), account.saved)
    assertEquals(listOf("new", "old"), favorites.list.value)
  }

  @Test fun aGuestRemovalSavedByAnOlderBuildDoesNotReachTheAccount() = runTest {
    val store = LocalStore(File(folder.root, "local.json"))
    store.keep(Favorites.PENDING, Json.parseToJsonElement("""[{"track":"old","on":false}]"""))
    val favorites = Favorites(store, this)
    assertEquals(listOf(Favorites.Pending("old", false)), favorites.pending())
    val account = Account()
    favorites.signedIn(account)
    assertEquals(setOf("old"), account.saved)
    assertEquals(listOf("old"), favorites.list.value)
  }

  @Test fun aReadKeepsChangesThatFinishedWhileItWasInFlight() = runTest {
    val account = Account()
    val favorites = Favorites(LocalStore(File(folder.root, "local.json")), this)
    favorites.signedIn(account)
    account.saved.add("elsewhere")
    account.duringRead = {
      favorites.set("old", false)
      favorites.set("new", true)
      testScheduler.runCurrent()
      assertTrue(favorites.pending().isEmpty())
    }
    favorites.sync(account)
    assertEquals(setOf("new", "elsewhere"), account.saved)
    assertEquals(listOf("new", "elsewhere"), favorites.list.value)
  }
}
