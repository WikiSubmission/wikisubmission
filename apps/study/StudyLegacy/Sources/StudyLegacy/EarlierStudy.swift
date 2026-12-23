import Foundation
import StudyKit

/// The one-time move from the old app. This app replaces it under the same bundle id, so a
/// returning person's phone still holds the old app's file, and the first launch reads their
/// marks out of it into the progress this app keeps.
///
/// The old file is left where it is. It is the only copy of what a person did there, and nothing
/// is removed until this reading has been through a release.
public enum EarlierStudy {
  /// Set once the old app's file was read, or was found not to be there.
  static let doneKey = "study.earlierRead"

  /// Where the old app kept its file: Realm's default place.
  public static var oldFile: URL { URL.documentsDirectory.appending(path: "default.realm") }

  /// Reads the old app's marks into the progress file, once. The marks fill in around whatever
  /// the progress file already holds. A failure leaves the run unmarked, so the next launch
  /// tries again; the old file is never written to, so a later try loses nothing.
  @discardableResult
  public static func adoptOnce(
    from oldFile: URL = oldFile,
    into progressFile: URL = StudyProgress.fileURL,
    defaults: UserDefaults = .standard
  ) -> Bool {
    guard !defaults.bool(forKey: doneKey) else { return false }
    do {
      guard let found = try EarlierFile.read(at: oldFile) else {
        defaults.set(true, forKey: doneKey)
        return false
      }
      if !found.progress.isEmpty {
        var progress = try StudyProgress.load(from: progressFile)
        progress.adopt(found.progress)
        try progress.save(to: progressFile)
      }
      defaults.set(true, forKey: doneKey)
      return true
    } catch {
      return false
    }
  }
}
