import Foundation
import Testing
@testable import WikiSubmission

/// Every path the notify worker sends, and the shapes a link on the site takes, name the screen
/// the app opens; a path with no screen is nil, so it opens on the site instead.
@MainActor
struct RouteTests {
  @Test func aVerseAsTheSiteLinksIt() {
    #expect(Route(path: "/quran/2/255") == .sura(2, verse: 255))
    #expect(Route(path: "/quran/1" + "#7") == .sura(1, verse: 7))
  }

  @Test func aSuraAlone() {
    #expect(Route(path: "/quran/114") == .sura(114))
    #expect(Route(path: "/quran/114/") == .sura(114))
  }

  /// What the association claims but names nothing opens the room's front, since the browser
  /// would hand a claimed path straight back to the app.
  @Test func aClaimedPathWithNoScreenOpensTheFront() {
    #expect(Route(path: "/quran/115") == .front(.quran))
    #expect(Route(path: "/quran/8:9") == .sura(8, verse: 9))
    #expect(Route(path: "/music/artist/") == .front(.music))
    #expect(Route(path: "/music/track/") == .front(.music))
    #expect(Route(path: "/quran/topics") == nil)
    #expect(Route(path: "/topics") == nil)
  }

  @Test func theBookAndItsDocuments() {
    #expect(Route(path: "/quran/introduction") == .introduction())
    #expect(Route(path: "/quran/introduction?block=3") == .introduction(block: 3))
    #expect(Route(path: "/quran/appendices") == .appendices)
    #expect(Route(path: "/quran/appendices/19") == .appendix(19))
    #expect(Route(path: "/quran/bookmarks") == .bookmarks)
  }

  @Test func thePracticesAsTheWorkerSendsThem() {
    #expect(Route(path: "/practices/prayer-times") == .practices)
    #expect(Route(path: "/practices") == .practices)
    #expect(Route(path: "/practices/fasting") == .fasting)
  }

  @Test func theLibraryTheCommunitiesTheMusicAndTheChat() {
    #expect(Route(path: "/library") == .library())
    #expect(Route(path: "/library/talks") == .library(section: "talks"))
    #expect(Route(path: "/library/community/quran-talk-blog") == .library(section: "community", series: "quran-talk-blog"))
    #expect(Route(path: "/library/work/quran-the-final-testament") == .work("quran-the-final-testament"))
    // A citation's place: a page of the PDF, a moment of the recording.
    #expect(Route(path: "/library/work/an-issue?page=12") == .work("an-issue", page: 12))
    #expect(Route(path: "/library/work/a-sermon?t=295") == .work("a-sermon", at: 295))
    // A part of its text, and a page of a work read by its contents, by position.
    #expect(Route(path: "/library/work/a-post?part=12") == .work("a-post", part: 12))
    #expect(Route(path: "/library/work/a-book?at=40") == .work("a-book", part: 40))
    #expect(Route(path: "/communities") == .communities)
    #expect(Route(path: "/communities/abc") == .community("abc"))
    #expect(Route(path: "/communities/areas/united-kingdom") == .communities)
    #expect(Route(path: "/communities/areas/elsewhere") == .communities)
    #expect(Route(path: "/music/artist/someone") == .artist("someone"))
    #expect(Route(path: "/music/favorites") == .favorites)
    #expect(Route(path: "/music/track/a-track") == .track("a-track"))
    #expect(Route(path: "/music/nasheed") == .genre("nasheed"))
    #expect(Route.track("a-track").room == .music)
    #expect(Route.genre("nasheed").room == .music)
    #expect(!Route.genre("nasheed").isFront)
    #expect(Route(path: "/quran/topics/abraham") == .topic("abraham"))
    #expect(Route(path: "/topics/abraham") == .topic("abraham"))
  }

  @Test func theRoomsFrontsAsTheSiteNamesThem() {
    #expect(Route(path: "/quran") == .front(.quran))
    #expect(Route(path: "/quran/chapters") == .front(.quran))
    #expect(Route(path: "/music") == .front(.music))
    #expect(Route.front(.music).isFront)
    #expect(Route.front(.music).room == .music)
    #expect(Route(path: "/communities/online") == .communities)
  }

  @Test func theChatAndAVersesSheetAsTheSiteNamesThem() {
    #expect(Route(path: "/quran?open=chat") == .chat())
    #expect(Route(path: "/quran?open=chat&ask=Who%20was%20Abraham") == .chat(draft: "Who was Abraham"))
    #expect(Route(path: "/quran/2?open=verse:2:255") == .sura(2, verse: 255))
  }

