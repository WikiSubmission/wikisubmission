import SwiftUI
import TipKit
import WSTokens

@main
struct WikiSubmissionApp: App {
  @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
  @State private var session = Session()
  @State private var player = Player()
  @State private var router = Router()
  @Environment(\.scenePhase) private var scenePhase

  /// Unit tests run inside the app. Under them it starts nothing of its own: no migration of the
  /// simulator's data, no session, no request to production.
  private static let hostsUnitTests = ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil

  init() {
    guard !Self.hostsUnitTests else { return }
    // The pictures read over the network (communities, artists, tracks, the Library's) are kept
    // between screens: the system's default keeps a few megabytes, so a shelf scrolled back to
    // fetched and decoded its pictures again, and they flashed in.
    URLCache.shared = URLCache(memoryCapacity: 64 * 1024 * 1024, diskCapacity: 512 * 1024 * 1024)
    // The connection, watched from launch, so a read knows before it fails (`Connection`).
    Connection.shared.start()
    // The kept answers no longer opened leave the phone (`Kept.life`).
    Task.detached(priority: .utility) { Kept.prune() }
    // Before anything reads or writes, so the old app leaves nothing behind but the bookmarks.
    LegacyMigration.run()
    // The kept place for the Prayer times widget, so an install from before it fills the group.
    LocalStore.shared.shareWithWidget()
    // The day's verse and a pool for the Verse of the day widget, once a day (`VerseWidgetShare`).
    Task { await VerseWidgetShare.update() }
    // The tips (`PrayerWidgetTip`), each shown as soon as its view appears.
    try? Tips.configure([.displayFrequency(.immediate)])
  }

  var body: some Scene {
    WindowGroup {
      if Self.hostsUnitTests { Color.clear } else { app }
    }
  }

  private var app: some View {
    RootView()
      .environment(session)
      .environment(player)
      .environment(router)
      // The app's tint is the accent, as an Apple app's is its color: the tab chosen, a bar's
      // buttons, a menu's glyphs and checkmarks alike, alerts and links take it. A glass button,
      // a chip and a row's glyph are inked by name where they stand (docs/Rules/ios.md).
      .tint(WSTokens.Color.accent)
      // The same accent for what UIKit presents over the app (alerts, the share sheet), which the
      // tint above never reaches.
      .windowTint(WSTokens.Color.accent)
      .toggleStyle(AccentToggleStyle())
      .systemPageMargin()
      .task { await session.start() }
      .alert("History was not changed", isPresented: Binding(
        get: { History.shared.failure != nil }, set: { if !$0 { History.shared.failure = nil } }
      )) {
        Button("OK") { History.shared.failure = nil }
      } message: { Text(History.shared.failure ?? "") }
      .task(id: NoticeWatch(user: session.user?.id, active: scenePhase == .active)) {
        guard scenePhase == .active else { return }
        while !Task.isCancelled {
          await History.shared.retryPending()
          do { try await Task.sleep(for: .seconds(30)) } catch { return }
        }
      }
      // A recitation started away from the reader (Browse All) opens the reader where it begins.
      .onChange(of: player.opening) { _, key in
        guard let key else { return }
        player.opening = nil
        router.read(key)
      }
      // A link to the site opens its screen where the app has one, the browser otherwise
      // (universal links, from the association file the site serves).
      .onOpenURL { router.open(url: $0) }
      // A notification tapped: its path, kept by the delegate, opened the same way. `initial`
      // catches a tap that launched the app cold, which lands before this view exists.
      .onChange(of: Notifications.shared.opened, initial: true) { _, path in
        guard let path else { return }
        Notifications.shared.opened = nil
        router.open(link: path)
      }
      // An announcement tapped: shown in full in a sheet, its call to action
      // opening its screen, or the browser where the app has none (`NotificationSheet`).
      .sheet(item: Binding(
        get: { Notifications.shared.notice },
        set: { Notifications.shared.notice = $0 }
      )) { opened in
        NotificationSheet(opened: opened) { router.follow(action: $0) }
      }
      // A link or another notification opened a screen: this sheet lowers so the screen is not
      // left underneath.
      .onChange(of: router.outsideOpens) { Notifications.shared.notice = nil }
      // The device registers again whenever who has it changes, and on every launch.
      .task(id: session.user?.id) { await Notifications.shared.renew() }
      // The notices, read again each minute while the app is in front, and at once when who
      // is signed in changes, since a notice may be for members or a role.
      .task(id: NoticeWatch(user: session.user?.id, active: scenePhase == .active)) {
        guard scenePhase == .active else { return }
        // What's New first and once: the notices' read never ends while the app is in front.
        await WhatsNewStore.shared.load()
        await NoticesStore.shared.follow()
      }
      // The offline packs, checked at launch and as the app comes to the front, at most once in
      // `Packs.interval`, in the background; a screen that shows them checks as it opens. A city
      // that follows the phone is looked at again too, at most every five minutes, and Practices
      // looks at once as it opens (`PlaceFollower`), so the widget and the notifications move with
      // a traveler who never opens Practices.
      .onChange(of: scenePhase, initial: true) { _, phase in
        guard phase == .active else { return }
        Task { await AppActivity.shared.opened() }
        LocationAccess.shared.start()
        Packs.refresh()
        Task { await PlaceFollower.refresh(session: session) }
        Task { await Notifications.shared.returned() }
      }
      // A newer Quran pack: the sura names, reciters and documents held in memory are read again.
      .onReceive(NotificationCenter.default.publisher(for: Packs.changed)) { note in
        if note.object as? String == "quran" { Task { await Catalog.shared.refresh() } }
      }
      // A connection back: the packs are checked and what waited for the account goes up now,
      // rather than at the next launch or coming to the front.
      .onReceive(NotificationCenter.default.publisher(for: Connection.returned)) { _ in
        if scenePhase == .active { Task { await AppActivity.shared.opened() } }
        Packs.refresh(now: true)
        Task {
          await session.reconnected()
          await History.shared.retryPending()
        }
      }
  }
}

/// What the notices are read again for: who is signed in, and whether the app is in front.
private struct NoticeWatch: Equatable {
  let user: UUID?
  let active: Bool
}
