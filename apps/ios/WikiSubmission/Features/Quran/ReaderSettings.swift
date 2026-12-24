import Foundation
import Observation

/// The translations, as the site lists them (`TRANSLATIONS` in `packages/quran`): the column key,
/// a wire value the tables name, the label, the native name, and the direction.
enum Translation: String, CaseIterable, Identifiable, Codable {
  case english, turkish, french, german, spanish, bahasa, swedish, russian, persian, urdu, bengali, tamil
  var id: Self { self }

  var label: String {
    switch self {
    case .english: "English"
    case .turkish: "Turkish"
    case .french: "French"
    case .german: "German"
    case .spanish: "Spanish"
    case .bahasa: "Bahasa"
    case .swedish: "Swedish"
    case .russian: "Russian"
    case .persian: "Persian"
    case .urdu: "Urdu"
    case .bengali: "Bengali"
    case .tamil: "Tamil"
    }
  }

  var native: String {
    switch self {
    case .english: "English"
    case .turkish: "Türkçe"
    case .french: "Français"
    case .german: "Deutsch"
    case .spanish: "Español"
    case .bahasa: "Bahasa Indonesia"
    case .swedish: "Svenska"
    case .russian: "Русский"
    case .persian: "فارسی"
    case .urdu: "اردو"
    case .bengali: "বাংলা"
    case .tamil: "தமிழ்"
    }
  }

  var rightToLeft: Bool { Quotation.rightToLeft.contains(rawValue) }

  /// How much larger a right to left translation is set than its role: at one size Geeza Pro's
  /// letters stood well under the English and the Arabic around them.
  static let naskhScale: CGFloat = 1.35

  /// The script's language, so the text is shaped and read in it.
  var locale: Locale {
    let code = switch self {
    case .english: "en"
    case .turkish: "tr"
    case .french: "fr"
    case .german: "de"
    case .spanish: "es"
    case .bahasa: "id"
    case .swedish: "sv"
    case .russian: "ru"
    case .persian: "fa"
    case .urdu: "ur"
    case .bengali: "bn"
    case .tamil: "ta"
    }
    return Locale(identifier: code)
  }

  /// Its two letters, "EN", "FA", as a chip or a badge names the language in little room.
  var mark: String { String(locale.identifier.prefix(2)).uppercased() }

  /// The language the text is set in. Persian and Urdu are set as Arabic: tagged as themselves, the
  /// system sets them in its Nastaliq face, whose letters stand small on very tall lines beside
  /// every other language, where the site sets them in the system's Naskh, as the Arabic script's
  /// other texts are.
  var textLocale: Locale {
    rightToLeft ? Locale(identifier: "ar") : locale
  }
}

/// What Verses mode shows with the primary: beneath it the Arabic, its transliteration, or another
/// translation; and with the Arabic, its word by word (`words`), which sets the Arabic as its
/// words, each over its meaning, in place of the line, as the site's switch beneath Arabic does.
/// Kept as its id, "words", "arabic", "transliteration" or a translation's key.
enum Additional: Hashable, Codable, Identifiable {
  case words
  case arabic
  case transliteration
  case translation(Translation)
  var id: String {
    switch self {
    case .words: "words"
    case .arabic: "arabic"
    case .transliteration: "transliteration"
    case .translation(let t): t.rawValue
    }
  }

  /// Its symbol in the reader's menu.
  var symbol: String {
    switch self {
    case .words: "text.word.spacing"
    case .arabic: "character.textbox"
    case .transliteration: "character.phonetic"
    case .translation: "globe"
    }
  }

  /// As the gear and the Also show menu say it.
  var label: String {
    switch self {
    case .words: "Word by word"
    case .arabic: "Arabic"
    case .transliteration: "Transliteration"
    case .translation(let t): t.label
    }
  }