  /// The old site's addresses the association hands the app (`OldSiteLinks.swift`).
  @Test func theOldSitesAddresses() {
    #expect(Route(path: "/quran/2:5") == .sura(2, verse: 5))
    #expect(Route(path: "/quran/2%205") == .sura(2, verse: 5))
    #expect(Route(path: "/quran/sin") == .search("sin"))
    #expect(Route(path: "/quran?q=god%20alone") == .search("god alone"))
    #expect(Route(path: "/quran?q=2:255") == .sura(2, verse: 255))
    #expect(Route(path: "/practices/ramadan") == .fasting)
    #expect(Route(path: "/practices/contact-prayers") == .practices)
  }

  /// A place looked up on the site opens there, never on the person's own city in the app.
  @Test func aLookUpOpensOnTheSite() {
    #expect(Route(path: "/practices/prayer-times?q=Cairo") == nil)
    #expect(Route(path: "/practices/prayer-times?q=") == .practices)
  }

  /// Permissions, where a notification of it leads, is the one page of the dashboard the app opens.
  @Test func editAccessAsTheDatabaseNamesIt() {
    #expect(Route(path: "/dashboard/member/access") == .access)
    #expect(Route(path: "/dashboard/member/access")?.room == .explore)
    #expect(Route(path: "/communities/tucson") == .community("tucson"))
    #expect(Route(path: "/communities/upstate-new-york") == .community("upstate-new-york"))
  }

  /// The Daily reading on the phone's own calendar, a day by its date or by `day`; the deck has no
  /// address of its own, and the old `/today`, `/challenges` and Practice are no screens.
  @Test func daily() {
    #expect(Route(path: "/quran/daily") == .daily())
    #expect(Route(path: "/quran/daily/2026-11-21") == .daily(day: "2026-11-21"))
    #expect(Route(path: "/quran/daily?day=2026-11-21") == .daily(day: "2026-11-21"))
    #expect(Route(path: "/quran/daily/practice") == nil)
    #expect(Route(path: "/quran/daily/boards") == nil)
    #expect(Route(path: "/quran/daily")?.room == .quran)
    #expect(Route.daily(day: "2026-11-21").sitePath == "/quran/daily/2026-11-21")
    #expect(Route(path: "/today") == nil)
    #expect(Route(path: "/challenges") == nil)
    #expect(Route(path: "/quran/practice") == nil)
    #expect(Route(path: "/quran/daily/2026-11-21x") == nil)
  }

  @Test func aPathWithNoScreenIsNil() {
    #expect(Route(path: "/") == nil)
    #expect(Route(path: "/dashboard/member/notifications") == nil)
    #expect(Route(path: "/dashboard/member") == nil)
    #expect(Route(path: "/donate") == nil)
    #expect(Route(path: "/chat/a-share") == nil)
    #expect(Route(path: "/library/file/a-work/a-file.pdf") == nil)
    #expect(Route(path: "/communities/sitemap.xml") == nil)
  }

  /// The pages the site's association hands to the app, and some it keeps, from the list both
  /// clients test (`packages/site/src/app-links.json`): a claimed path the app cannot open would
  /// bounce between the app and the browser.
  @Test func theSitesLinkContract() throws {
    struct Landing: Decodable { let path: String; let chapter: Int; let verse: Int? }
    struct Links: Decodable { let opens: [String]; let site: [String]; let reader: [Landing] }
    let file = URL(fileURLWithPath: #filePath)
      .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
      .appending(path: "packages/site/src/app-links.json")
    let links = try JSONDecoder().decode(Links.self, from: Data(contentsOf: file))
    for link in links.reader {
      #expect(Route(path: link.path) == .sura(link.chapter, verse: link.verse), "\(link.path)")
    }
    #expect(!links.opens.isEmpty)
    for path in links.opens { #expect(Route(path: path) != nil, "\(path) is claimed for the app") }
    for path in links.site { #expect(Route(path: path) == nil, "\(path) is the site's") }
  }

  @Test func aFrontOpensItsRoomAtTheFront() {
    #expect(Route.practices.isFront)
    #expect(Route.practices.room == .practices)
    #expect(Route.fasting.room == .practices)
    #expect(!Route.sura(2).isFront)
  }
}
