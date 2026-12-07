import SwiftUI
import WSTokens

#Preview {
  RootView()
    .previewEnvironment()
}

/// The app's rooms, the tab bar's: Explore first and the default, and Search last, the system's
/// own search tab where it has one, as Apple Music has it. Each keeps its own navigation, so a tab
/// returns to where the person left it. Settings is no room: it opens from the person's avatar at
/// the top trailing of every room, on the row of its title. SubmissionAI lives in Search, where
/// its overview and its questions belong. The Library and the communities have screens
/// (`LibraryHome`, `CommunitiesHome`) that no tab opens for now; Explore will lead to them.
enum Room: String, CaseIterable, Identifiable {
  case explore, quran, practices, music, search
  var id: Self { self }

  var title: LocalizedStringKey {
    switch self {
    case .explore: "Explore"
    case .quran: "Quran"
    case .practices: "Practices"
    case .music: "Music"
    case .search: "Search"
    }
  }

  var symbol: String {
    switch self {
    case .explore: "safari"
    case .quran: "book.closed"
    case .practices: "heart.gauge.open"
    case .music: "music.note"
    case .search: "magnifyingglass"
    }
  }
}

struct RootView: View {
  @Environment(Session.self) private var session
  @Environment(Player.self) private var player
  @AppStorage(Preferences.Key.onboarded) private var onboarded = false
  @Environment(Router.self) private var router
  @State private var appeared = false
  @AppStorage(AIConsent.key) private var aiPermission = ""
  @State private var showsAIConsent = false
  /// A notice of high priority risen over the rooms, once (`NoticesStore.toRaise`).
  @State private var raised: NoticesStore.Notice?
  /// The Practices tab's badge, the time to the next prayer where a city is kept (`tabs`).
  @State private var badge: String?
  /// What a day's deck zooms out of (`DeckZoom`, `DeckZoomSource`).
  @Namespace private var deckZoom
  private let notices = NoticesStore.shared

  /// The gate (the welcome, then the arrival after a sign-in) stands over the rooms until the
  /// person goes in; the rooms stay hidden behind it and fade in over `form` as it fades away, as
  /// on every launch, so the app never flashes in between.
  private var showsGate: Bool { !onboarded || session.arriving }
  private var showsRooms: Bool { appeared && !showsGate }

