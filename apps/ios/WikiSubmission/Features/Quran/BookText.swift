import SwiftUI
import UIKit
import WSTokens

/// The book's type, as the site sets its Reading mode (`.book-flow` in
/// `packages/reader/src/styles.css`): the voice's serif with old-style, proportional figures and
/// common ligatures; paragraphs hyphenated, a word broken only where three letters stand each
/// side (`HyphenLimits`), justified but on a phone held upright, where they are ragged
/// (`BookText.loose`), each indented but one that opens the sura or a section; a section's first
/// line in small caps; verse numbers small, raised and in the accent against their first word;
/// headings and notes in the voice, smaller, the notes ragged. SwiftUI's text can do none of
/// justify, hyphenate, a first line or a drop initial, so the book is set through TextKit.
@MainActor
enum Book {
  /// The `reading` role's size and leading, scaled with Dynamic Type, in the voice, or in small
  /// caps for a section's first line: the face the widget sets a verse in too (`BookFace`).
  static func text(_ size: CGFloat = WSTokens.Role.reading.size, weight: UIFont.Weight = .regular, smallCaps: Bool = false) -> UIFont {
    BookFace.font(size, weight: weight, smallCaps: smallCaps)
  }

  /// Amiri, for Persian and Urdu (`BookFace.naskh`): left to the language the system chose a slanted
  /// Nastaliq face (`translationFace` in VerseViews).
  static func naskh(_ size: CGFloat) -> UIFont? { BookFace.naskh(size) }

  /// The voice at the subhead's size, as the site's book sets its smaller matter in its own face:
  /// in all small caps where `caps`, for a section's heading (`.book-heading`), or as it is for the
  /// notes (`.book-flow-note`). With `capitals`, small caps keep their capitals whole, as an
  /// epigraph is set: the Basmalah's translation. Persian and Urdu, which have no capitals, take
  /// their own face at the size.
  static func small(caps: Bool = false, capitals: Bool = false, in translation: Translation) -> UIFont {
    if translation.rightToLeft, let naskh = naskh(WSTokens.Role.subhead.size) { return naskh }
    let base = UIFont.systemFont(ofSize: WSTokens.Role.subhead.size)
    let serif = base.fontDescriptor.withDesign(.serif) ?? base.fontDescriptor
    var features: [[UIFontDescriptor.FeatureKey: Int]] = [
      [.type: kNumberCaseType, .selector: kLowerCaseNumbersSelector],
      [.type: kNumberSpacingType, .selector: kProportionalNumbersSelector],
    ]
    if caps {
      features.append([.type: kLowerCaseType, .selector: kLowerCaseSmallCapsSelector])
      if !capitals { features.append([.type: kUpperCaseType, .selector: kUpperCaseSmallCapsSelector]) }
    }
    let font = UIFont(descriptor: serif.addingAttributes([.featureSettings: features]), size: base.pointSize)
    return UIFontMetrics(forTextStyle: .subheadline).scaledFont(for: font)
  }

  /// A paragraph's style: justified unless told otherwise, hyphenated, its first line indented
  /// an em and a half unless `flush`, at the role's leading.
  static func paragraph(_ font: UIFont, leading: CGFloat, flush: Bool, rightToLeft: Bool, justified: Bool = true) -> NSParagraphStyle {
    let style = NSMutableParagraphStyle()
    style.alignment = justified ? .justified : .natural
    style.hyphenationFactor = 1
    style.baseWritingDirection = rightToLeft ? .rightToLeft : .leftToRight
    // A right-to-left script keeps its first line at the edge: the indent read as a slip.
    style.firstLineHeadIndent = flush || rightToLeft ? 0 : font.pointSize * 1.5
    let line = UIFontMetrics(forTextStyle: .body).scaledValue(for: leading)
    style.minimumLineHeight = line
    style.maximumLineHeight = line
    return style
  }

  /// The verse a run of the book belongs to, by its key ("2:255").
  static let verseKey = NSAttributedString.Key("ws.verse")
  /// Marks a verse's number, which opens its sheet rather than its actions.
  static let leadKey = NSAttributedString.Key("ws.lead")

