import SwiftUI
import UIKit
import WSTokens

/// How light a picture is where words stand on it, and the shade that keeps white words legible
/// there, as the site measures it (`picture-light.ts`): the mean relative luminance of a band,
/// 0 for black to 1 for white, weighed as WCAG weighs the channels; the shade over it enough to
/// bring white words to 4.5:1, held between a floor, so every card in a set reads alike, and a
/// ceiling, so the picture still shows.
enum PictureLight {
  /// The share of a card's height each band covers: from its top, the name and the line beneath
  /// it; from its foot, the pills.
  static let band: CGFloat = 0.3
  static let floor = 0.2
  static let ceiling = 0.6
  /// The shade at each end before a picture is measured, or where it cannot be.
  static let unmeasured = Shade(head: 0.45, foot: 0.35)

  struct Shade: Equatable, Sendable {
    let head: Double
    let foot: Double
  }

  /// How dark the shade over a band of this light is: a night sky takes the floor, a noon sky the
  /// most.
  static func shade(_ light: Double) -> Double {
    guard light.isFinite, light > 0 else { return floor }
    return min(ceiling, max(floor, 1 - (1.05 / 4.5 - 0.05) / light))
  }

  /// A picture as a card crops it: its address, and the card's width over its height.
  struct Crop: Hashable, Sendable {
    let url: URL
    let aspect: CGFloat
  }

  /// A card's width over its height, to the nearest quarter, so a window drawn wider measures its
  /// pictures again at a few shapes rather than at every point.
  nonisolated static func aspect(_ size: CGSize) -> CGFloat {
    guard size.width > 0, size.height > 0 else { return WSTokens.Aspect.gallery }
    return max(0.25, (size.width / size.height * 4).rounded() / 4)
  }

  /// Each picture's shade by its crop, so a card drawn again does not measure again.
  @MainActor private static var measured: [Crop: Shade] = [:]

  @MainActor static func known(_ crop: Crop) -> Shade? { measured[crop] }

  /// The shade for a picture, measured off the main thread as its card crops it, as `scaledToFill`
  /// does about its middle.
  @MainActor static func measure(_ image: UIImage, as crop: Crop) async -> Shade? {
    if let known = measured[crop] { return known }
    let aspect = crop.aspect
    let lights = await Task.detached(priority: .utility) { () -> (head: Double, foot: Double)? in
      // Drawn small first, filling a card's shape as `scaledToFill` does: a picture prepared for
      // display may hold no bitmap of its own to read, and then nothing was measured at all.
      let width: CGFloat = 24
      let height = max(1, (width / aspect).rounded())
      let format = UIGraphicsImageRendererFormat()
      format.scale = 1
      let small = UIGraphicsImageRenderer(size: CGSize(width: width, height: height), format: format).image { _ in
        let size = image.size
        guard size.width > 0, size.height > 0 else { return }
        let scale = max(width / size.width, height / size.height)
        let drawn = CGSize(width: size.width * scale, height: size.height * scale)
        image.draw(in: CGRect(x: (width - drawn.width) / 2, y: (height - drawn.height) / 2, width: drawn.width, height: drawn.height))
      }
      guard let picture = small.cgImage else { return nil }
      return bands(picture, aspect: aspect)
    }.value
    guard let lights else { return nil }
    let made = Shade(head: shade(lights.head), foot: shade(lights.foot))
    measured[crop] = made
    return made
  }

  /// The light of the head and foot bands of a picture as a card of `aspect` crops it.
  nonisolated static func bands(_ picture: CGImage, aspect: CGFloat) -> (head: Double, foot: Double)? {
    let width = CGFloat(picture.width)
    let height = CGFloat(picture.height)
    guard width > 0, height > 0, aspect > 0 else { return nil }
    var crop = CGRect(x: 0, y: 0, width: width, height: height)
    if width / height > aspect {
      crop.size.width = height * aspect
      crop.origin.x = (width - crop.width) / 2
    } else {
      crop.size.height = width / aspect
      crop.origin.y = (height - crop.height) / 2
    }
    func light(from top: CGFloat) -> Double? {
      let rect = CGRect(x: crop.minX, y: crop.minY + top * crop.height, width: crop.width, height: band * crop.height).integral
      guard let part = picture.cropping(to: rect), let space = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
      let columns = 24
      let rows = 6
      var bytes = [UInt8](repeating: 0, count: columns * rows * 4)
      let drawn = bytes.withUnsafeMutableBytes { raw -> Bool in
        guard let context = CGContext(
          data: raw.baseAddress, width: columns, height: rows, bitsPerComponent: 8,
          bytesPerRow: columns * 4, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ) else { return false }
        context.interpolationQuality = .medium
        context.draw(part, in: CGRect(x: 0, y: 0, width: columns, height: rows))
        return true
      }
      guard drawn else { return nil }
      func linear(_ channel: UInt8) -> Double {
        let v = Double(channel) / 255
        return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4)
      }
      var sum = 0.0
      for i in stride(from: 0, to: bytes.count, by: 4) {
        sum += 0.2126 * linear(bytes[i]) + 0.7152 * linear(bytes[i + 1]) + 0.0722 * linear(bytes[i + 2])
      }
      return sum / Double(columns * rows)
    }
    guard let head = light(from: 0), let foot = light(from: 1 - band) else { return nil }
    return (head, foot)
  }
}