  var body: some View {
    rooms
    // Whether the rooms can be seen yet, so what plays once on arrival (Explore's greeting) waits
    // for the gate to lift rather than playing behind it.
    .environment(\.roomsShown, showsRooms)
    .modifier(TabChrome())
    .opacity(showsRooms ? 1 : 0)
    .accessibilityHidden(!showsRooms)
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.form), value: showsRooms)
    .background(WSTokens.Color.page.ignoresSafeArea())
    .onAppear { appeared = true }
    .overlay {
      if showsGate {
        GateView(firstRun: !onboarded) {
          onboarded = true
          session.finishArrival()
        }
        .transition(.opacity)
      }
    }
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.form), value: showsGate)
    .onChange(of: showsRooms, initial: true) { _, visible in
      if visible && aiPermission.isEmpty { showsAIConsent = true }
    }
    .sheet(isPresented: $showsAIConsent) {
      AIConsentSheet().interactiveDismissDisabled()
    }
    // A notice of high priority rises in a sheet once the rooms show and SubmissionAI's choice is
    // made, so it never stands behind the gate or over the consent; the next waits for it to close.
    .onChange(of: notices.toRaise?.id, initial: true) { raiseNotice() }
    .onChange(of: showsRooms) { raiseNotice() }
    .onChange(of: aiPermission) { raiseNotice() }
  }

  private func raiseNotice() {
    guard showsRooms, !aiPermission.isEmpty, raised == nil, let next = notices.toRaise else { return }
    // Marked as it rises, so a notice that rose and was left unread never rises again.
    notices.markRaised(next)
    raised = next
  }

  /// The tab bar, felt as a selection as the room changes. From iOS 18 Search is the system's
  /// search tab, set apart at the trailing end; before it, a tab like the rest.
  private var rooms: some View {
    tabs.haptic(.selection, trigger: router.room)
      // A day's deck is gone through on a cover of its own, over the tab bar and the mini player,
      // which floats over the rooms before iOS 26.1, zooming out of the day's cover so a pull
      // down closes it. Hosted apart from the tree, it takes the app's objects by hand.
      .environment(\.deckZoom, deckZoom)
      .fullScreenCover(item: Bindable(router).deck) { day in
        DeckCover(day: day)
          .modifier(DeckZoom(namespace: deckZoom))
          .environment(session)
          .environment(player)
          .environment(router)
          .tint(WSTokens.Color.accent)
      }
      .sheet(item: $raised, onDismiss: raiseNotice) { notice in
        NotificationSheet(
          opened: OpenedNotification(
            stream: "notice",
            title: notice.title,
            body: notice.body,
            link: notice.action?.href,
            actionLabel: notice.action?.label
          ),
          heading: "Notice"
        ) { router.follow(notice: $0) }
      }
  }

  /// The tabs. Where a city is kept, Practices carries the time to the next prayer as its badge
  /// within the hour before it ("23m", "4m", Now once a prayer's time has begun), worked out at
  /// each minute's turn and kept in state, so the tabs stand outside any `TimelineView`
  /// (`onMinute`) and are read again only when the badge's words change.
  private var tabs: some View {
    let badge = self.badge.map { Text(verbatim: $0) }
    return Group {
      if #available(iOS 18, *) {
        TabView(selection: Bindable(router).room) {
          ForEach(Room.allCases.filter { $0 != .search }) { room in
            Tab(room.title, systemImage: room.symbol, value: room) { RoomView(room: room) }
              .badge(room == .practices ? badge : nil)
          }
          if AppSearch.usesInlineField {
            Tab(Room.search.title, systemImage: Room.search.symbol, value: Room.search) { RoomView(room: .search) }
          } else {
            Tab(value: Room.search, role: .search) { RoomView(room: .search) }
          }
        }
      } else {
        TabView(selection: Bindable(router).room) {
          ForEach(Room.allCases) { room in
            RoomView(room: room)
              .tabItem { Label(room.title, systemImage: room.symbol) }
              .badge(room == .practices ? badge : nil)
              .tag(room)
          }
        }
      }
    }
    .onMinute { readBadge(at: $0) }
    .onChange(of: LocalStore.shared.contents.place) { readBadge(at: .now) }
  }

  /// The badge's words now (`PrayerStanding.badge`), written only when they change.
  private func readBadge(at now: Date) {
    let words = LocalStore.shared.contents.place.flatMap { PrayerStanding(place: $0, now: now) }?.badge
    if words != badge { badge = words }
  }
}

/// One room's stack: its title large at the leading end and the person's avatar at the trailing
/// end on the same row, which opens Settings, as Apple Music sets them (`inlineLarge`). Explore
/// has no title; its opening is its heading.
private struct RoomView: View {
  let room: Room
  @Environment(Session.self) private var session
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @State private var showsSettings = false
  @State private var showsNotices = false
  @Environment(\.roomsShown) private var roomsShown
  private let notices = NoticesStore.shared
  private let whatsNew = WhatsNewStore.shared

  /// The rooms of every day, whose bars carry the notices' button.
  private var daily: Bool { [Room.explore, .quran, .practices].contains(room) }