  /// The Quran face at the Arabic's size, scaled with Dynamic Type.
  static func quran() -> UIFont {
    UIFontMetrics(forTextStyle: .title2).scaledFont(for: UIFont(name: WSTokens.quranFace, size: WSTokens.Role.arabic.size) ?? text())
  }

  /// The Arabic's leading in the book, 2.2 times its size as the site's Reading sets it, so the
  /// marks above and below a line never meet the next. The role's own line is added to the face's
  /// in Verses; here a line is held to exactly this, and the role's alone drew the lines together.
  static let arabicLeading = WSTokens.Role.arabic.size * 2.2

  /// A paragraph of the sura: each verse's number raised, small and in the accent before it, its
  /// footnote marks raised in the accent, the verse recited or picked highlighted. `dropping`
  /// leaves the first letter out, for the initial set beside it. `arabic` sets the original, right
  /// to left in the Quran face at the Arabic's size and leading, as the site's Arabic book is.
  /// Without `notes` the verses carry no footnote marks, for a book whose footnotes are off.
  /// `beside` is a text set beside the translation's paragraph (`beside(_:_:marked:)`): its
  /// numbers in the second ink, since the accent's are the translation's own.
  static func paragraph(
    _ verses: [Verse], in translation: Translation, marked: Set<String>, flush: Bool, dropping: Bool,
    arabic: Bool = false, notes: Bool = true, beside: Bool = false
  ) -> NSAttributedString {
    let font = arabic ? quran() : translation.rightToLeft ? naskh(WSTokens.Role.reading.size) ?? text() : text()
    let style = paragraph(
      font,
      leading: arabic
        ? arabicLeading
        : WSTokens.Role.reading.lineHeight * (translation.rightToLeft ? WSTokens.naskhScale : 1),
      flush: flush, rightToLeft: arabic || translation.rightToLeft
    )
    return typeset(
      verses, font: font, style: style, ink: UIColor(WSTokens.Color.ink1),
      number: UIColor(beside ? WSTokens.Color.ink2 : WSTokens.Color.accent), marked: marked, dropping: dropping
    ) { verse in
      arabic ? verse.arabic : notes ? verse.text(translation) : verse.plain(translation)
    }
  }

  /// A text set beside a paragraph of the translation, the same verses in it, as the site's
  /// Reading sets its pairs (`PairParagraph`): the Arabic in the Quran face, another translation
  /// as the book's own type, the transliteration in the voice in the second ink and ragged, an aid
  /// to the Arabic rather than a text to read through. Flush, each verse under its number, and
  /// washed with its verse as the translation is.
  static func beside(_ verses: [Verse], _ text: Additional, marked: Set<String>) -> NSAttributedString {
    switch text {
    case .translation(let translation):
      return paragraph(verses, in: translation, marked: marked, flush: true, dropping: false, notes: false, beside: true)
    case .arabic, .words:
      return paragraph(verses, in: .english, marked: marked, flush: true, dropping: false, arabic: true, beside: true)
    case .transliteration:
      let font = Book.text()
      let ink = UIColor(WSTokens.Color.ink2)
      let style = paragraph(font, leading: WSTokens.Role.reading.lineHeight, flush: true, rightToLeft: false, justified: false)
      return typeset(verses, font: font, style: style, ink: ink, number: ink, marked: marked, dropping: false) { $0.transliterated }
    }
  }

  /// How far below the translation's first line the Arabic's stands where the two face each
  /// other: each line is set at its role's leading with its type at its foot, so the Arabic's
  /// taller line carries its words lower by the difference in leading, less what its deeper
  /// descent takes back. The facing column is raised by this, so the first lines stand level.
  static var arabicDrop: CGFloat {
    let leading = UIFontMetrics(forTextStyle: .body).scaledValue(for: arabicLeading - WSTokens.Role.reading.lineHeight)
    return max(0, leading - (text().descender - quran().descender))
  }

