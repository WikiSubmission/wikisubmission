import ImageIO
import UIKit

/// A sura's painted cover for the widget, read from the app's own bundle: the extension stands
/// inside the app (`WikiSubmission.app/PlugIns/`), whose `covers` folder holds the web's files
/// (`Covers` in the app, docs/Design/COVERS.md), so the widget carries no second copy of the
/// 21 MB. Decoded downsampled to the widget's size; nil where no painting has been made, or
/// where the app's bundle is out of reach (a preview), and the sura's tone stands instead.
enum VerseCover {
  /// The app's bundle: two folders up from the extension's.
  private static var app: URL {
    Bundle.main.bundleURL.deletingLastPathComponent().deletingLastPathComponent()
  }

  static func image(sura: Int, pixels: Int) -> UIImage? {
    let url = app.appending(path: "covers/cover-sura-\(sura)-1200x1600.webp")
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceThumbnailMaxPixelSize: pixels,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceShouldCacheImmediately: true,
    ]
    guard let thumbnail = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
    return UIImage(cgImage: thumbnail)
  }
}

extension WidgetVerse {
  /// The sura of "6:165".
  var sura: Int { Int(key.split(separator: ":").first ?? "") ?? 1 }

  /// "The Livestock" of "The Livestock, 6:165".
  var suraName: String {
    citation.hasSuffix(", \(key)") ? String(citation.dropLast(key.count + 2)) : citation
  }
}