  var body: some View {
    NavigationStack(path: router.path(for: room)) {
      Group {
        switch room {
        case .explore: ExploreHome()
        case .quran: QuranHome()
        case .practices: PracticesHome()
        case .music: MusicHome()
        case .search: SearchHome()
        }
      }
      // One title mode in every room, Explore's title empty, so the bar and its avatar stand alike.
      .toolbarTitleDisplayMode(.inlineLarge)
      .toolbar {
        // Notices and What's New, while there is either, in the rooms of every day: a bell, with
        // a red dot while something there is not yet seen (`NoticesButton`).
        if daily, !notices.notices.isEmpty || whatsNew.newest != nil {
          ToolbarItem(placement: .topBarTrailing) { NoticesButton { showsNotices = true } }
        }
        // Explore and the Quran carry the way to Search beside the avatar, its field ready to type.
        if room == .explore || room == .quran {
          ToolbarItem(placement: .topBarTrailing) {
            Button("Search", systemImage: "magnifyingglass") { router.focusSearch() }
          }
        }
        // Search's Select, while its results hold a verse to choose, beside SubmissionAI.
        if room == .search, let select = router.searchSelect {
          ToolbarItem(placement: .topBarTrailing) {
            Button("Select", systemImage: "checkmark.circle") { select() }
          }
        }
        // SubmissionAI, a press from the chat's invitation, from Search, after Select. Explore
        // reaches it through its Ask section.
        if room == .search {
          ToolbarItem(placement: .topBarTrailing) {
            Button("SubmissionAI", systemImage: "sparkles") { router.show(.chat()) }
          }
        }
        // What was read and searched, from the rooms of reading and searching, opening on All.
        if room == .quran || room == .search {
          ToolbarItem(placement: .topBarTrailing) {
            Button("History", systemImage: "clock.arrow.circlepath") { router.show(.history()) }
          }
        }
        SettingsItem { showsSettings = true }
      }
      .toolbarForeground()
      // A pushed screen takes its environment from the stack, not from the room it was pushed
      // from, so its bar's glyphs had fallen to the accent: each takes the first ink as the room's.
      .navigationDestination(for: Route.self) { $0.destination.toolbarForeground() }
    }
    .environment(\.decorativeMotion, roomsShown && router.room == room)
    // Presented views take the app's objects by hand: what the system hosts apart from the tree
    // does not inherit them on every version.
    .sheet(isPresented: $showsSettings) {
      NavigationStack { SettingsView() }
        .environment(session)
        .environment(player)
        .environment(router)
    }
    .sheet(isPresented: $showsNotices) {
      NavigationStack {
        NoticesView { link in
          showsNotices = false
          router.follow(notice: link)
        }
        .toolbar {
          ToolbarItem(placement: .topBarLeading) {
            Button("Close", systemImage: "xmark") { showsNotices = false }
          }
        }
      }
      .environment(session)
      .environment(player)
      .environment(router)
    }
    // A link or a notification opened a screen: what stands over the room lowers so it is not
    // left underneath.
    .onChange(of: router.outsideOpens) {
      showsSettings = false
      showsNotices = false
    }
  }
}

/// Settings, from the person: their avatar, or the person's glyph on the same round fill when no
/// one is signed in, one size in every room and bare of the bar's glass, so it stands in the same
/// place on each tab and reads as theirs.
private struct SettingsButton: View {
  let action: () -> Void
  @Environment(Session.self) private var session

  var body: some View {
    Button(action: action) {
      if session.user != nil {
        Avatar(size: Self.size, ringed: false)
      } else {
        Image(systemName: "person.fill")
          .font(.system(size: Self.size * 0.46, weight: .semibold))
          .foregroundStyle(WSTokens.Color.ink1)
          .frame(width: Self.size, height: Self.size)
          .background(WSTokens.Color.fill2, in: Circle())
      }
    }
    .buttonStyle(.plain)
    .accessibilityLabel("Settings")
  }

  /// A hit's size, so the avatar stands as large as the bar's own glass buttons beside it.
  static let size: CGFloat = WSTokens.Space.hit
}

/// The Settings button as a bar item, without the bar's shared glass on iOS 26, signed in or out.
private struct SettingsItem: ToolbarContent {
  let action: () -> Void