  init?(id: String) {
    if id == "words" {
      self = .words
    } else if id == "arabic" {
      self = .arabic
    } else if id == "transliteration" {
      self = .transliteration
    } else if let translation = Translation(rawValue: id) {
      self = .translation(translation)
    } else {
      return nil
    }
  }

  init(from decoder: Decoder) throws {
    let id = try decoder.singleValueContainer().decode(String.self)
    guard let language = Additional(id: id) else {
      throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "No language \(id)"))
    }
    self = language
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(id)
  }
}

/// How the Quran is read: verse by verse in cards, or as running prose. The site's third mode,
/// word by word, is here the Arabic set as its words in Verses (`Additional.words`), since it was
/// Verses with the words added.
enum ReadingMode: String, CaseIterable, Identifiable, Codable {
  case reading, verses
  var id: Self { self }

  var label: String {
    switch self {
    case .verses: "Verses"
    case .reading: "Reading"
    }
  }

  var symbol: String {
    switch self {
    case .reading: "book"
    case .verses: "list.number"
    }
  }
}

/// The reader's settings, the site's (`PARAMS` in `apps/web/lib/reader/params.ts`, the mode cookie,
/// the reciter and repeat it keeps in the browser), kept on this phone: the mode (Verses by
/// default), the primary language (English), the languages beneath it in Verses mode, in the
/// order chosen (the Arabic by default), what Reading sets beside each paragraph (nothing by
/// default), the reciter (the dashboard's default until one is chosen), and whether a sura
/// repeats at its end.
@MainActor @Observable
final class ReaderSettings {
  static let shared = ReaderSettings()

  var mode: ReadingMode { didSet { save() } }
  var primary: Translation {
    didSet {
      additional.removeAll { $0 == .translation(primary) }
      pairs.removeAll { $0 == .translation(primary) }
      save()
    }
  }
  var additional: [Additional] { didSet { save() } }
  /// What Reading sets beside each paragraph of the translation, the site's `with`: the Arabic,
  /// its transliteration, other translations. A set of its own, apart from what Verses shows with
  /// each verse, and empty unless chosen: the Arabic is on with every card, and one set for both
  /// would make every book a parallel text. Never the word by word, which is Verses' alone.
  var pairs: [Additional] { didSet { save() } }
  /// Reading in the original Arabic, as the site's Reading offers it first among the translations:
  /// the primary stays chosen beneath it, for Verses and for when it is turned back.
  var original: Bool { didSet { save() } }
  /// Who recites: the reciter chosen, or the dashboard's default, as last read, until one is.
  var reciter: String { chosenReciter ?? defaultReciter }
  private var chosenReciter: String? { didSet { save() } }
  private var defaultReciter: String { didSet { save() } }
  var repeats: Bool { didSet { save() } }
  /// With each verse in Verses and each paragraph in Reading: the subtitle that stands before it
  /// and its footnotes, shown and taken with it when it is copied or shared. Both on unless
  /// turned off.
  var subtitles: Bool { didSet { save() } }
  var footnotes: Bool { didSet { save() } }
  /// A verse's sheet opens on the verse word by word, as last chosen there (`VerseSheet`).
  var sheetWords: Bool { didSet { save() } }

  /// What is kept, read one field at a time, so a field this build cannot read takes its default
  /// and the rest stand. `defaults` is the revision of the defaults the settings were last kept
  /// under (`Self.defaults`).
  private struct Stored: Codable {
    var mode: ReadingMode?
    var primary: Translation?
    var additional: [Additional]
    var pairs: [Additional]
    var reciter: String?
    /// Whether that reciter was chosen, or stood as the default.
    var reciterChosen: Bool?
    var repeats: Bool?
    var original: Bool?
    var subtitles: Bool?
    var footnotes: Bool?
    var sheetWords: Bool?
    var defaults: Int?
    /// Kept by a build that still had Words as a mode: Verses with the words shown, here.
    var wordsMode = false

