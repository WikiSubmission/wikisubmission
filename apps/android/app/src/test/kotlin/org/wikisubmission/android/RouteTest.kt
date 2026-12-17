package org.wikisubmission.android

import java.net.URI
import javax.xml.parsers.DocumentBuilderFactory
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.app.Route

class RouteTest {
  private val links = Json.parseToJsonElement(Repository.text("packages/site/src/app-links.json")).jsonObject

  private fun paths(list: String): List<String> = links.getValue(list).jsonArray.map { it.jsonPrimitive.content }

  /** The paths the manifest's link filter claims, each as a pattern over a whole path. */
  private val claimed: List<Regex> by lazy {
    val android = "http://schemas.android.com/apk/res/android"
    val manifest =
      DocumentBuilderFactory.newInstance().apply { isNamespaceAware = true }
        .newDocumentBuilder().parse(java.io.File("src/main/AndroidManifest.xml"))
    val data = manifest.getElementsByTagName("data")
    (0 until data.length).map { data.item(it) as org.w3c.dom.Element }.flatMap { element ->
      val path = element.getAttributeNS(android, "path")
      val pattern = element.getAttributeNS(android, "pathPattern")
      val advanced = element.getAttributeNS(android, "pathAdvancedPattern")
      listOfNotNull(
        advanced.takeIf { it.isNotEmpty() }?.let(::Regex),
        path.takeIf { it.isNotEmpty() }?.let { Regex(Regex.escape(it)) },
        // Android's simple pattern: a period is any one character, a star repeats the one before.
        pattern.takeIf { it.isNotEmpty() }?.let { p ->
          Regex(p.map { c -> if (c == '.' || c == '*') c.toString() else Regex.escape(c.toString()) }.joinToString(""))
        },
      )
    }
  }

  private fun claims(address: String): Boolean {
    val path = address.substringBefore('#').substringBefore('?')
    return claimed.any { it.matches(path) }
  }

  @Test fun opensMusic() {
    assertEquals(Route.Music, Route.of("/music"))
    assertEquals(Route.Track("a-track"), Route.of("/music/track/a-track"))
    assertEquals(Route.Artist("an-artist"), Route.of("/music/artist/an-artist"))
    assertEquals(Route.Favorites, Route.of("/music/favorites"))
    assertEquals(Route.Tracks, Route.of("/music/tracks"))
    assertEquals(Route.Genre("a-genre"), Route.of("/music/a-genre"))
    assertNull(Route.of("/music/sitemap.xml"))
    assertTrue(claims("/music/track/a-track"))
    assertTrue(claims("/music/a-genre"))
    assertTrue(!claims("/music/sitemap.xml"))
  }

  @Test fun opensTheLibrary() {
    assertEquals(Route.Library(), Route.of("/library"))
    assertEquals(Route.Library("talks"), Route.of("/library/talks"))
    assertEquals(Route.Library("talks", "a-series"), Route.of("/library/talks/a-series"))
    assertEquals(Route.Work("a-book", page = 4), Route.of("/library/work/a-book?page=4"))
    assertEquals(Route.Work("a-talk", at = 90), Route.of("/library/work/a-talk?t=90"))
    assertEquals(Route.Work("a-post", part = 12), Route.of("/library/work/a-post?part=12"))
    assertEquals(Route.Work("a-book", part = 40), Route.of("/library/work/a-book?at=40"))
    assertNull(Route.of("/library/file/an-id/a-name.pdf"))
    assertTrue(claims("/library/work/a-book"))
    assertTrue(!claims("/library/file/an-id/a-name.pdf"))
    assertTrue(!claims("/library/captions/a-work"))
  }

  @Test fun opensThePermissionsAlone() {
    assertEquals(Route.Access, Route.of("/dashboard/member/access"))
    assertEquals(null, Route.of("/dashboard"))
    assertEquals(null, Route.of("/dashboard/member/notifications"))
  }

  @Test fun opensPractices() {
    assertEquals(Route.Practices, Route.of("/practices"))
    assertEquals(Route.Practices, Route.of("/practices/prayer-times"))
    assertEquals(Route.Fasting, Route.of("/practices/fasting"))
    assertEquals(Route.Fasting, Route.of("/practices/ramadan"))
    // A place looked up on the site opens there.
    assertNull(Route.of("/practices?q=Cairo"))
    assertTrue(claims("/practices"))
    assertTrue(claims("/practices/fasting"))
  }

  @Test fun readsTheOldSitesAddresses() {
    assertEquals(Route.Search("god"), Route.of("/quran?q=god"))
    assertEquals(Route.Sura(2, 5), Route.of("/quran/2:5"))
    assertEquals(Route.Sura(2, 5), Route.of("/quran/2%205"))
    assertEquals(Route.Sura(2, 5), Route.of("/quran?q=2:5-7"))
    assertEquals(Route.Search("sin"), Route.of("/quran/sin"))
    assertEquals(Route.Quran, Route.of("/quran?q=12"))
  }

  @Test fun readsASura() {
    assertEquals(Route.Sura(2), Route.of("/quran/2"))
    assertEquals(Route.Sura(114), Route.of("/quran/114/"))
    assertEquals(Route.Quran, Route.of("/quran"))
    assertEquals(Route.Quran, Route.of("/quran/chapters"))
    assertEquals(Route.Bookmarks, Route.of("/quran/bookmarks"))
  }

  @Test fun readerLinksLandAtTheSameVerseAsTheSite() {
    for (entry in links.getValue("reader").jsonArray) {
      val link = entry.jsonObject
      val path = link.getValue("path").jsonPrimitive.content
      val chapter = link.getValue("chapter").jsonPrimitive.content.toInt()
      val verse = link["verse"]?.jsonPrimitive?.content?.toInt()
      assertEquals(path, Route.Sura(chapter, verse), Route.of(path))
    }
  }

