package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.wikisubmission.android.offline.PackedTables

/** The Library's PostgREST reads made into SQL over the phone's copy, as the server would answer them. */
class PackedTablesTest {
  private fun sql(table: String, vararg query: Pair<String, String>) = PackedTables.statement(table, query.toList())

  @Test fun aShelfPageOrdersItsNullsLastAndFindsByTitleOrCredit() {
    val (text, values) =
      sql(
        "library_catalog",
        "select" to "id,title",
        "shelf_id" to "eq.abc",
        "order" to "published_on.desc.nullslast,position.asc.nullslast,title,id",
        "offset" to "50",
        "limit" to "51",
        "or" to "(title.ilike.*night prayer*,author.ilike.*night prayer*)",
      )!!
    assertEquals(
      "select \"id\", \"title\" from \"library_catalog\" where \"shelf_id\" = ? and (\"title\" like ? or \"author\" like ?)" +
        " order by \"published_on\" is null, \"published_on\" desc, \"position\" is null, \"position\", \"title\", \"id\" limit 51 offset 50",
      text,
    )
    assertEquals(listOf("abc", "%night prayer%", "%night prayer%"), values)
  }

  @Test fun theSearchJoinsEachWordsOrWithAnd() {
    val (text, values) =
      sql("library_catalog", "status" to "eq.published", "and" to "(or(title.ilike.*sura*,author.ilike.*sura*),or(title.ilike.*73*,author.ilike.*73*))")!!
    assertEquals(
      "select * from \"library_catalog\" where \"status\" = ? and ((\"title\" like ? or \"author\" like ?) and (\"title\" like ? or \"author\" like ?))",
      text,
    )
    assertEquals(listOf("published", "%sura%", "%sura%", "%73%", "%73%"), values)
  }

  @Test fun aJsonKeyAndNotIsNullReadTheOutline() {
    val (text, _) = sql("library_text_parts", "select" to "position,body,meta", "work_id" to "eq.w", "meta->outline" to "not.is.null", "order" to "position")!!
    assertEquals(
      "select \"position\", \"body\", \"meta\" from \"library_text_parts\" where \"work_id\" = ? and not (json_extract(\"meta\", '$.outline') is null) order by \"position\"",
      text,
    )
  }

  @Test fun whatTheStoreCannotAnswerGoesToTheNetwork() {
    // An embed, a renamed JSON key and an operator not known are the network's.
    assertNull(sql("library_work_topics", "select" to "library_topics(slug,title)"))
    assertNull(sql("library_works", "select" to "id,youtube:meta->>youtube_id"))
    assertNull(sql("library_catalog", "title" to "fts.night"))
  }
}
