import SwiftUI
import WSTokens

/// A verse's text with its footnote marks drawn as the site draws them: each "±" a raised "*" in
/// the accent.
func markedText(_ text: String) -> AttributedString {
  var result = AttributedString()
  for (index, part) in text.split(separator: Marks.mark, omittingEmptySubsequences: false).enumerated() {
    if index > 0 {
      // Small and raised within the line's own height, so a line that holds a mark stands as far
      // from its neighbors as any other.
      var star = AttributedString("*")
      star.foregroundColor = WSTokens.Color.accent
      star.font = .system(size: WSTokens.Role.verse.size * 0.6)
      star.baselineOffset = WSTokens.Role.verse.size * 0.3
      result += star
    }
    result += AttributedString(String(part))
  }
  return result
}

/// A verse's footnote as its paragraphs, each with the key it opens on where it opens a note of
/// its own: the first always, under the verse's key, and each after it that begins on a verse's
/// key, as a verse with two notes keeps them in one footnote ("2:3 When God uses..." after a
/// blank line). `body` is the rest of the paragraph after its key.
func footnoteParagraphs(_ key: VerseKey, _ note: String) -> [(lead: String?, body: String)] {
  note.components(separatedBy: "\n").enumerated().map { index, line in
    if index == 0 { return ("\(key)", " \(line)") }
    guard let opens = line.range(of: #"^\d{1,3}:\d{1,3}\b"#, options: .regularExpression) else { return (nil, line) }
    return (String(line[opens]), String(line[opens.upperBound...]))
  }
}

/// A footnote as the site sets it: the mark and the key it opens on in the accent ("*2:4"), and
/// again before each further note it holds; what it refers to, the verses, appendices and the
/// introduction however the note names them (`NoteReference`), as links the screen follows
/// (`CitationLinks`), a verse named by its number alone in the note's own sura.
func footnoteText(_ key: VerseKey, _ note: String) -> AttributedString {
  var out = AttributedString()
  for (index, part) in footnoteParagraphs(key, note).enumerated() {
    if index > 0 { out += AttributedString("\n") }
    if let lead = part.lead {
      var opening = AttributedString("*\(lead)")
      opening.foregroundColor = WSTokens.Color.accent
      out += opening
    }
    for piece in NoteReference.cut(part.body, chapter: key.chapter) {
      var run = AttributedString(piece.text)
      if let link = footnoteLink(piece) {
        run.link = link
        // A link takes the tint, not the text's ink; set here too for a Text tinted otherwise.
        run.foregroundColor = WSTokens.Color.accent
      }
      out += run
    }
  }
  return out
}

/// Where a footnote's reference leads, as a citation's link carries it (`AiText.scheme`).
func footnoteLink(_ piece: NoteReference) -> URL? {
  switch piece {
  case .text: nil
  case .verse(let chapter, let verse, _): URL(string: "\(AiText.scheme)://quran/\(chapter)/\(verse)")
  case .appendix(let number, _): URL(string: "\(AiText.scheme)://quran/appendices/\(number)")
  case .introduction: URL(string: "\(AiText.scheme)://quran/introduction")
  }
}

/// A footnote as plain words, as Copy takes it: the asterisk wherever the book sets one.
func footnotePlain(_ key: VerseKey, _ note: String) -> String {
  footnoteParagraphs(key, note).map { ($0.lead.map { "*\($0)" } ?? "") + $0.body }.joined(separator: "\n")
}

/// Text with the given words marked wherever they stand, whatever their case, in the accent on its
/// wash, as the site's `Highlight` marks them: a root's glosses in its verses' translation.
func highlighted(_ text: AttributedString, _ words: [String]) -> AttributedString {
  var out = text
  let plain = String(out.characters)
  for word in words where !word.isEmpty {
    var from = plain.startIndex
    while let found = plain.range(of: word, options: .caseInsensitive, range: from..<plain.endIndex) {
      if let range = Range(NSRange(found, in: plain), in: out) {
        out[range].foregroundColor = WSTokens.Color.accent
        out[range].backgroundColor = WSTokens.Color.accentWash
      }
      from = found.upperBound
    }
  }
  return out
}

/// A word's gloss as words to find in the English: its bracketed helpers dropped, since "(of)" is
/// the translator's and not the verse's, and its sentence's punctuation; the phrase, and the
/// phrase without a joining word before it ("And they said" as "they said"). Short words are left
/// out, as they would mark too much.
func glossTerms(_ gloss: String?) -> [String] {
  guard let gloss else { return [] }
  let phrase = gloss
    .replacingOccurrences(of: #"[(\[][^)\]]*[)\]]"#, with: " ", options: .regularExpression)
    .split(whereSeparator: \.isWhitespace).joined(separator: " ")
    .trimmingCharacters(in: CharacterSet(charactersIn: ",.;:!?- "))
  var terms = [phrase]
  if let joined = phrase.firstMatch(of: /^(?i:and|so|then|but|or)\s+(.+)$/) { terms.append(String(joined.1)) }
  return terms.filter { $0.count > 2 }
}

/// A section's subtitle above its verse, centered in the accent, as the site sets it in Verses
/// and Words.
struct SubtitleLine: View {
  let text: String
  var body: some View {
    Text(text)
      .translationFace(ReaderSettings.shared.primary, role: WSTokens.Role.subhead, weight: .medium)
      .foregroundStyle(WSTokens.Color.accent)
      .multilineTextAlignment(.center)
      .spoken(ReaderSettings.shared.primary)
      .frame(maxWidth: .infinity)
      .padding(.top, WSTokens.Space.md)
      .accessibilityAddTraits(.isHeader)
  }
}

/// A verse as text on the page, for Verses (docs/Rules/ios.md, Text is the object): its number
/// small on a row of its own over the text, opening its sheet; the primary text with its marks,
/// across the card; the languages
/// beneath, the other translations before the Arabic (`beneath`), the Arabic a line, or with word by word its words (`WordsRow`);
/// every block a `gap` from the next; its footnotes beneath the card, on the page. The verse recited or acted on takes the wash. A tap on the text offers its actions
/// (`tap`), the card washed from the moment the finger lands; without one the text is selectable.
/// The row's menu is its caller's.
struct VerseRow: View {
  let verse: Verse
  var words: [WordRow.Word] = []
  let footnotes: [String]
  let live: Bool
  let picked: Bool
  let about: () -> Void
  var tap: (() -> Void)?
  /// While verses are being chosen, whether this one is: a mark at the end of its key's row, and a
  /// tap anywhere on the card (`tap`) chooses it rather than reaching the words within.
  var chosen: Bool?
  /// A verse in a root's sheet (`RootSheet`), as the site's root study draws one: word by word
  /// whatever the reader's settings, the root's words washed (`marked`, by place), then the first
  /// language with the root's glosses marked (`highlight`), and nothing else.
  var study = false
  var marked: Set<Int> = []
  var highlight: [String] = []
  /// The key and the primary translation alone, whatever else the settings turn on: no other
  /// languages, Arabic, transliteration or footnotes, for verses set side by side to compare.
  var compact = false
  /// The verse's words over its translation whatever the reader's settings, in the Arabic line's
  /// place, as a verse's sheet sets them; the verse as it reads until the words come.
  var byWord = false
  /// One phrase of the translation to mark, where an answer points at part of the verse.
  var phrase: String?
  /// False leaves the key out where something else names the verse, as a verse's sheet's bar
  /// does.
  var keyed = true
  /// A finger on the text, washing the card before the tap is told from a scroll.
  @State private var pressing = false
  /// The gloss of the word whose glance is open, marked in the English beneath.
  @State private var glanced: String?
  private let settings = ReaderSettings.shared
  /// The one space between a card's blocks: the key and the words, the words and the text, the
  /// text and each language beneath it, and the card and each footnote under it.
  private static let gap = WSTokens.Space.sm

  var body: some View {
    // The card, then its footnotes beneath it on the page, as the book sets a note under its
    // verse rather than within it: a step under the card, so the note reads as its verse's and
    // the verse ends where the note does.
    VStack(alignment: .leading, spacing: Self.gap) {
      card
      if !study, !compact, !footnotes.isEmpty {
        VStack(alignment: .leading, spacing: Self.gap) {
          ForEach(footnotes, id: \.self) { note in
            Text(footnoteText(verse.key, note))
              .translationFace(settings.primary, role: WSTokens.Role.caption)
              .italic(!settings.primary.rightToLeft)
              .foregroundStyle(WSTokens.Color.ink2)
              // A reference in the accent, as the site's links in a note.
              .linkInk()
              .directed(settings.primary)
              .fixedSize(horizontal: false, vertical: true)
              .frame(maxWidth: .infinity, alignment: .leading)
              .textSelection(.enabled)
          }
        }
        // In line with the verse's key, at the card's own inset.
        .padding(.horizontal, WSTokens.Space.md)
      }
    }
  }

  /// The verse on its card of glass: its key, its text and the languages beneath.
  private var card: some View {
    // The verse's key ("2:33") heads the card on a row of its own, a step larger than a caption,
    // as the card's own mark, and the words and the text beneath take the card's whole width, as
    // the site's card sets them. A column for the key beside the text took a fifth of a phone's
    // card from every line.
    VStack(alignment: .leading, spacing: Self.gap) {
      if keyed { head }
      content
    }
    .environment(\.layoutDirection, .leftToRight)
    // A card of glass, as an empty state stands on, tinted with the wash while the verse is
    // recited, picked or landed on.
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    // The whole card answers a tap: its padding and the room beside the key open the verse as
    // the text does; the key and the text keep their own buttons where they stand.
    .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .onTapGesture { (tap ?? about)() }
    .glassSurface(tint: live || picked || pressing ? WSTokens.Color.accentWash : nil)
    // The wash takes the timing of whatever changed it (a tap's quick one, a landing's slow fade),
    // never a quick one of its own that would cut a slow fade short.
  }

  /// The key's row: the key at its leading end and, while verses are being chosen, this one's
  /// mark at its trailing end, as a search result's card sets its own (`HitRow`). The mark lies
  /// over the row and lends it no height, so a card stands as tall while choosing as before and
  /// the page holds still as choosing begins.
  private var head: some View {
    key
      .frame(maxWidth: .infinity, alignment: .leading)
      .overlay(alignment: .trailing) {
        if let chosen { SelectionMark(chosen: chosen) }
      }
  }

  /// The key, which opens the verse's sheet.
  private var key: some View {
    Button(action: about) {
      Text(verse.key.description)
        .role(WSTokens.Role.subhead, weight: .semibold)
        .monospacedDigit()
        .foregroundStyle(live || picked ? WSTokens.Color.accent : WSTokens.Color.ink3)
        .lineLimit(1)
        .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel(chosen == nil ? "About verse \(verse.key.description)" : "Verse \(verse.key.description)")
    .accessibilityAddTraits(chosen == true ? .isSelected : [])
  }

  /// The text, a button where a tap does something. A gesture on selectable text waited for the
  /// selection's own gestures to give up before it fired, so the wash came a few hundred
  /// milliseconds after the tap; a button's press is known as the finger lands.
  /// With word by word, the words are their own buttons within it (`WordsRow`).
  private var content: some View {
    VStack(alignment: .leading, spacing: Self.gap) {
      if let tap {
        Button(action: tap) { text(selectable: false) }
          .buttonStyle(Pressing(pressing: $pressing))
      } else {
        text(selectable: true)
      }
    }
  }

  /// The text with its marks and the languages beneath; in a root's sheet, the words over the text
  /// alone.
  @ViewBuilder
  private func text(selectable: Bool) -> some View {
    if study {
      VStack(alignment: .leading, spacing: Self.gap) {
        if !words.isEmpty { WordsRow(words: words, key: verse.key, marked: marked) { glanced = $0 } }
        Text(highlighted(markedText(verse.text(settings.primary)), highlight + glossTerms(glanced)))
          .translationFace(settings.primary, role: WSTokens.Role.verse)
          .foregroundStyle(WSTokens.Color.ink1)
          .directed(settings.primary)
          .fixedSize(horizontal: false, vertical: true)
          .selectable(selectable)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    } else {
      reading(selectable: selectable)
    }
  }

  /// The text as the reader sets it: its marks and the languages beneath; the footnotes stand
  /// under the card.
  private func reading(selectable: Bool) -> some View {
    VStack(alignment: .leading, spacing: Self.gap) {
      if byWord, !words.isEmpty { WordsRow(words: words, key: verse.key) { glanced = $0 } }
      // Every line its full height, never cut short with an ellipsis, whatever width the card was
      // first measured at.
      Text(VersePhrase.marking(phrase, in: highlighted(markedText(verse.text(settings.primary)), highlight + glossTerms(glanced))))
        .translationFace(settings.primary, role: WSTokens.Role.verse)
        .foregroundStyle(WSTokens.Color.ink1)
        .directed(settings.primary)
        .fixedSize(horizontal: false, vertical: true)
        .selectable(selectable)
      ForEach(compact ? [] : settings.beneath) { language in
        switch language {
        case .words:
          // Set in the Arabic's place (`.arabic`).
          EmptyView()
        case .arabic:
          // With word by word, the Arabic scaled up to its words, each over its meaning; else
          // the Arabic as a line, and so too until the words come.
          if byWord, !words.isEmpty {
            EmptyView()
          } else if settings.showsWords, !words.isEmpty {
            WordsRow(words: words, key: verse.key) { glanced = $0 }.allowsHitTesting(chosen == nil)
          } else {
            ArabicText(verse.arabic, selectable: selectable)
          }
        case .transliteration:
          // As another language beneath the verse is set, but light, as a reading aid to the
          // Arabic rather than a text of its own; left out where the verse was read without it.
          if !verse.transliterated.isEmpty {
            Text(verse.transliterated)
              .role(WSTokens.Role.verse, weight: .light)
              .foregroundStyle(WSTokens.Color.ink2)
              .fixedSize(horizontal: false, vertical: true)
              .selectable(selectable)
          }
        case .translation(let t):
          // A language not read for this verse (a sheet reads the primary alone) is left out.
          if !verse.text(t).isEmpty {
            Text(Marks.plain(verse.text(t)))
              .translationFace(t, role: WSTokens.Role.verse)
              .foregroundStyle(WSTokens.Color.ink2)
              .directed(t)
              .fixedSize(horizontal: false, vertical: true)
          }
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(Rectangle())
  }
}

/// Whether a verse, or a result, is among those chosen, as the system's lists mark a row while
/// selecting: the filled check in the accent, or the empty ring.
struct SelectionMark: View {
  let chosen: Bool

  var body: some View {
    Image(systemName: chosen ? "checkmark.circle.fill" : "circle")
      .font(.title3)
      .foregroundStyle(chosen ? WSTokens.Color.accent : WSTokens.Color.ink3)
      .contentTransition(.symbolEffect(.replace))
      .accessibilityHidden(true)
  }
}

/// A verse's text as a button: no look of its own, the press told to the card, which washes at
/// once and, where a scroll takes the finger instead, lets go on the quick fade.
private struct Pressing: ButtonStyle {
  @Binding var pressing: Bool

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .onChange(of: configuration.isPressed) { _, pressed in
        if pressed {
          pressing = true
        } else {
          withAnimation(.easeOut(duration: WSTokens.Motion.fast)) { pressing = false }
        }
      }
  }
}

/// Arabic scripture, every line against the right edge: set right to left, where leading is the
/// right, so a line that wraps starts where the first did.
struct ArabicText: View {
  let text: String
  let selectable: Bool
  @ScaledMetric(relativeTo: .title2) private var size = WSTokens.Role.arabic.size
  init(_ text: String, selectable: Bool = true) {
    self.text = text
    self.selectable = selectable
  }

  /// What the Quran face keeps above its letters and marks, in ems, taken off the block's top
  /// (`WSTokens.quranUnusedAscent`, which Quran Study sets its Arabic by too).
  static let unusedAscent = WSTokens.quranUnusedAscent

  var body: some View {
    Text(text)
      .role(WSTokens.Role.arabic)
      .foregroundStyle(WSTokens.Color.ink1)
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      .environment(\.layoutDirection, .rightToLeft)
      .selectable(selectable)
      .padding(.top, -size * Self.unusedAscent)
  }
}

/// Selectable text without the system's Writing Tools over it (iOS 18), which have no place on
/// scripture and fall over in a context menu of ours.
struct PlainSelection: ViewModifier {
  func body(content: Content) -> some View {
    if #available(iOS 18, *) { content.writingToolsBehavior(.disabled) } else { content }
  }
}

extension View {
  /// Selectable text without Writing Tools, where it is not a button's label: a selection's
  /// gestures under a press held the press back.
  @ViewBuilder
  func selectable(_ on: Bool) -> some View {
    if on { textSelection(.enabled).modifier(PlainSelection()) } else { self }
  }

  /// A translation's text in its role, the right to left ones in Amiri, the Quran face's family.
  /// Left to the language tag, Persian and Urdu fell to a Nastaliq face, slanted, with letters
  /// standing small on tall and uneven lines; a named face is the same on every line.
  func translationFace(_ translation: Translation, role: WSTokens.TextRole, weight: Font.Weight? = nil) -> some View {
    modifier(TranslationFace(translation: translation, role: role, weight: weight))
  }

  /// The book's small voice in small caps, spaced, for a line centered on the page (`Book.small`).
  /// Persian and Urdu take their own face unspaced, since a space let in between their letters
  /// parts the ones that join.
  func bookSmall(capitals: Bool = false, tracking: CGFloat, in translation: Translation) -> some View {
    font(Font(Book.small(caps: true, capitals: capitals, in: translation)))
      .tracking(translation.rightToLeft ? 0 : WSTokens.Role.subhead.size * tracking)
      .modifier(NaskhLine(points: translation.rightToLeft ? BookFace.naskhLine(WSTokens.Role.subhead) : nil))
      .spoken(translation)
  }

  /// Text in its translation's direction and language, wherever it stands: its stops fall at its
  /// own end, and a screen reader says it in its language.
  func spoken(_ translation: Translation) -> some View {
    environment(\.layoutDirection, translation.rightToLeft ? .rightToLeft : .leftToRight)
      .environment(\.locale, translation.textLocale)
  }

  /// Sets text in its translation's direction and language, every line against its reading edge:
  /// the column's width is taken inside the direction, as the Arabic's is (`ArabicText`), so a
  /// right to left text starts at the right edge whatever its first character. Taken outside it,
  /// in the card's left to right, the text stood only as wide as its longest line at the left, and
  /// a verse whose longest line fell short of the column (one opening with a quote, as 27:30 and
  /// 27:31 in Farsi) started that much in from the Arabic's edge.
  func directed(_ translation: Translation) -> some View {
    self
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      .spoken(translation)
  }
}

/// See `translationFace`: the role's own style for a left to right language, and for a right to
/// left one Amiri, a step over the role's size (`WSTokens.naskhScale`) on the role's line, both
/// scaled with Dynamic Type.
struct TranslationFace: ViewModifier {
  let translation: Translation
  let role: WSTokens.TextRole
  let weight: Font.Weight?
  @ScaledMetric private var size: CGFloat
  @ScaledMetric private var line: CGFloat

  init(translation: Translation, role: WSTokens.TextRole, weight: Font.Weight? = nil) {
    self.translation = translation
    self.role = role
    self.weight = weight
    _size = ScaledMetric(wrappedValue: role.size * WSTokens.naskhScale, relativeTo: role.textStyle)
    _line = ScaledMetric(wrappedValue: role.lineHeight * WSTokens.naskhScale, relativeTo: role.textStyle)
  }

  func body(content: Content) -> some View {
    if translation.rightToLeft {
      // Fixed, since the size is scaled already.
      content.font(.custom(WSTokens.naskhFace, fixedSize: size)).modifier(NaskhLine(points: line))
    } else {
      content.role(role, weight: weight)
    }
  }
}

/// A verse's words, read right to left as the Arabic runs: each word's Arabic, its transliteration
/// and its gloss, as the site's Words mode sets them (`WordRow`). A word tapped shows its root at a
/// glance, and Details there opens the root's own sheet (`RootSheet`).
struct WordsRow: View {
  let words: [WordRow.Word]
  /// The verse the words are, for the root's sheet to name the word it was opened from.
  var key: VerseKey?
  /// Words washed, by place: in a root's sheet, the words that use the root.
  var marked: Set<Int> = []
  /// Told the gloss of the word whose glance opens, and nil as it closes, so the verse can mark it
  /// in its English.
  var onGlance: (String?) -> Void = { _ in }
  @State private var glance: WordRow.Word?
  /// The word whose root's sheet is open, and the one asked for while its glance is still going:
  /// a sheet raised before the popover has gone is refused.
  @State private var studying: WordRow.Word?
  @State private var asked: WordRow.Word?
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  /// The narrowest a column may be, and the gap between columns.
  private static let narrowest = WSTokens.Space.hit + WSTokens.Space.lg
  private static let gap = WSTokens.Space.sm
  /// The Arabic a step under the reading role's, so a verse's words sit compactly.
  private static var arabic: Font {
    .custom(WSTokens.quranFace, size: WSTokens.Role.arabic.size * 0.8, relativeTo: .title3)
  }
  /// That size as Dynamic Type scales it, for the room above its letters (`ArabicText.unusedAscent`).
  @ScaledMetric(relativeTo: .title3) private var arabicSize = WSTokens.Role.arabic.size * 0.8

  var body: some View {
    // A regular grid, filled right to left as the verse reads: every row's columns stand where the
    // row above's do, so the edges line up without stretching the gaps, each word and its
    // gloss against its cell's right edge, the gloss wrapping rather than cut; the last row fills
    // from the right.
    WordColumns(narrowest: Self.narrowest, gap: Self.gap, lineSpacing: WSTokens.Space.sm) {
      ForEach(words) { word in
        Button { glance = word } label: {
          // Each word set against its cell's right edge (the leading edge, right to left), its
          // transliteration and gloss beneath it on the same edge, so a row reads from the right.
          VStack(alignment: .leading, spacing: 0) {
            Text(word.arabic)
              .font(Self.arabic)
              .foregroundStyle(WSTokens.Color.ink1)
              .lineLimit(1)
              .minimumScaleFactor(0.6)
              .padding(.top, -arabicSize * ArabicText.unusedAscent)
            Text(word.transliterated)
              .role(WSTokens.Role.caption)
              .foregroundStyle(WSTokens.Color.ink3)
              .lineLimit(1)
              .minimumScaleFactor(0.8)
            if let gloss = word.gloss {
              Text(gloss)
                .role(WSTokens.Role.caption)
                .foregroundStyle(WSTokens.Color.ink2)
                .multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
            }
          }
          .frame(maxWidth: .infinity, alignment: .topLeading)
          // A word the sheet is about, or the one glanced at, stands on the wash, as the site's.
          .background {
            if marked.contains(word.index) || glance == word {
              RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous)
                .fill(WSTokens.Color.accentWash)
                .padding(-WSTokens.Space.xs / 2)
            }
          }
          .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .popover(isPresented: Binding(get: { glance == word }, set: { if !$0 { glance = nil } })) {
          RootGlance(word: word) {
            asked = word
            glance = nil
          }
          .presentationCompactAdaptation(.popover)
          // The sheet rises once the glance has gone.
          .onDisappear {
            guard let next = asked else { return }
            asked = nil
            studying = next
          }
        }
      }
    }
    .environment(\.layoutDirection, .rightToLeft)
    .frame(maxWidth: .infinity)
    .onChange(of: glance) { _, word in onGlance(word?.gloss) }
    .sheet(item: $studying) { word in
      if let root = word.root {
        NavigationStack { RootSheet(root: root, word: word, key: key) }
          .environment(player).environment(router).environment(session)
          .environment(\.layoutDirection, .leftToRight)
          .presentationDetents([.large])
      }
    }
  }
}

/// A verse's words in equal columns, as many as fit the width offered at the narrowest a column
/// may be and never fewer than two, each line as tall as its tallest word, in the layout
/// direction. Its height comes from the width it is offered alone, in one pass with every word
/// measured: the reader's lazy column places a verse's card by the height it first gives, and a
/// grid that built its words only as they came into view, with a count of columns it learned after
/// its first layout, changed that height above the row at the top of the screen as the reader
/// scrolled up, where the scroll holds its place, so the page would not move up.
private struct WordColumns: Layout {
  let narrowest: CGFloat
  let gap: CGFloat
  let lineSpacing: CGFloat

  /// The columns and the width of each, at the width offered.
  private func columns(in width: CGFloat) -> (count: Int, width: CGFloat) {
    let count = max(2, Int((width + gap) / (narrowest + gap)))
    return (count, max(0, (width - gap * CGFloat(count - 1)) / CGFloat(count)))
  }

  /// Each line's height: its tallest word, every word offered a column's width.
  private func lines(_ subviews: Subviews, count: Int, column: CGFloat) -> [CGFloat] {
    stride(from: 0, to: subviews.count, by: count).map { start in
      subviews[start..<min(start + count, subviews.count)]
        .map { $0.sizeThatFits(ProposedViewSize(width: column, height: nil)).height }
        .max() ?? 0
    }
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    // Offered no width, four columns at their narrowest, as a phone's verse card holds.
    let width = proposal.width.flatMap { $0.isFinite ? $0 : nil } ?? (narrowest * 4 + gap * 3)
    let (count, column) = columns(in: width)
    let heights = lines(subviews, count: count, column: column)
    return CGSize(width: width, height: heights.reduce(0, +) + lineSpacing * CGFloat(max(0, heights.count - 1)))
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    let (count, column) = columns(in: bounds.width)
    let heights = lines(subviews, count: count, column: column)
    var y = bounds.minY
    for (line, height) in heights.enumerated() {
      for place in 0..<count {
        let index = line * count + place
        guard index < subviews.count else { break }
        subviews[index].place(
          at: CGPoint(x: bounds.minX + CGFloat(place) * (column + gap), y: y),
          proposal: ProposedViewSize(width: column, height: nil)
        )
      }
      y += height + lineSpacing
    }
  }
}

/// A word's root, on a tap: the root's letters and its gist, and Details for the root's own sheet;
/// or that it has none.
private struct RootGlance: View {
  let word: WordRow.Word
  let details: () -> Void

  var body: some View {
    // Centered, the root's letters over their gist, as the word stands over its gloss.
    VStack(alignment: .center, spacing: WSTokens.Space.xs) {
      if let root = word.root {
        Text(root.map(String.init).joined(separator: " "))
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
          .environment(\.layoutDirection, .rightToLeft)
        if let gist = word.gist {
          Text(gist).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2).multilineTextAlignment(.center)
        }
        Button("Details", action: details)
          .glassAction(size: .small)
          .padding(.top, WSTokens.Space.xs)
          .accessibilityHint("Every verse that uses this root")
      } else {
        Text("No root").role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
      }
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: 280) // tokens-allow: a glance is a few words wide
  }
}
