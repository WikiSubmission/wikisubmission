import XCTest

/// Walks the app against the configured backend and keeps a screenshot of each place, so a change
/// to a screen can be looked at without a phone. Needs the network. Set `WS_SHOTS` (through
/// `TEST_RUNNER_WS_SHOTS`) to a folder to have the screenshots written there too.
@MainActor
final class TourTests: XCTestCase {
  override func setUp() { continueAfterFailure = true }

  func testReader() {
    let app = launched()
    app.tabBars.buttons["Quran"].tap()
    let sura = app.buttons.matching(NSPredicate(format: "label CONTAINS 'The Cow' OR label CONTAINS 'The Heifer'")).firstMatch
    XCTAssertTrue(sura.waitForExistence(timeout: 15))
    sura.tap()
    sleep(4)
    snap("reader-reading")
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.37)).tap()
    sleep(1)
    snap("reader-picked")
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.08)).tap()
    sleep(1)
    mode(app, "Verses")
    sleep(4)
    snap("reader-verses")
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
    sleep(1)
    snap("reader-verses-picked")
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.08)).tap()
    sleep(1)
    mode(app, "Words")
    sleep(5)
    snap("reader-words")
    app.navigationBars.buttons["More"].tap()
    sleep(1)
    snap("reader-menu")
    app.buttons["Reading"].tap()
  }

  private func mode(_ app: XCUIApplication, _ name: String) {
    app.navigationBars.buttons["More"].tap()
    let item = app.buttons[name]
    XCTAssertTrue(item.waitForExistence(timeout: 5))
    item.tap()
  }

  func testSheet() {
    let app = launched()
    app.tabBars.buttons["Quran"].tap()
    let sura = app.buttons.matching(NSPredicate(format: "label CONTAINS 'The Cow' OR label CONTAINS 'The Heifer'")).firstMatch
    XCTAssertTrue(sura.waitForExistence(timeout: 15))
    sura.tap()
    sleep(4)
    mode(app, "Verses")
    sleep(3)
    app.buttons["About verse 2:2"].firstMatch.tap()
    sleep(4)
    snap("verse-sheet")
    app.buttons["Ask SubmissionAI"].firstMatch.tap()
    sleep(12)
    snap("chat")
  }

  func testPlayer() {
    let app = launched()
    app.tabBars.buttons["Quran"].tap()
    let sura = app.buttons.matching(NSPredicate(format: "label CONTAINS 'The Heifer'")).firstMatch
    XCTAssertTrue(sura.waitForExistence(timeout: 15))
    sura.tap()
    sleep(4)
    app.navigationBars.buttons["Listen"].tap()
    sleep(4)
    snap("mini-player")
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.865)).tap()
    sleep(3)
    snap("now-playing")
  }

  func testOnboarding() {
    let app = XCUIApplication()
    app.launchArguments = ["-ws.onboarded", "NO", "-ws.room", "explore"]
    app.launch()
    let guest = app.buttons["Continue as guest"]
    XCTAssertTrue(guest.waitForExistence(timeout: 15))
    guest.tap()
    sleep(6)
    snap("notifications")
  }

  func testSettings() {
    let app = launched()
    app.buttons["Settings"].firstMatch.tap()
    sleep(2)
    snap("settings")
  }

  func testChat() {
    let app = launched()
    app.swipeUp()
    sleep(1)
    let ask = app.buttons["Ask anything"].firstMatch
    XCTAssertTrue(ask.waitForExistence(timeout: 10))
    ask.tap()
    sleep(4)
    snap("chat-openings")
  }

  func testRooms() {
    let app = launched()
    app.tabBars.buttons["Practices"].tap()
    sleep(4)
    snap("practices")
    app.tabBars.buttons["Music"].tap()
    sleep(5)
    snap("music")
    app.tabBars.buttons["Explore"].tap()
    sleep(2)
    app.swipeUp()
    sleep(1)
    snap("explore-2")
    app.swipeUp()
    sleep(1)
    snap("explore-3")
    app.swipeUp()
    sleep(1)
    snap("explore-4")
  }

  func testLibrary() {
    let app = launched()
    app.swipeUp()
    app.swipeUp()
    app.swipeUp()
    sleep(1)
    let library = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'The Library'")).firstMatch
    XCTAssertTrue(library.waitForExistence(timeout: 10))
    library.tap()
    sleep(5)
    snap("library")
    app.buttons.matching(NSPredicate(format: "label CONTAINS 'works'")).firstMatch.tap()
    sleep(5)
    snap("library-section")
  }

  func testCommunities() {
    let app = launched()
    app.swipeUp()
    app.swipeUp()
    sleep(1)
    let world = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Submitters'")).firstMatch
    XCTAssertTrue(world.waitForExistence(timeout: 10))
    world.tap()
    sleep(5)
    snap("communities")
    app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Tucson' OR label BEGINSWITH 'Los Angeles'")).firstMatch.tap()
    sleep(5)
    snap("community")
  }

  func testDocument() {
    let app = launched()
    app.tabBars.buttons["Quran"].tap()
    sleep(3)
    app.buttons["Introduction"].firstMatch.tap()
    sleep(6)
    snap("introduction")
  }

  func testPracticesCity() {
    let app = launched()
    app.tabBars.buttons["Practices"].tap()
    sleep(3)
    app.buttons["Choose a city"].firstMatch.tap()
    sleep(2)
    snap("city-sheet")
  }

  func testMusicPages() {
    let app = launched()
    app.tabBars.buttons["Music"].tap()
    sleep(5)
    app.buttons.matching(NSPredicate(format: "label CONTAINS 'Equalizer'")).firstMatch.tap()
    sleep(4)
    snap("artist")
    app.navigationBars.buttons.element(boundBy: 0).tap()
    sleep(2)
    app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'But God Knows'")).firstMatch.tap()
    sleep(3)
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.865)).tap()
    sleep(3)
    snap("now-playing-song")
  }

  func testWork() {
    let app = launched()
    app.swipeUp()
    app.swipeUp()
    app.swipeUp()
    sleep(1)
    let library = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'The Library'")).firstMatch
    XCTAssertTrue(library.waitForExistence(timeout: 10))
    library.tap()
    sleep(5)
    app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Quran: The Final Testament'")).firstMatch.tap()
    sleep(5)
    snap("work")
  }

  func testFasting() {
    let app = launched()
    app.tabBars.buttons["Practices"].tap()
    sleep(3)
    app.buttons["Choose a city"].firstMatch.tap()
    sleep(2)
    let field = app.searchFields.firstMatch
    XCTAssertTrue(field.waitForExistence(timeout: 5))
    field.tap()
    field.typeText("Tucson")
    sleep(4)
    snap("city-search")
    app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Tucson'")).firstMatch.tap()
    sleep(5)
    snap("practices-city")
    app.buttons["Fasting"].firstMatch.tap()
    sleep(4)
    snap("fasting")
  }

  func testSearch() {
    let app = launched()
    app.tabBars.buttons["Search"].tap()
    sleep(2)
    snap("search-empty")
    let field = searchField(app)
    field.tap()
    field.typeText("mercy\n")
    sleep(6)
    snap("search-results")
    // The top match stands under the overview, past the fold.
    let open = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Open '")).firstMatch
    var tries = 0
    while !open.exists, tries < 4 {
      app.swipeUp()
      tries += 1
    }
    open.tap()
    sleep(4)
    snap("search-landed")
  }

  /// Focusing and editing must work before any search request is sent.
  func testSearchFieldActivation() {
    let app = launched()
    app.tabBars.buttons["Search"].tap()
    let field = searchField(app)
    XCTAssertTrue(field.waitForExistence(timeout: 5))
    field.tap()
    field.typeText("mercy")
    XCTAssertEqual(field.value as? String, "mercy")
    XCTAssertEqual(app.state, .runningForeground)
  }

  private func searchField(_ app: XCUIApplication) -> XCUIElement {
    let native = app.searchFields.firstMatch
    if native.waitForExistence(timeout: 2) { return native }
    return app.textFields.firstMatch
  }

  func testTabs() {
    let app = launched()
    for tab in ["Explore", "Quran", "Practices", "Music"] {
      app.tabBars.buttons[tab].tap()
      sleep(3)
      snap("tab-\(tab.lowercased())")
    }
  }

  func testDoors() {
    let app = launched()
    app.tabBars.buttons["Quran"].tap()
    sleep(3)
    app.buttons["Appendices"].firstMatch.tap()
    sleep(4)
    snap("appendices")
    app.cells.firstMatch.tap()
    sleep(5)
    snap("appendix")
  }

  /// The app opened past the welcome.
  private func launched() -> XCUIApplication {
    let app = XCUIApplication()
    app.launchArguments = ["-ws.onboarded", "YES", "-ws.room", "explore"]
    app.launch()
    // The bar may be minimized as the rooms come in; a tap on it opens it out.
    if !app.tabBars.buttons["Quran"].waitForExistence(timeout: 8) { app.tabBars.firstMatch.tap() }
    return app
  }

  private func snap(_ name: String) {
    let screenshot = XCUIScreen.main.screenshot()
    let shot = XCTAttachment(screenshot: screenshot)
    shot.name = name
    shot.lifetime = .keepAlways
    add(shot)
    if let dir = ProcessInfo.processInfo.environment["WS_SHOTS"] {
      try? screenshot.pngRepresentation.write(to: URL(filePath: dir).appending(path: "\(name).png"))
    }
  }
}