  /// Verses run on as one paragraph in `font`, each under its number, its words from `words`.
  private static func typeset(
    _ verses: [Verse], font: UIFont, style: NSParagraphStyle, ink: UIColor, number: UIColor,
    marked: Set<String>, dropping: Bool, words: (Verse) -> String
  ) -> NSAttributedString {
    let accent = UIColor(WSTokens.Color.accent)
    let raised = font.pointSize * 0.36
    let result = NSMutableAttributedString()
    for (index, verse) in verses.enumerated() {
      if index > 0 { result.append(NSAttributedString(string: " ", attributes: [.font: font])) }
      let start = result.length
      var body = words(verse)
      // The opening verse with its initial dropped leaves its number out, as print does.
      if !(dropping && index == 0) {
        let small = text(WSTokens.Role.reading.size * 0.65)
        result.append(NSAttributedString(string: "\(verse.verseNumber)", attributes: [
          .font: small, .foregroundColor: number, .baselineOffset: raised, leadKey: true,
        ]))
        // The number keeps 0.3em of its own size from its word.
        result.append(NSAttributedString(string: "\u{2009}", attributes: [
          .font: small, .kern: small.pointSize * 0.1, leadKey: true,
        ]))
      } else if !body.isEmpty {
        body.removeFirst()
      }
      for (part, piece) in body.split(separator: Marks.mark, omittingEmptySubsequences: false).enumerated() {
        if part > 0 {
          result.append(NSAttributedString(string: "*", attributes: [
            .font: text(WSTokens.Role.reading.size * 0.7), .foregroundColor: accent, .baselineOffset: raised,
          ]))
        }
        result.append(NSAttributedString(string: String(piece), attributes: [.font: font, .foregroundColor: ink]))
      }
      let range = NSRange(location: start, length: result.length - start)
      result.addAttribute(verseKey, value: verse.id, range: range)
      if marked.contains(verse.id) {
        result.addAttribute(.backgroundColor, value: UIColor(WSTokens.Color.accentHighlight), range: range)
      }
    }
    result.addAttribute(.paragraphStyle, value: style, range: NSRange(location: 0, length: result.length))
    return result
  }