  var body: some ToolbarContent {
    if #available(iOS 26, *) {
      ToolbarItem(placement: .topBarTrailing) { SettingsButton(action: action) }
        .sharedBackgroundVisibility(.hidden)
    } else {
      ToolbarItem(placement: .topBarTrailing) { SettingsButton(action: action) }
    }
  }
}

/// Notices and What's New, from the bar: a bell, with a red dot at its corner while a notice or
/// the newest edition of What's New is not yet seen.
private struct NoticesButton: View {
  let action: () -> Void
  private let notices = NoticesStore.shared
  private let whatsNew = WhatsNewStore.shared

  private var unseen: Bool { notices.hasUnseen || whatsNew.pending != nil }

  var body: some View {
    Button("Notices", systemImage: "bell", action: action)
      .overlay(alignment: .topTrailing) {
        if unseen {
          Circle()
            .fill(WSTokens.Color.danger)
            .frame(width: WSTokens.Space.sm, height: WSTokens.Space.sm)
            .overlay(Circle().strokeBorder(WSTokens.Color.page, lineWidth: WSTokens.hairline))
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
      }
      .accessibilityLabel(unseen ? "Notices, something new" : "Notices")
  }
}

/// The tab bar: on iOS 26 it shrinks as the page scrolls and carries the player above it, as
/// Music and Podcasts do; before it the player floats over the bar. On iOS 18 and later Now
/// Playing grows out of the bar over the whole screen and shrinks back into it, under the finger
/// on a pull down, as Apple Music's player does: a cover that zooms from the bar, not a sheet,
/// whose own card and slide the zoom only sat on top of. Before it the sheet rises as any does.
private struct TabChrome: ViewModifier {
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  @Namespace private var zoom

  func body(content: Content) -> some View {
    if #available(iOS 18, *) {
      bar(content)
        .fullScreenCover(isPresented: Bindable(player).showsNowPlaying) {
          nowPlaying.navigationTransition(.zoom(sourceID: MiniPlayer.zoomSource, in: zoom))
        }
        .onChange(of: router.outsideOpens) { lowerNowPlaying() }
    } else {
      bar(content)
        .sheet(isPresented: Bindable(player).showsNowPlaying) { nowPlaying }
        .onChange(of: router.outsideOpens) { lowerNowPlaying() }
    }
  }

  /// A link or a notification opened a screen: Now Playing lowers so it is not left underneath.
  /// A link to a track is left alone, since Music raises Now Playing for it.
  private func lowerNowPlaying() {
    if router.pendingMusic == nil { player.showsNowPlaying = false }
  }

  /// Now Playing is hosted apart from the tree, so it takes the app's objects by hand.
  private var nowPlaying: some View {
    NowPlaying().environment(player).environment(router).environment(session)
  }

  @ViewBuilder
  private func bar(_ content: Content) -> some View {
    if #available(iOS 26.1, *) {
      content
        // The bar stays whole, shrinking on a scroll down only while the mini player is up, which
        // then rides beside the tab; Search keeps it whole always, since its field lives there.
        .tabBarMinimizeBehavior(player.current != nil && router.room != .search ? .onScrollDown : .never)
        // The system hosts the accessory outside this view's tree, so it takes the player itself.
        .tabViewBottomAccessory(isEnabled: player.current != nil) { MiniPlayer(zoom: zoom).environment(player) }
    } else {
      content.overlay(alignment: .bottom) {
        if player.current != nil {
          MiniPlayer(zoom: zoom)
            .floatingGlass(in: Capsule())
            .pageGutter(WSTokens.Space.sm)
            .padding(.bottom, 56)
            .transition(.move(edge: .bottom).combined(with: .opacity))
        }
      }
    }
  }
}

#Preview { RootView().previewEnvironment() }

private struct RoomsShownKey: EnvironmentKey {
  static let defaultValue = true
}

extension EnvironmentValues {
  /// Whether the rooms are in view: false while the onboarding stands over them.
  var roomsShown: Bool {
    get { self[RoomsShownKey.self] }
    set { self[RoomsShownKey.self] = newValue }
  }
}
