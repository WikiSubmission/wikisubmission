package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.offline.LocalSearch
import org.wikisubmission.android.offline.PackReader
import org.wikisubmission.android.offline.Packs

/** The pack held to the contract before a row is kept, and the search matching as the server's does. */
class OfflineTest {
  private val tables = Packs.TABLES.getValue("quran").toList()

  /** A whole `quran` pack in the contract's lines: one row in `quran_verses`, the rest empty. */
  private fun pack(version: String = "7.abc", end: String? = null, extra: List<String> = emptyList()): List<String> =
    buildList {
      add("""{"format":2,"id":"quran","version":"$version"}""")
      for (name in tables) {
        if (name == "quran_verses") {
          add("""{"table":"quran_verses","columns":["chapter_number","verse_number","english"]}""")
          add("""[1,1,"In the name of GOD"]""")
        } else {
          add("""{"table":"$name","columns":[]}""")
        }
      }
      addAll(extra)
      add(end ?: """{"end":true,"tables":{${tables.joinToString(",") { "\"$it\":${if (it == "quran_verses") 1 else 0}" }}}}""")
    }

  private fun read(lines: List<String>, version: String = "7.abc"): List<PackReader.Event> {
    val reader = PackReader("quran", version)
    val events = mutableListOf<PackReader.Event>()
    lines.forEach { reader.line(it) { event -> events += event } }
    reader.finish()
    return events
  }

  private fun refused(lines: List<String>, version: String = "7.abc"): String =
    runCatching { read(lines, version) }.exceptionOrNull().let { (it as PackReader.Refused).message.orEmpty() }

  @Test fun aWholePackIsRead() {
    val events = read(pack())
    assertEquals(tables.size, events.count { it is PackReader.Event.Table })
    assertEquals(1, events.count { it is PackReader.Event.Row })
  }

  @Test fun aPackOffTheContractIsRefused() {
    assertTrue(refused(pack(), version = "8.abc").contains("not the version the manifest named"))
    assertTrue(refused(pack().dropLast(1)).contains("stops before its end"))
    assertTrue(refused(pack().map { if (it == """[1,1,"In the name of GOD"]""") """[1,1]""" else it }).contains("2 wide, not 3"))
    assertTrue(refused(pack(end = """{"end":true,"tables":{}}""")).contains("not every table"))
    assertTrue(refused(pack(extra = listOf("""{"table":"library_works","columns":[]}"""))).contains("does not carry"))
    assertTrue(refused(pack() + "[1]").contains("after its end"))
    val counted = pack().last().replace("\"quran_verses\":1", "\"quran_verses\":2")
    assertTrue(refused(pack(end = counted)).contains("sent 1 rows of 2"))
  }

  @Test fun theSearchFoldsAndMatchesAsTheServerDoes() {
    assertEquals("god's \"mercy\" i i", LocalSearch.fold("GOD’s “Mercy” İ ı"))
    val wanted = LocalSearch.wanted(listOf("\"ark\"", "Noah", "\"", "x".repeat(3)) + List(20) { "w$it" })
    // Twelve are taken, as the server takes them, then the empty one dropped.
    assertEquals(11, wanted.size)
    val ark = wanted.first()
    assertTrue(ark.heads && ark.tails)
    assertFalse(LocalSearch.matches(ark, "disembark with peace"))
    assertTrue(LocalSearch.matches(ark, "the ark, and noah"))
    assertTrue(LocalSearch.matches(wanted[1], "o noah, disembark"))
    assertEquals(2, LocalSearch.occurrences("god", "god, the god of godly ways", heads = true, tails = true))
  }
}
