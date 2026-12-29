package org.wikisubmission.android

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test
import org.wikisubmission.android.features.search.SearchQuery
import org.wikisubmission.android.offline.LocalSearch

/** Search folds text as the database does: the cases the site, the iOS app and `check-search` share. */
class SearchFoldTest {
  private val cases =
    Json.parseToJsonElement(Repository.text("packages/reader/src/search-fold.json")).jsonObject
      .getValue("cases").jsonArray.map { it.jsonObject }

  @Test fun `offline search and the query's words fold every shared case as the database does`() {
    for (c in cases) {
      val text = c.getValue("text").jsonPrimitive.content
      val folded = c.getValue("folded").jsonPrimitive.content
      val why = c.getValue("why").jsonPrimitive.content
      assertEquals(why, folded, LocalSearch.fold(text))
      assertEquals(why, folded, SearchQuery.fold(text))
    }
  }

  @Test fun `a typed query's words are folded, never lowercased first`() {
    for (c in cases) {
      val text = c.getValue("text").jsonPrimitive.content
      val folded = c.getValue("folded").jsonPrimitive.content
      val why = c.getValue("why").jsonPrimitive.content
      assertEquals(why, folded, SearchQuery.words(text).joinToString(" "))
    }
  }
}