  /// A paragraph of a document, set as the book's: the runs in the voice with their emphasis,
  /// Arabic in the Quran face, raised figures, justified and hyphenated; indented unless `flush`;
  /// `dropping` leaves the first letter out, for the initial set beside it.
  static func prose(_ runs: [DocRun], flush: Bool, dropping: Bool) -> NSAttributedString {
    let font = text()
    let style = paragraph(font, leading: WSTokens.Role.reading.lineHeight, flush: flush, rightToLeft: false)
    let result = NSMutableAttributedString()
    var first = dropping
    for run in runs {
      if run.br {
        result.append(NSAttributedString(string: "\n", attributes: [.font: font]))
        continue
      }
      if run.tab { continue }
      var piece = run.text
      if first, !piece.isEmpty {
        piece.removeFirst()
        first = false
      }
      var attributes: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: UIColor(WSTokens.Color.ink1)]
      if run.bold || run.italic {
        var traits: UIFontDescriptor.SymbolicTraits = []
        if run.bold { traits.insert(.traitBold) }
        if run.italic { traits.insert(.traitItalic) }
        if let descriptor = font.fontDescriptor.withSymbolicTraits(traits) { attributes[.font] = UIFont(descriptor: descriptor, size: font.pointSize) }
      }
      if run.underline { attributes[.underlineStyle] = NSUnderlineStyle.single.rawValue }
      if run.arabic { attributes[.font] = UIFont(name: WSTokens.quranFace, size: font.pointSize) ?? font }
      if run.sup {
        attributes[.font] = text(WSTokens.Role.reading.size * 0.65)
        attributes[.baselineOffset] = font.pointSize * 0.36
      }
      result.append(NSAttributedString(string: piece, attributes: attributes))
    }
    result.addAttribute(.paragraphStyle, value: style, range: NSRange(location: 0, length: result.length))
    return result
  }

  /// A paragraph's footnotes, each "*2:255 The note", in the voice at the subhead's size and the
  /// second ink, the mark and its key in the accent, and again before each further note a footnote
  /// holds (`footnoteParagraphs`), ragged: at a note's size a justified line gaps, and a short
  /// note has few lines to hide it. The verses, appendices and
  /// introduction a note names are links in the accent, as Verses sets them (`footnoteText`), which
  /// the text view hands to the screen's `openURL` (`CitationLinks`).
  static func note(_ key: VerseKey, _ note: String, in translation: Translation) -> NSAttributedString {
    let font = small(in: translation)
    let accent = UIColor(WSTokens.Color.accent)
    let result = NSMutableAttributedString()
    for (index, part) in footnoteParagraphs(key, note).enumerated() {
      if index > 0 { result.append(NSAttributedString(string: "\n", attributes: [.font: font])) }
      if let lead = part.lead {
        result.append(NSAttributedString(string: "*\(lead)", attributes: [.font: font, .foregroundColor: accent]))
      }
      for piece in NoteReference.cut(part.body, chapter: key.chapter) {
        var attributes: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: UIColor(WSTokens.Color.ink2)]
        if let link = footnoteLink(piece) {
          attributes[.link] = link
          attributes[.foregroundColor] = accent
        }
        result.append(NSAttributedString(string: piece.text, attributes: attributes))
      }
    }
    result.addAttribute(
      .paragraphStyle,
      value: paragraph(font, leading: WSTokens.Role.subhead.lineHeight * (translation.rightToLeft ? WSTokens.naskhScale : 1), flush: true, rightToLeft: translation.rightToLeft, justified: false),
      range: NSRange(location: 0, length: result.length)
    )
    return result
  }

  /// How many words a document's runs hold, for the drop initial's rule.
  static func wordCount(_ runs: [DocRun]) -> Int {
    runs.reduce(0) { $0 + $1.text.split(separator: " ").count }
  }

  /// Whether a paragraph's opening letter drops two lines, as the site's `splitInitial` decides:
  /// the sura's first paragraph, 45 words or more, in a Latin, Greek or Cyrillic script.
  static func drops(_ verses: [Verse], in translation: Translation) -> Bool {
    let latin: Set<Translation> = [.english, .turkish, .french, .german, .spanish, .bahasa, .swedish, .russian]
    guard latin.contains(translation), let first = verses.first?.text(translation).first, first.isLetter else { return false }
    return verses.map { $0.text(translation).split(separator: " ").count }.reduce(0, +) >= 45
  }

  /// A press on the book's words: the verse pressed, whether on its number (or the initial that
  /// stands for it), and where, at the top of the line pressed.
  struct Press: Equatable {
    let verse: String
    let lead: Bool
    let point: CGPoint
  }
}

/// A paragraph set by TextKit at the width given, its height its own: the opening letter dropped
/// two lines beside it where `initial` is given, its first line in small caps where it `opens` a
/// section. One that is `loose` sets its lines ragged on a phone held upright, as the site's
/// Reading does below its narrow breakpoint: a line there holds too few words to justify, and
/// the gaps between them open into rivers. Its words can be selected, as any text can; a press
/// on them tells `press` which verse it fell on, or nil for none.
struct BookText: UIViewRepresentable {
  let text: NSAttributedString
  var initial: Character?
  var opens = false
  var loose = false
  var press: ((Book.Press?) -> Void)?
  /// The sura's pages, where this paragraph is one, so Listen can find the verse being read.
  var pages: BookPages?

  func makeUIView(context: Context) -> BookTextView {
    let view = BookTextView()
    pages?.add(view)
    return view
  }

  func updateUIView(_ view: BookTextView, context: Context) {
    view.press = press
    view.links.open = context.environment.openURL
    view.set(text, initial: initial, opens: opens, ragged: loose && context.environment.screenWidth == .narrow)
  }

  func sizeThatFits(_ proposal: ProposedViewSize, uiView: BookTextView, context: Context) -> CGSize? {
    let width = proposal.width ?? WSTokens.Screen.reading
    return CGSize(width: width, height: uiView.height(at: width))
  }
}

