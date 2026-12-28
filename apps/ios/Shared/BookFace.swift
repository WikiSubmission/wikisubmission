// Compiled into the app and the widgets (`project.yml`): the book's face, which the reader
// (`Book`) and the Verse of the day widget both set a verse in.
import SwiftUI
import UIKit
import WSTokens

/// The book's type, as the site sets its Reading mode (`.book-flow` in
/// `packages/reader/src/styles.css`): the voice's serif with old-style, proportional figures, or in
/// small caps for a section's first line, scaled with Dynamic Type from the body's style.
enum BookFace {
  static func font(_ size: CGFloat, weight: UIFont.Weight = .regular, smallCaps: Bool = false) -> UIFont {
    let base = UIFont.systemFont(ofSize: size, weight: weight)
    let serif = base.fontDescriptor.withDesign(.serif) ?? base.fontDescriptor
    var features: [[UIFontDescriptor.FeatureKey: Int]] = [
      [.type: kNumberCaseType, .selector: kLowerCaseNumbersSelector],
      [.type: kNumberSpacingType, .selector: kProportionalNumbersSelector],
    ]
    if smallCaps { features.append([.type: kLowerCaseType, .selector: kLowerCaseSmallCapsSelector]) }
    let font = UIFont(descriptor: serif.addingAttributes([.featureSettings: features]), size: size)
    return UIFontMetrics(forTextStyle: .body).scaledFont(for: font)
  }

  /// Amiri, for Persian and Urdu, a step over the size (`WSTokens.naskhScale`) and scaled with
  /// Dynamic Type: the Quran face's own family, so a translation and the Arabic read as one hand.
  static func naskh(_ size: CGFloat) -> UIFont? {
    UIFont(name: WSTokens.naskhFace, size: size * WSTokens.naskhScale).map { UIFontMetrics(forTextStyle: .body).scaledFont(for: $0) }
  }

  /// The line a role's Persian or Urdu takes, scaled as the face is.
  static func naskhLine(_ role: WSTokens.TextRole) -> CGFloat {
    UIFontMetrics(forTextStyle: .body).scaledValue(for: role.lineHeight * WSTokens.naskhScale)
  }
}

/// A line set to exactly these points, as the site sets Persian and Urdu: Amiri keeps room for
/// stacked marks that neither uses, so its own line stands loose. From iOS 26, which can set a
/// line's height; before it, and where there are none given, the face's own.
struct NaskhLine: ViewModifier {
  let points: CGFloat?

  func body(content: Content) -> some View {
    if #available(iOS 26, *), let points {
      content.lineHeight(.exact(points: points))
    } else {
      content
    }
  }
}