    enum CodingKeys: String, CodingKey {
      case mode, primary, additional, pairs, reciter, reciterChosen, repeats, original, subtitles, footnotes, sheetWords, defaults
    }

    init(mode: ReadingMode, primary: Translation, additional: [Additional], pairs: [Additional], reciter: String, reciterChosen: Bool, repeats: Bool, original: Bool, subtitles: Bool, footnotes: Bool, sheetWords: Bool, defaults: Int) {
      self.mode = mode
      self.primary = primary
      self.additional = additional
      self.pairs = pairs
      self.reciter = reciter
      self.reciterChosen = reciterChosen
      self.repeats = repeats
      self.original = original
      self.subtitles = subtitles
      self.footnotes = footnotes
      self.sheetWords = sheetWords
      self.defaults = defaults
    }

    init(from decoder: Decoder) throws {
      let c = try decoder.container(keyedBy: CodingKeys.self)
      let stored = try? c.decodeIfPresent(String.self, forKey: .mode)
      wordsMode = stored == "words"
      mode = wordsMode ? .verses : stored.flatMap(ReadingMode.init(rawValue:))
      primary = try? c.decodeIfPresent(Translation.self, forKey: .primary)
      // A language this build does not know is left out, not the list.
      additional = ((try? c.decodeIfPresent([String].self, forKey: .additional)) ?? []).compactMap(Additional.init(id:))
      pairs = ((try? c.decodeIfPresent([String].self, forKey: .pairs)) ?? []).compactMap(Additional.init(id:))
      reciter = try? c.decodeIfPresent(String.self, forKey: .reciter)
      reciterChosen = try? c.decodeIfPresent(Bool.self, forKey: .reciterChosen)
      repeats = try? c.decodeIfPresent(Bool.self, forKey: .repeats)
      original = try? c.decodeIfPresent(Bool.self, forKey: .original)
      subtitles = try? c.decodeIfPresent(Bool.self, forKey: .subtitles)
      footnotes = try? c.decodeIfPresent(Bool.self, forKey: .footnotes)
      sheetWords = try? c.decodeIfPresent(Bool.self, forKey: .sheetWords)
      defaults = try? c.decodeIfPresent(Int.self, forKey: .defaults)
    }
  }

  /// The revision of the defaults: 2 since 2026-10-23, Verses with the Arabic beneath. Settings kept
  /// under an earlier one were saved whole whenever anything changed, so the mode and the
  /// languages they hold were the old defaults as often as a choice: they take the new ones once,
  /// and every choice after is kept.
  private static let defaults = 2

  private static let key = Preferences.Key.readerSettings

  private init() {
    let stored = UserDefaults.standard.data(forKey: Self.key).flatMap { try? JSONDecoder().decode(Stored.self, from: $0) }
    let current = (stored?.defaults ?? 0) >= Self.defaults
    // Verses is the default, the verse on its card, with the Arabic beneath it; a mode or a
    // language chosen under these defaults is kept.
    mode = current ? stored?.mode ?? .verses : .verses
    primary = stored?.primary ?? .english
    var languages = stored?.additional ?? []
    if !current, !languages.contains(.arabic) { languages.insert(.arabic, at: 0) }
    if stored?.wordsMode == true, !languages.contains(.words) { languages.insert(.words, at: 0) }
    additional = Self.withArabic(languages)
    pairs = (stored?.pairs ?? []).filter { $0 != .words && $0 != .translation(stored?.primary ?? .english) }
    // Settings kept before the two were told apart hold the old default as often as a choice of
    // it, so that one is no choice; any other reciter was chosen.
    let kept = stored?.reciter ?? QuranAPI.defaultReciter
    let chosen = stored?.reciterChosen ?? (kept != QuranAPI.defaultReciter)
    chosenReciter = chosen ? kept : nil
    defaultReciter = chosen ? QuranAPI.defaultReciter : kept
    repeats = stored?.repeats ?? false
    original = stored?.original ?? false
    // Kept before these were offered, or never turned off: on.
    subtitles = stored?.subtitles ?? true
    footnotes = stored?.footnotes ?? true
    sheetWords = stored?.sheetWords ?? false
    // Saved once every setting is read: a change of defaults, or an old Words mode.
    if !current || stored?.wordsMode == true { save() }
  }

