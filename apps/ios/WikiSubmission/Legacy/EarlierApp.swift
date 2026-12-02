import Foundation

/// What the old app left that is worth offering, held on the phone until the onboarding asks: its
/// Quran bookmarks and the city its prayer times were for, in the shapes the backend keeps
/// (`LocalStore`). `LegacyMigration` writes it on the first launch; the onboarding's From your
/// earlier app keeps what the person chooses and lets the rest go (`EarlierStep`).
struct EarlierApp: Codable, Equatable {
  var bookmarks: [LocalStore.Bookmark] = []
  var place: PracticePlace?

  var isEmpty: Bool { bookmarks.isEmpty && place == nil }

  static var fileURL: URL {
    URL.applicationSupportDirectory.appending(path: "WikiSubmission/earlier-app.json")
  }

  /// What is still waiting to be offered, or nil once it was answered.
  static func read() -> EarlierApp? {
    guard let data = try? Data(contentsOf: fileURL) else { return nil }
    return (try? JSONDecoder.store.decode(EarlierApp.self, from: data)).flatMap { $0.isEmpty ? nil : $0 }
  }

  /// Throws when the record is not on disk, so the migration keeps the old app's data for the
  /// next launch.
  static func write(_ found: EarlierApp) throws {
    let url = fileURL
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    let data = try JSONEncoder.store.encode(found)
    try data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }

  static func discard() {
    try? FileManager.default.removeItem(at: fileURL)
  }

  /// Keeps what was chosen, then lets the record go. The bookmarks join the phone's, each waiting
  /// for an account as a guest's do; the city becomes the phone's: the earlier app's by name, so
  /// it stays put, or the phone's own place when `follows`, which then moves with it as the city
  /// step's does. Signed in, both go up once the sign-in's own sync has settled, so the account's
  /// city coming down never lands over the one chosen here.
  @MainActor
  static func keep(_ found: EarlierApp, bookmarks: Bool, place city: PracticePlace?, follows: Bool = false, session: Session) async {
    let kept = bookmarks ? found.bookmarks : []
    // The record goes only once what was chosen is on disk, so a failed write offers it again.
    var written = true
    if !kept.isEmpty {
      written = LocalStore.shared.update { contents in
        for bookmark in kept where !contents.bookmarks.contains(where: { $0.kind == bookmark.kind && $0.ref == bookmark.ref }) {
          contents.bookmarks.append(bookmark)
        }
        contents.bookmarks.sort { $0.createdAt > $1.createdAt }
      }
      Bookmarks.pending.formUnion(kept.map { Bookmarks.Pending(change: .add, kind: $0.kind, ref: $0.ref) })
    }
    if let city { written = setPlace(city, follows: follows) && written }
    if written { discard() }
    guard let id = session.user?.id else {
      // A guest's city goes to the device's notification record, or waits for one.
      if city != nil { await session.placeChanged() }
      return
    }
    await session.waitForSync()
    if let city { await session.keepPlace(city, follows: follows).value }
    if !kept.isEmpty { _ = try? await Bookmarks.sync(user: id) }
  }

  @MainActor @discardableResult
  private static func setPlace(_ place: PracticePlace, follows: Bool) -> Bool {
    LocalStore.shared.update {
      $0.place = place
      $0.followsLocation = follows
      $0.locatedAt = follows ? .now : nil
    }
  }
}
