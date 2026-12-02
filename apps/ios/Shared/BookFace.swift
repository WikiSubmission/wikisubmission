// Compiled into the app and the widgets (`project.yml`): the book's face, which the reader
// (`Book`) and the Verse of the day widget both set a verse in.
import UIKit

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
}