  @Test fun landsOnAVerseHoweverItIsNamed() {
    val verse = Route.Sura(2, 255)
    assertEquals(verse, Route.of("/quran/2/255"))
    assertEquals(verse, Route.of("/quran/2#255"))
    assertEquals(verse, Route.of("/quran/2?open=verse%3A2%3A255"))
  }

  @Test fun dropsAVerseTheSuraLacks() {
    assertEquals(Route.Sura(9), Route.of("/quran/9/128"))
  }

  @Test fun opensTheChatWithItsQuestionInTheField() {
    assertEquals(Route.Chat(), Route.of("/quran?open=chat"))
    assertEquals(Route.Chat("Who was Abraham"), Route.of("/quran?open=chat&ask=Who%20was%20Abraham"))
    assertEquals(Route.Chat(), Route.of("/quran/2?open=chat&ask="))
  }

  @Test fun opensTheFrontForAShortPathThatNamesNoSura() {
    assertEquals(Route.Quran, Route.of("/quran/115"))
    assertNull(Route.of("/quran/topics"))
  }

  @Test fun opensTheIntroductionAndAppendices() {
    assertEquals(Route.Document(null), Route.of("/quran/introduction"))
    assertEquals(Route.Document(null, 12), Route.of("/quran/introduction?block=12"))
    assertEquals(Route.Appendices, Route.of("/quran/appendices"))
    assertEquals(Route.Document(19), Route.of("/quran/appendices/19"))
    assertEquals(Route.Document(1, 8), Route.of("/quran/appendices/1?block=8"))
    // An appendix the book does not have is no screen.
    assertNull(Route.of("/quran/appendices/39"))
    assertNull(Route.of("/quran/appendices/zero"))
  }

  @Test fun readsOnlyTheSitesOwnLinks() {
    assertEquals(Route.Sura(2, 255), Route.of(URI("https://wikisubmission.org/quran/2?verse=255"), null))
    assertEquals(Route.Sura(36), Route.of(URI("https://www.wikisubmission.org/quran/36"), null))
    assertEquals(Route.Sura(36), Route.of(URI("http://10.0.2.2:3000/quran/36"), "10.0.2.2"))
    assertNull(Route.of(URI("https://example.org/quran/36"), null))
    assertNull(Route.of(URI("https://wikisubmission.org/"), null))
  }

  @Test fun opensATopic() {
    assertEquals(Route.Topic("mercy"), Route.of("/quran/topics/mercy"))
    assertEquals(Route.Topic("mercy"), Route.of("/topics/mercy"))
    assertNull(Route.of("/topics"))
    assertEquals(Route.Topic("moses"), Route.of("https://wikisubmission.org/quran/topics/moses".removePrefix("https://wikisubmission.org")))
    assertTrue(claims("/quran/topics/mercy"))
  }

  @Test fun opensHistory() {
    assertEquals(Route.History(), Route.of("/quran/history"))
    assertEquals(Route.History(searches = true), Route.of("/quran/history?view=searches"))
  }

  @Test fun opensTheDailyReading() {
    assertEquals(Route.Daily(), Route.of("/quran/daily"))
    assertEquals(Route.Daily("2026-12-11"), Route.of("/quran/daily/2026-12-11"))
    assertEquals(Route.Daily("2026-12-11"), Route.of("/quran/daily?day=2026-12-11"))
    assertEquals(Route.Daily(), Route.of("/quran/daily?day=soon"))
    assertNull(Route.of("/quran/daily/2026-13-40"))
  }

  /**
   * The site's link contract, which the web's tests and the iOS app's `RouteTests` read too: a
   * page the site keeps for itself is never a screen, and a path this build claims from the
   * system is one its router opens.
   */
  @Test fun opensTheCommunities() {
    assertEquals(Route.Communities, Route.of("/communities"))
    assertEquals(Route.Communities, Route.of("/communities/online"))
    assertEquals(Route.Communities, Route.of("/communities/areas/united-states"))
    assertEquals(Route.Community("tucson"), Route.of("/communities/tucson"))
    assertEquals(Route.Community("greater-toronto"), Route.of("/communities/greater-toronto/"))
    assertNull(Route.of("/communities/sitemap.xml"))
  }

  @Test fun claimsEverySeriesButAWorksFilesAndCaptions() {
    for (path in listOf("/library/talks/a-series", "/library/c/x", "/library/cap/x", "/library/caption/x", "/library/captionsx/x", "/library/capture/x", "/library/fil/x", "/library/files/x", "/library/film/x", "/library/work/a-work")) {
      assertTrue("$path is claimed", claims(path))
    }
    for (path in listOf("/library/captions/a-work", "/library/file/a-work", "/library/file/a-work/a-file.pdf")) {
      assertTrue("$path is not claimed", !claims(path))
    }
  }

  @Test fun theSitesLinkContract() {
    for (path in paths("site")) {
      assertNull("$path stays on the site", Route.of(path))
      // A filter matches the path alone, so a page the site keeps by its query (a place looked
      // up on Practices) is claimed with its path; the router finds no screen for it and the
      // activity opens it on the site in a Custom Tab.
      if ('?' !in path) assertTrue("$path is not claimed", !claims(path))
    }
    // Every page the iOS app opens, this build opens too, and claims.
    for (path in paths("opens")) {
      assertNotNull("$path opens", Route.of(path))
      assertTrue("$path is claimed", claims(path))
    }
  }
}
