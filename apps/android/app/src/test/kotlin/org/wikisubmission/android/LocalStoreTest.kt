package org.wikisubmission.android

import java.io.File
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.int
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.wikisubmission.android.app.LocalStore

class LocalStoreTest {
  @get:Rule val folder = TemporaryFolder()

  private val file: File by lazy { File(folder.root, "local.json") }

  @Test fun anUnreadableFileIsSetAsideNotWrittenOver() {
    file.writeText("""{"bookmarks": [{"kind": "verse", "ref": "2:255"""")
    val store = LocalStore(file)
    assertNull(store.record("bookmarks"))
    assertTrue(store.keep("deep", JsonPrimitive(true)))
    val aside = File(file.path + ".unreadable")
    assertTrue(aside.exists())
    assertTrue(aside.readText().contains("2:255"))
  }

  @Test fun aFailedWriteHoldsForTheLaunchAndThrowsNothing() {
    // A folder that refuses new files: every write fails.
    val locked = folder.newFolder("locked").apply { setWritable(false) }
    try {
      val store = LocalStore(File(locked, "local.json"))
      assertFalse(store.keep("deep", JsonPrimitive(true)))
      assertEquals(JsonPrimitive(true), store.record("deep"))
      assertFalse(store.forget("deep"))
    } finally {
      locked.setWritable(true)
    }
  }

  @Test fun aNewerBuildsVersionAndUnknownKeysAreKept() {
    file.writeText("""{"version": 3, "later": {"a": 1}}""")
    assertTrue(LocalStore(file).keep("deep", JsonPrimitive(false)))
    val kept = Json.parseToJsonElement(file.readText()).jsonObject
    assertEquals(3, kept["version"]!!.jsonPrimitive.int)
    assertTrue(kept.containsKey("later"))
  }
}