  private func save() {
    let stored = Stored(
      mode: mode, primary: primary, additional: additional, pairs: pairs, reciter: reciter, reciterChosen: chosenReciter != nil,
      repeats: repeats, original: original,
      subtitles: subtitles, footnotes: footnotes, sheetWords: sheetWords, defaults: Self.defaults
    )
    if let data = try? JSONEncoder().encode(stored) { UserDefaults.standard.set(data, forKey: Self.key) }
  }

  func toggle(_ language: Additional) {
    if let i = additional.firstIndex(of: language) { additional.remove(at: i) } else { additional.append(language) }
  }

  /// Sets a text beside Reading's paragraphs, or takes it away.
  func toggle(pair: Additional) {
    if let i = pairs.firstIndex(of: pair) { pairs.remove(at: i) } else { pairs.append(pair) }
  }

  /// Whether the mode read carries `language` with the translation: beneath each verse in
  /// Verses, beside each paragraph in Reading. One question for the menu and the sheet, whose
  /// switches are the same in both modes over two sets.
  func shows(_ language: Additional) -> Bool {
    (mode == .reading ? pairs : additional).contains(language)
  }

  /// Turns `language` on or off in the mode read.
  func toggleShown(_ language: Additional) {
    if mode == .reading { toggle(pair: language) } else { toggle(language) }
  }

  /// Takes the reciter picked in a menu, their language with them.
  func choose(_ reciter: Reciter) {
    chosenReciter = reciter.id
    showLanguage(of: reciter)
  }

  /// Takes the default the reciters name. A reciter chosen stands over it.
  func takeDefault(from reciters: [Reciter]) {
    guard let id = reciters.first(where: { $0.isDefault == true })?.id, id != defaultReciter else { return }
    defaultReciter = id
  }

  /// Turns on beneath the verses the language a voice recites in, where the reader does not show
  /// it already: a Persian reciter chosen brings the Persian in, an Arabic one the Arabic, so the
  /// words heard stand beside the reader's own. The reader's own language needs nothing.
  func showLanguage(of reciter: Reciter?) {
    guard let language = reciter?.language else { return }
    let wanted: Additional
    if language == "arabic" {
      wanted = .arabic
    } else if let translation = Translation(rawValue: language), translation != primary {
      wanted = .translation(translation)
    } else {
      return
    }
    if !additional.contains(wanted) { additional.append(wanted) }
  }

  /// The old app's reader switches, as `LegacyMigration` reads them: on, off, or never touched
  /// (nil), which leaves this app's default.
  struct EarlierChoices: Equatable {
    var words: Bool?
    var arabic: Bool?
    var transliteration: Bool?
    var isEmpty: Bool { words == nil && arabic == nil && transliteration == nil }
  }

  /// Takes the old app's choices over the defaults.
  func adopt(_ choices: EarlierChoices) {
    let languages = Self.withArabic(Self.applying(choices, to: additional))
    if languages != additional { additional = languages }
  }

  /// `languages` with the Arabic wherever its word by word is: the words are a way of setting the
  /// Arabic, so they come with it, the Arabic where the words stood if it was not there.
  nonisolated static func withArabic(_ languages: [Additional]) -> [Additional] {
    guard let at = languages.firstIndex(of: .words), !languages.contains(.arabic) else { return languages }
    var out = languages
    out.insert(.arabic, at: at)
    return out
  }

