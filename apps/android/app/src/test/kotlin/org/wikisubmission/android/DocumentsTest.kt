package org.wikisubmission.android

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.features.quran.BookDocument
import org.wikisubmission.android.features.quran.DocBlock
import org.wikisubmission.android.features.quran.DocRun

class DocumentsTest {
  private fun block(json: String) = DocBlock.from(Json.parseToJsonElement(json).jsonObject)!!

  @Test fun keysNameTheirDocuments() {
    assertEquals("appendix-19", BookDocument.key(19))
    assertEquals("introduction", BookDocument.key(null))
    assertEquals(19, BookDocument.appendixOf("appendix-19"))
    assertNull(BookDocument.appendixOf("introduction"))
  }

  @Test fun readsRunsWithTheirEmphasis() {
    val b = block("""{"position":3,"kind":"paragraph","content":{"runs":[{"t":"The "},{"t":"Sunna","i":true},{"tab":true},{"t":"[6:114]"}]}}""")
    assertEquals("paragraph", b.shape)
    assertTrue(b.runs[1].italic)
    val (main, aside) = DocRun.split(b.runs)
    assertEquals(listOf("The ", "Sunna"), main.map { it.text })
    assertEquals(listOf("[6:114]"), aside.map { it.text })
    assertEquals(3, b.words())
  }

  @Test fun namesShapesForTheRoomAboveThem() {
    assertEquals("heading", block("""{"position":1,"kind":"heading","content":{"level":1,"runs":[]}}""").shape)
    assertEquals("subheading", block("""{"position":1,"kind":"heading","content":{"level":2,"runs":[]}}""").shape)
    assertEquals("caption", block("""{"position":1,"kind":"paragraph","content":{"caption":true,"runs":[]}}""").shape)
  }

  @Test fun aQuoteHoldsItsBlocksAndTheirWords() {
    val quote = block("""{"position":4,"kind":"quote","content":{"blocks":[{"kind":"paragraph","runs":[{"t":"Hear, O Israel"}]},{"kind":"paragraph","runs":[{"t":"One God"}]}]}}""")
    assertEquals(2, quote.children.size)
    assertEquals(5, quote.words())
  }

  @Test fun tableCellsDropEmphasis() {
    val table = block("""{"position":5,"kind":"table","content":{"header":1,"rows":[[[{"t":"No.","b":true}]],[[{"t":"1","b":true}]]]}}""")
    assertEquals(false, table.rows()[1][0][0].bold)
  }

  @Test fun aRowWithoutContentIsNoBlock() {
    assertNull(DocBlock.from(Json.parseToJsonElement("""{"position":1,"kind":"paragraph","content":"text"}""").jsonObject))
  }
}