/// The text view under `BookText`, on TextKit 1, whose line fragments it reads to find a
/// paragraph's first line and the line a press fell on.
final class BookTextView: UITextView {
  var press: ((Book.Press?) -> Void)?
  private var source = NSAttributedString()
  private var initial: Character?
  private var opens = false
  private var ragged = false
  private let limits = HyphenLimits()
  /// The width the text was last set at; zero when it must be set again.
  private var setWidth: CGFloat = 0
  private let initialLabel = UILabel()
  private let pick = PickDelegate()
  /// Where a tap on a link goes: the screen's `openURL`, so a footnote's reference opens as it
  /// does in Verses.
  let links = LinkDelegate()

  init() {
    let storage = NSTextStorage()
    let layout = NSLayoutManager()
    let container = NSTextContainer(size: CGSize(width: 0, height: CGFloat.greatestFiniteMagnitude))
    container.widthTracksTextView = false
    container.lineFragmentPadding = 0
    storage.addLayoutManager(layout)
    layout.addTextContainer(container)
    super.init(frame: .zero, textContainer: container)
    layout.delegate = limits
    isEditable = false
    isSelectable = true
    isScrollEnabled = false
    backgroundColor = .clear
    textContainerInset = .zero
    // A link takes the accent as Verses' notes do, and no underline.
    linkTextAttributes = [.foregroundColor: UIColor(WSTokens.Color.accent)]
    delegate = links
    setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
    initialLabel.isHidden = true
    addSubview(initialLabel)
    let tap = UITapGestureRecognizer(target: self, action: #selector(tapped))
    tap.delegate = pick
    pick.view = self
    addGestureRecognizer(tap)
  }

  required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

  func set(_ text: NSAttributedString, initial: Character?, opens: Bool, ragged: Bool = false) {
    guard !text.isEqual(to: source) || initial != self.initial || opens != self.opens || ragged != self.ragged else { return }
    // The same words with only a verse's wash changed (recited, picked, landed on) cross-fade, so
    // the wash comes and goes softly rather than switching; new words are simply set.
    let washOnly = bounds.width > 0 && text.string == source.string && initial == self.initial && opens == self.opens && ragged == self.ragged
    source = text
    self.initial = initial
    self.opens = opens
    self.ragged = ragged
    setWidth = 0
    guard bounds.width > 0 else { return }
    if washOnly, !UIAccessibility.isReduceMotionEnabled {
      UIView.transition(with: self, duration: Self.washFade, options: [.transitionCrossDissolve, .allowUserInteraction]) {
        self.lay(at: self.bounds.width)
      }
    } else {
      lay(at: bounds.width)
    }
  }

  /// How long a verse's wash takes to come or go in the book.
  private static let washFade = WSTokens.Motion.turn

  func height(at width: CGFloat) -> CGFloat {
    if width != setWidth { lay(at: width) }
    layoutManager.ensureLayout(for: textContainer)
    let used = layoutManager.usedRect(for: textContainer).height
    return ceil(max(used, initialLabel.isHidden ? 0 : line * 1.9))
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    if bounds.width > 0, bounds.width != setWidth { lay(at: bounds.width) }
  }

  /// The role's leading, scaled.
  private var line: CGFloat { UIFontMetrics(forTextStyle: .body).scaledValue(for: WSTokens.Role.reading.lineHeight) }

  /// Sets the text at `width`: the initial and the room kept for it, then the first line in small
  /// caps, found by setting the paragraph's opening in them and reading where its first line ends.
  private func lay(at width: CGFloat) {
    setWidth = width
    textContainer.size = CGSize(width: width, height: .greatestFiniteMagnitude)
    textContainer.exclusionPaths = []
    initialLabel.isHidden = initial == nil
    if let initial {
      // The initial two lines deep, its box just short of them so the third line runs full.
      initialLabel.font = Book.text(WSTokens.Role.reading.lineHeight * 1.9)
      initialLabel.textColor = UIColor(WSTokens.Color.ink1)
      initialLabel.text = String(initial)
      initialLabel.sizeToFit()
      initialLabel.frame.origin = CGPoint(x: 0, y: -line * 0.12)
      textContainer.exclusionPaths = [UIBezierPath(rect: CGRect(x: 0, y: 0, width: initialLabel.frame.width + line * 0.12, height: line * 1.9))]
    }
    let text = ragged ? loosened(source) : source
    limits.text = text.string as NSString
    guard opens, text.length > 0 else {
      textStorage.setAttributedString(text)
      return
    }
    textStorage.setAttributedString(capped(text, upTo: text.length))
    layoutManager.ensureLayout(for: textContainer)
    var first = NSRange()
    layoutManager.lineFragmentRect(forGlyphAt: 0, effectiveRange: &first)
    let end = layoutManager.characterRange(forGlyphRange: first, actualGlyphRange: nil).upperBound
    textStorage.setAttributedString(capped(text, upTo: end))
  }

  /// The text with its lines ragged: each paragraph's style as it was, but for its alignment.
  private func loosened(_ text: NSAttributedString) -> NSAttributedString {
    let result = NSMutableAttributedString(attributedString: text)
    result.enumerateAttribute(.paragraphStyle, in: NSRange(location: 0, length: result.length)) { value, range, _ in
      guard let style = (value as? NSParagraphStyle)?.mutableCopy() as? NSMutableParagraphStyle else { return }
      style.alignment = .natural
      result.addAttribute(.paragraphStyle, value: style, range: range)
    }
    return result
  }

  /// The text with its words up to `end` in small caps; numbers and marks keep their own type.
  private func capped(_ text: NSAttributedString, upTo end: Int) -> NSAttributedString {
    let result = NSMutableAttributedString(attributedString: text)
    let body = Book.text()
    let caps = Book.text(smallCaps: true)
    result.enumerateAttribute(.font, in: NSRange(location: 0, length: end)) { value, range, _ in
      if (value as? UIFont)?.pointSize == body.pointSize { result.addAttribute(.font, value: caps, range: range) }
    }
    return result
  }

  /// The verse whose line stands at `y` in the window's coordinates, the nearest line where `y`
  /// falls above or below the text.
  func verse(atWindowY y: CGFloat) -> String? {
    guard textStorage.length > 0 else { return nil }
    let local = convert(CGPoint(x: 0, y: y), from: nil).y
    let point = CGPoint(x: bounds.width / 2, y: min(max(0, local), max(0, bounds.height - 1)))
    let glyph = layoutManager.glyphIndex(for: point, in: textContainer)
    var line = NSRange()
    layoutManager.lineFragmentRect(forGlyphAt: glyph, effectiveRange: &line)
    let index = min(layoutManager.characterIndexForGlyph(at: line.location), textStorage.length - 1)
    return textStorage.attribute(Book.verseKey, at: index, effectiveRange: nil) as? String
  }

  // MARK: Pressing a verse

  @objc private func tapped(_ recognizer: UITapGestureRecognizer) {
    let at = recognizer.location(in: self)
    // The initial stands for the first verse's number.
    if !initialLabel.isHidden, initialLabel.frame.contains(at),
      let verse = textStorage.attribute(Book.verseKey, at: 0, effectiveRange: nil) as? String {
      press?(Book.Press(verse: verse, lead: true, point: CGPoint(x: at.x, y: 0)))
      return
    }
    let glyph = layoutManager.glyphIndex(for: at, in: textContainer)
    let fragment = layoutManager.lineFragmentRect(forGlyphAt: glyph, effectiveRange: nil)
    let used = layoutManager.lineFragmentUsedRect(forGlyphAt: glyph, effectiveRange: nil)
    var index = layoutManager.characterIndexForGlyph(at: glyph)
    // A number is a small thing to press: the space before it, which belongs to no verse, is its
    // target too, as the site's number reaches over the spaces either side of it.
    if index + 1 < textStorage.length,
      textStorage.attribute(Book.verseKey, at: index, effectiveRange: nil) == nil,
      textStorage.attribute(Book.leadKey, at: index + 1, effectiveRange: nil) as? Bool == true {
      index += 1
    }
    guard used.insetBy(dx: 0, dy: -1).contains(at), index < textStorage.length,
      let verse = textStorage.attribute(Book.verseKey, at: index, effectiveRange: nil) as? String
    else {
      press?(nil)
      return
    }
    let lead = textStorage.attribute(Book.leadKey, at: index, effectiveRange: nil) as? Bool ?? false
    press?(Book.Press(verse: verse, lead: lead, point: CGPoint(x: at.x, y: fragment.minY)))
  }
}

/// Hyphenation held to the site's limits (`hyphenate-limit-chars: 8 3 3`): a word breaks only if
/// it has eight letters and leaves three on each line, so none is cut to a stub ("to-tally",
/// "absolute-ly"). It keeps the words it judges itself, given by the view as it sets them, so it
/// asks nothing of the layout manager while a line is being broken.
private final class HyphenLimits: NSObject, NSLayoutManagerDelegate {
  static let word = 8
  static let side = 3
  var text: NSString = ""