  /// `languages` with the old app's choices taken: a switch turned on adds what it showed, ahead
  /// of the translations in the order words, Arabic, transliteration; one turned off removes it;
  /// one never touched leaves it as it is. Pure, so it is tested without the phone's settings.
  nonisolated static func applying(_ choices: EarlierChoices, to languages: [Additional]) -> [Additional] {
    let order: [Additional] = [.words, .arabic, .transliteration]
    var languages = languages
    for (language, on) in zip(order, [choices.words, choices.arabic, choices.transliteration]) {
      guard let on else { continue }
      languages.removeAll { $0 == language }
      guard on, let rank = order.firstIndex(of: language) else { continue }
      // After those of the three that come before it, ahead of everything else.
      let at = languages.prefix { order.firstIndex(of: $0).map { $0 < rank } ?? false }.count
      languages.insert(language, at: at)
    }
    return languages
  }

  /// The translations a sura is read in: the primary, then the others beneath it in Verses mode
  /// or beside it in Reading.
  var translations: [Translation] { [primary] + besides }

  /// What Reading sets beside each paragraph, in the order it stands: the other translations as
  /// the menu lists them, then the Arabic and its transliteration, as the site's one column has
  /// them. Nothing in Verses, and nothing when Reading is in the original, which stands alone.
  var beside: [Additional] {
    guard mode == .reading, !original else { return [] }
    let others = Translation.allCases.filter { pairs.contains(.translation($0)) && $0 != primary }.map(Additional.translation)
    return others + [Additional.arabic, .transliteration].filter { pairs.contains($0) }
  }

  /// What Verses sets beneath each verse, in the order it stands, as the site's card has it: the
  /// other translations in the order chosen, then the Arabic (or its words) and its
  /// transliteration, so a language added later still reads before the Arabic.
  var beneath: [Additional] {
    let others = additional.filter { if case .translation = $0 { true } else { false } }
    return others + [Additional.words, .arabic, .transliteration].filter { additional.contains($0) }
  }

  /// The Arabic beneath each verse.
  var showsArabic: Bool { mode == .verses && additional.contains(.arabic) }
  /// The Arabic set as its words, each over its meaning, in place of its line.
  var showsWords: Bool { showsArabic && additional.contains(.words) }
  /// Reading's book in the original Arabic.
  var readsOriginal: Bool { mode == .reading && original }

  /// The other translations shown with the one read: beneath each verse in Verses, beside each
  /// paragraph in Reading.
  private var besides: [Translation] {
    (mode == .verses ? additional : beside).compactMap { if case .translation(let t) = $0 { t } else { nil } }
  }

  /// The languages as the Quran's front names them on its button, in little room: the one read (the
  /// Arabic, read in the original), then those beside it, "EN · FA", as the site's front names
  /// them (`LanguagesButton`). The plain words ("English and 2 more") outgrew a phone's row.
  var languagesMark: String {
    ([readsOriginal ? "AR" : primary.mark] + besides.map(\.mark)).joined(separator: " · ")
  }

  /// The same, said whole: "English and Persian".
  var languagesLabel: String {
    ([readsOriginal ? String(localized: "Arabic") : primary.label] + besides.map(\.label)).formatted(.list(type: .and))
  }
}

/// The suras read on this phone, the latest first, each at the verse last in view when the reader
/// left it, as the reader keeps its place (`keepPlace`): what the Quran's front holds up as
/// Recently read and the sura list opens with, so a sura read lately is a tap away rather than a
/// scroll through the book. One entry a sura, eight at most, in UserDefaults.
enum RecentReads {
  static let key = Preferences.Key.recentReads
  static let most = 8

  static var all: [VerseKey] {
    (UserDefaults.standard.stringArray(forKey: key) ?? []).compactMap(VerseKey.init)
  }

  /// The sura of `place` to the head of the list, at that verse.
  static func add(_ place: VerseKey) {
    var list = all.filter { $0.chapter != place.chapter }
    list.insert(place, at: 0)
    UserDefaults.standard.set(list.prefix(most).map(\.description), forKey: key)
  }

  static func clear() { UserDefaults.standard.removeObject(forKey: key) }
}
