import Foundation

/// The next verses of a recitation fetched into the caches while one plays, so each verse starts
/// from the phone rather than waiting on the network, as the site's reader warms the verses after
/// the one playing. A verse is a small file, so a few ahead cost little; one that cannot be had
/// (no connection, a verse not yet recorded) is simply not kept, and plays from its address as
/// before. What is no longer ahead is let go, and the folder is emptied at every launch.
@MainActor
final class Ahead {
  /// How many verses after the one playing are fetched.
  static let most = 3
  private static let folder = URL.cachesDirectory.appending(path: "recitation-ahead", directoryHint: .isDirectory)

  /// Each verse fetched, by its address, and those on their way.
  private var files: [URL: URL] = [:]
  private var fetching: [URL: Task<Void, Never>] = [:]

  init() {
    try? FileManager.default.removeItem(at: Self.folder)
    try? FileManager.default.createDirectory(at: Self.folder, withIntermediateDirectories: true)
  }

  /// The verse's file on the phone, where it has been fetched.
  func file(for remote: URL) -> URL? {
    guard let local = files[remote], FileManager.default.fileExists(atPath: local.path()) else { return nil }
    return local
  }

  /// Fetches `upcoming` and lets go of everything else but `playing`, whose file the player may
  /// be reading. Nothing upcoming (a song, a stop) empties it.
  func keep(playing: URL?, upcoming: [URL]) {
    let wanted = Set(upcoming.filter { !$0.isFileURL })
    for (remote, task) in fetching where !wanted.contains(remote) {
      task.cancel()
      fetching[remote] = nil
    }
    for (remote, local) in files where remote != playing && !wanted.contains(remote) {
      try? FileManager.default.removeItem(at: local)
      files[remote] = nil
    }
    for remote in upcoming where wanted.contains(remote) && files[remote] == nil && fetching[remote] == nil {
      fetching[remote] = Task { [weak self] in
        let local = Self.folder
          .appending(path: UUID().uuidString)
          .appendingPathExtension(remote.pathExtension.isEmpty ? "mp3" : remote.pathExtension)
        do {
          let (temporary, response) = try await URLSession.shared.download(from: remote)
          guard (response as? HTTPURLResponse)?.statusCode == 200, !Task.isCancelled else {
            try? FileManager.default.removeItem(at: temporary)
            self?.fetching[remote] = nil
            return
          }
          try FileManager.default.moveItem(at: temporary, to: local)
          guard let self, self.fetching[remote] != nil else {
            try? FileManager.default.removeItem(at: local)
            return
          }
          self.fetching[remote] = nil
          self.files[remote] = local
        } catch {
          self?.fetching[remote] = nil
        }
      }
    }
  }
}