  func layoutManager(_ layoutManager: NSLayoutManager, shouldBreakLineByHyphenatingBeforeCharacterAt charIndex: Int) -> Bool {
    guard charIndex > 0, charIndex < text.length else { return true }
    var before = 0
    while charIndex - before > 0, Self.letter(text.character(at: charIndex - before - 1)) { before += 1 }
    var after = 0
    while charIndex + after < text.length, Self.letter(text.character(at: charIndex + after)) { after += 1 }
    return before >= Self.side && after >= Self.side && before + after >= Self.word
  }

  private static func letter(_ unit: unichar) -> Bool {
    Unicode.Scalar(unit).map(\.properties.isAlphabetic) ?? false
  }
}

/// The press's own rules, kept apart from the text view's recognizers: it runs beside them; a
/// press while words are selected only lets go of them; and the touch that stops a scroll is no
/// press, so a page halted by a finger does not open the verse under it.
@MainActor
private final class PickDelegate: NSObject, UIGestureRecognizerDelegate {
  weak var view: UITextView?

  func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
    guard let view, view.selectedRange.length == 0 else { return false }
    var ancestor = view.superview
    while let current = ancestor {
      if let scroll = current as? UIScrollView, scroll !== view, scroll.isDecelerating || scroll.isDragging { return false }
      ancestor = current.superview
    }
    return true
  }

