import Foundation

/// Every key the app keeps in UserDefaults, in one place, so the legacy migration and the views
/// agree on them. Device conveniences only; what should follow a person to another device belongs
/// to their account.
enum Preferences {
  enum Key {
    static let onboarded = "ws.onboarded"
    static func appActivityDay(for kind: AppActivity.Kind) -> String {
      kind == .open ? "ws.app.activityDay" : "ws.app.activityDay.\(kind.rawValue)"
    }
    static let room = "ws.room"
    /// The schema of what this app keeps on the device; the legacy migration sets it once.
    static let storeVersion = "ws.storeVersion"
    static let lastVerse = "ws.reader.lastVerse"
    /// The suras read here, the latest first, each at the verse last in view (`RecentReads`).
    static let recentReads = "ws.reader.recent"
    /// The notices seen and closed on this device, by id (`NoticesStore`).
    static let noticesSeen = "ws.notices.seen"
    static let noticesClosed = "ws.notices.closed"
    /// The high notices already raised in a sheet on this device, by id, so each rises once.
    static let noticesRaised = "ws.notices.raised"
    /// The version of the What's New edition last shown here, and the published editions as last
    /// read, for Settings offline (`WhatsNewStore`).
    static let whatsNewSeen = "ws.whatsNew.seen"
    static let whatsNewEditions = "ws.whatsNew.editions"
    /// The suras' order on the Quran tab and in their sheet: the book's or as revealed (`SuraOrder`).
    static let suraOrder = "ws.quran.order"
    /// How every topic is shown on its own page, as tiles or as rows (`TileLayout`).
    static let topicLayout = "ws.topics.view"
    /// How Communities shows its places, as cards or as rows (`TileLayout`).
    static let communityLayout = "ws.communities.view"
    /// The reader's mode, languages, reciter and repeat, as JSON (`ReaderSettings`).
    static let readerSettings = "ws.reader.settings"
    /// The searches made on this phone, the latest first (`RecentSearches`).
    static let recentSearches = "ws.search.recent"
    /// Bookmark changes waiting for the account, as JSON (`Bookmarks.pending`).
    static let bookmarksPending = "ws.bookmarks.pending"
    /// Favorite changes waiting for the account, as JSON (`Favorites.pending`).
    static let favoritesPending = "ws.favorites.pending"
    /// Whether the listener turned a track's lyrics off in Now Playing, until they turn them on.
    static let lyricsOff = "ws.music.lyricsOff"
    /// When the offline packs were last checked in full (`Packs`).
    static let packsChecked = "ws.packs.checked"
    /// When a city that follows the phone was last looked at (`PlaceFollower`).
    static let placeChecked = "ws.place.checkedAt"
    /// Whether the kept city, or its removal, is still to reach the backend (`Session.placePending`).
    static let placePending = "ws.place.pending"
    /// The Qibla's method once the person picks one, `north_america` or `worldwide` (`Qibla`);
    /// until then the kept city decides.
    static let qiblaMethod = "ws.qibla.method"
    /// The offset of true north from magnetic as the compass last read it (`Compass`), which
    /// turns a magnetic reading until the location fix gives true north.
    static let qiblaDeclination = "ws.qibla.declination"
    /// The device's notification record and the choices made here (`Notifications`): the
    /// record's id (`notification_devices`), each group's switch, the groups and streams waiting
    /// for a record, each stream's switch, the prayer lead, the pause and the sound.
    static let notifyDevice = "ws.notify.device"
    static let notifyChoices = "ws.notify.choices"
    static let notifyPending = "ws.notify.pending"
    static let notifyStreams = "ws.notify.streams"
    static let notifyPendingStreams = "ws.notify.pendingStreams"
    static let notifyLead = "ws.notify.lead"
    static let notifyPaused = "ws.notify.paused"
    static let notifySound = "ws.notify.sound"
  }

  static let storeVersion = 1

  /// Every preference back to its default, as a fresh install has them, so the welcome shows
  /// again. The store's version stays: the old app's leftovers are gone already.
  static func reset(_ defaults: UserDefaults = .standard) {
    let keys = defaults.dictionaryRepresentation().keys
    for key in keys where key.hasPrefix("ws.") && key != Key.storeVersion {
      defaults.removeObject(forKey: key)
    }
    // Write the undecided value explicitly so live AppStorage bindings reset too.
    defaults.set("", forKey: AIConsent.key)
  }
}