  func gestureRecognizer(_ recognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
    true
  }
}

/// A link's tap in the book, sent through SwiftUI's `openURL` rather than to the system, so the
/// screen's `CitationLinks` opens a verse's sheet or a document; the app's own links keep no
/// long press menu, whose Open would hand them to the system.
@MainActor
final class LinkDelegate: NSObject, UITextViewDelegate {
  var open: OpenURLAction?

  func textView(_ textView: UITextView, primaryActionFor textItem: UITextItem, defaultAction: UIAction) -> UIAction? {
    guard case .link(let url) = textItem.content, let open else { return defaultAction }
    return UIAction { _ in open(url) }
  }

  func textView(_ textView: UITextView, menuConfigurationFor textItem: UITextItem, defaultMenu: UIMenu) -> UITextItem.MenuConfiguration? {
    if case .link(let url) = textItem.content, url.scheme == AiText.scheme { return nil }
    return UITextItem.MenuConfiguration(menu: defaultMenu)
  }
}

/// The paragraphs of a sura set in Reading, held weakly, so the reader can ask which verse stands
/// at the top of the screen: Listen recites from there, as it does from the row in view in Verses.
@MainActor
final class BookPages {
  private let views = NSHashTable<BookTextView>.weakObjects()

  func add(_ view: BookTextView) { views.add(view) }

  /// The verse on the first line read: the line just under the bar, or where no paragraph spans
  /// it (a heading, a gap), the first verse of the next paragraph down.
  func verseAtTop() -> String? {
    let shown = views.allObjects.filter { $0.window != nil }
    guard let window = shown.first?.window else { return nil }
    let line = window.safeAreaInsets.top + WSTokens.Space.hit + WSTokens.Space.md
    let framed = shown.map { ($0, $0.convert($0.bounds, to: nil)) }
    if let hit = framed.first(where: { $0.1.minY <= line && $0.1.maxY > line }) {
      return hit.0.verse(atWindowY: line)
    }
    guard let below = framed.filter({ $0.1.minY > line }).min(by: { $0.1.minY < $1.1.minY }) else { return nil }
    return below.0.verse(atWindowY: below.1.minY)
  }
}
