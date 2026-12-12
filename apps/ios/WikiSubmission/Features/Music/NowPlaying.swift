import AVKit
import SwiftUI
import WSTokens

/// What plays, as Apple Music's Now Playing holds it (docs/Rules/ios.md): the whole sheet takes the
/// colors of what plays (a track's cover, blurred and deepened, or a recitation's sura tone), so
/// it reads as the thing itself rather than a page. The artwork stands large and eases back while
/// paused; beneath it the title and what it belongs to beside the heart (a track) and a menu; a
/// slim scrubber that thickens under the finger; the transport as bare glyphs; and a row of
/// quiet controls at the foot: for a track, Lyrics, AirPlay and Playing next, which take the
/// artwork's place while open, with shuffle and repeat above the queue (a track with lyrics opens
/// on them, until the listener turns them off on any track); for a recitation, its
/// Verses, the sura's words lit verse by verse as the recitation moves where a song's lyrics
/// stand, which it opens on, then who recites, AirPlay, Repeat the sura and Open in reader; for
/// a Library recording, its transcript lit line by line in the same place (`TranscriptView`),
/// AirPlay and Open in Library, with fifteen-second skips in the transport, and for a video its
/// picture at the top under the grabber (`VideoStage`).
struct NowPlaying: View {
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var panel: Panel?
  /// A video shown over everything with the system's controls (`FullScreenVideo`).
  @State private var fullScreen = false
  /// The words of what plays, lit as it goes: a Library recording's transcript, or a recitation's
  /// verses in the reader's translation, read as it starts (`TranscriptView`).
  @State private var cues: [TranscriptCue] = []
  /// The kind of thing the words were opened on by themselves (a recording, a recitation), so
  /// closing them keeps them closed as it plays on, and another kind opens on its own.
  @State private var opened: String?
  /// The listener turned a track's lyrics off: they stay off, on every track, until turned on.
  @AppStorage(Preferences.Key.lyricsOff) private var lyricsOff = false
  private let settings = ReaderSettings.shared
  private let catalog = Catalog.shared
  private let store = LocalStore.shared

  /// What takes the artwork's place: a track's lyrics, or what plays next.
  enum Panel { case lyrics, queue }

  var body: some View {
    ZStack {
      if let item = player.current {
        VStack(spacing: WSTokens.Space.lg) {
          grabber
          // A video stands at the top under the grabber, as a phone's video player sets it, and
          // stays there with the transcript open beneath it.
          if item.video { stage(item) }
          if let panel {
            if !item.video { compactHeading(item) }
            if panel == .lyrics, item.work != nil {
              TranscriptView(
                cues: cues, current: TranscriptCue.current(in: cues, at: player.elapsed),
                hint: { String(localized: "Plays from \(Self.clock($0.start))") }
              ) { player.seek(to: $0.start) }
              .transition(.opacity)
            } else if panel == .lyrics, let key = item.verse {
              TranscriptView(
                cues: cues, current: cues.firstIndex(where: { $0.position == key.verse }),
                hint: { $0.position == 0 ? String(localized: "Recites from the Basmalah") : String(localized: "Recites from verse \($0.position)") }
              ) { recite($0, of: key.chapter) }
              .transition(.opacity)
            } else {
              ScrollView {
                Group {
                  switch panel {
                  case .lyrics: lyrics(item)
                  case .queue: queue
                  }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
              }
              .scrollIndicators(.hidden)
              .mask(LinearGradient(stops: [.init(color: .black, location: 0.9), .init(color: .clear, location: 1)], startPoint: .top, endPoint: .bottom))
              .transition(.opacity)
            }
          } else {
            Spacer(minLength: 0)
            if !item.video {
              stage(item)
              Spacer(minLength: 0)
            }
            heading(item)
          }
          // A video's picture follows the finger along the scrubber, as a phone's video does.
          Scrubber(
            elapsed: player.elapsed, duration: player.duration,
            scrub: item.video ? { (place: Double) in player.scrub(to: place) } : nil
          ) { player.seek(to: $0) }
          transport(item)
          footer(item)
        }
        .padding(.horizontal, WSTokens.Space.lg)
        .padding(.bottom, WSTokens.Space.md)
        .frame(maxWidth: WSTokens.Screen.sheet)
        .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.page), value: panel)
      } else {
        Text("Nothing is playing.")
          .role(WSTokens.Role.body)
          .foregroundStyle(WSTokens.Color.ink2)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    // Behind the content rather than beside it: a cover filling the screen's height is wider than
    // the screen (a sura's is 3:4), and as a sibling it widened the sheet's layout past its edges.
    .background { ambience }
    // The sheet is always dark, as the artwork's own colors are deepened behind it, so its inks
    // read white in both appearances.
    .environment(\.colorScheme, .dark)
    .presentationDetents([.large])
    .presentationDragIndicator(.hidden)
    .presentationBackground(.black)
    // Over the whole screen there is no sheet to put away, so the escape gesture lowers it.
    .accessibilityAction(.escape) { dismiss() }
    .fullScreenCover(isPresented: $fullScreen) { FullScreenVideo().environment(player) }
    .task { await catalog.loadReciters() }
    .task(id: words) {
      cues = []
      guard let item = player.current else { return }
      if let work = item.workID {
        cues = (try? await LibraryAPI.transcript(work: work)) ?? []
      } else if let key = item.verse {
        cues = await Self.verses(of: key.chapter, in: settings.primary, recited: recitedLanguage)
      }
      // A recording opens on its transcript and a recitation on its verses, the way to follow
      // them; closed, they stay closed as it plays on, through the next sura too.
      if !cues.isEmpty, panel == nil, opened != kind {
        opened = kind
        panel = .lyrics
      }
    }
    // A song after a recitation, a recitation after a recording: the panel opened for one kind of
    // thing closes for the next. Within a kind it stays, as lyrics stay open from song to song.
    .onChange(of: kind) {
      panel = nil
      settle()
    }
    // Each track rests where its words put it; the first as the sheet opens.
    .onChange(of: player.current?.id, initial: true) { settle() }
    // A track kept from the last launch can be here before the catalog that knows its lyrics.
    .onChange(of: Music.shared.tracks.value?.count) { settle() }
  }

  /// What a track shows with nothing chosen: its lyrics where it has them and they were not
  /// turned off, else its artwork.
  private var rest: Panel? {
    guard kind == "track", let item = player.current else { return nil }
    return !lyricsOff && Music.shared.track(item.id)?.hasLyrics == true ? .lyrics : nil
  }

  /// Puts a track at its rest, the queue left open if it is. Without animation: it happens as
  /// the sheet opens and as a track changes, where the stage should stand, not move.
  private func settle() {
    guard kind == "track", panel != .queue, panel != rest else { return }
    var still = Transaction()
    still.disablesAnimations = true
    withTransaction(still) { panel = rest }
  }

  /// What kind of thing plays: a recitation, a recording, a song.
  private var kind: String? {
    player.current.map { $0.verse != nil ? "verse" : $0.work != nil ? "work" : "track" }
  }

  /// Whose words are shown: a recording's, a sura's in the reader's translation and the language
  /// it is recited in. A verse stepped to within the sura reads nothing again.
  private var words: String? {
    guard let item = player.current else { return nil }
    if let key = item.verse { return "sura:\(key.chapter):\(settings.primary.rawValue):\(recitedLanguage ?? "")" }
    if let work = item.workID { return "work:\(work)" }
    return "track:\(item.id)"
  }

  /// The language the chosen reciter recites in, where the reader does not already read it as
  /// its own: "arabic", or a translation's key. Nil for the reader's own language.
  private var recitedLanguage: String? {
    guard let language = catalog.reciter(settings.reciter)?.language,
      language != settings.primary.rawValue
    else { return nil }
    return language
  }

  /// A sura's verses as cues, the Basmalah first where it opens with one, each at its number, and
  /// beneath each its line in the language recited (`recited`): the Arabic, or a translation.
  private static func verses(of chapter: Int, in translation: Translation, recited: String?) async -> [TranscriptCue] {
    let second = recited.flatMap(Translation.init(rawValue:))
    guard let text = try? await QuranAPI.sura(chapter, in: [translation] + (second.map { [$0] } ?? [])) else { return [] }
    return text.verses.map { verse in
      let line: String? = recited == "arabic" ? verse.arabic : second.map { verse.plain($0) }
      return TranscriptCue(
        position: verse.verseNumber, body: verse.plain(translation), start: Double(verse.verseNumber),
        recited: line?.isEmpty == false ? line : nil, recitedArabic: recited == "arabic",
        bodyTranslation: translation, recitedTranslation: second
      )
    }
  }

  /// Plays from a verse tapped in the words: the verse in the queue, or the sura again from it.
  private func recite(_ cue: TranscriptCue, of chapter: Int) {
    if let i = player.queue.firstIndex(where: { $0.verse == VerseKey(chapter: chapter, verse: cue.position) }) {
      player.jump(to: i)
    } else {
      Recitation.play(chapter, from: cue.position, on: player)
    }
  }

  // MARK: The colors of what plays

  /// The cover, blurred far past its shapes and deepened, so only its colors are left; a
  /// recitation's sura tone, or a track without a cover, as a wash from its corner.
  @ViewBuilder
  private var ambience: some View {
    let tone = player.current?.verse.map { ChapterTile.tone($0.chapter) } ?? WSTokens.Color.tileIndigo
    ZStack {
      LinearGradient(colors: [tone, tone.opacity(0.55), .black], startPoint: .topLeading, endPoint: .bottom)
      if let artwork = player.current?.artwork {
        RemoteImage(url: artwork, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.page))) { phase in
          if let image = phase.image {
            image.resizable().scaledToFill()
              .scaleEffect(1.6)
              .blur(radius: 70, opaque: true)
              .transition(.opacity)
          }
        }
      }
      Color.black.opacity(0.32)
    }
    // Drawn once into one picture: the blur is too wide to draw again on every frame of the
    // sheet's way in and out, which then dragged behind the finger.
    .drawingGroup(opaque: true)
    .ignoresSafeArea()
    .accessibilityHidden(true)
  }

  /// The handle at the top that says the player lowers, and lowers it on a tap.
  private var grabber: some View {
    Button { dismiss() } label: {
      Capsule()
        .fill(WSTokens.Color.ink3)
        .frame(width: WSTokens.Space.lg + WSTokens.Space.sm, height: WSTokens.Space.xs * 0.8)
        .padding(.top, WSTokens.Space.sm)
        .frame(maxWidth: .infinity)
        .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel("Close the player")
  }

  // MARK: The stage

  /// The artwork, large, easing back a little while paused, as Apple Music's does: a verse on its
  /// sura's cover, or its tile with the verse's key as its figure where the sura has none; a track
  /// on its cover.
  @ViewBuilder
  private func stage(_ item: Player.Item) -> some View {
    if item.video {
      // A video's picture holds its size: it is the thing playing, not a cover that eases back.
      // It runs out past most of the sheet's margin, so a picture made for a television stands
      // large, keeping a small one so its rounded corners read.
      VideoStage(fullScreen: $fullScreen)
        .padding(.horizontal, WSTokens.Space.sm - WSTokens.Space.lg)
    } else {
      artwork(item)
    }
  }

  private func artwork(_ item: Player.Item) -> some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    return Group {
      if item.artwork == nil, let key = item.verse, let chapter = catalog.chapter(key.chapter) {
        GeometryTile(tone: ChapterTile.tone(key.chapter), flip: true) {
          VStack(alignment: .leading, spacing: 0) {
            Text(chapter.title)
              .role(WSTokens.Role.title)
              .lineLimit(2)
              .minimumScaleFactor(0.7)
            Spacer(minLength: WSTokens.Space.xs)
            Text(key.description)
              .role(WSTokens.Role.numeral)
              .monospacedDigit()
              .frame(maxWidth: .infinity, alignment: .trailing)
          }
        }
        .aspectRatio(1, contentMode: .fit)
      } else {
        let tone = item.verse.map { ChapterTile.tone($0.chapter) } ?? WSTokens.Color.tileIndigo
        Color.clear
          .aspectRatio(1, contentMode: .fit)
          .background {
            // Without a picture the tone takes its pixels, as a track's artwork does.
            if item.artwork == nil { TileField(tone: tone, seed: item.id) } else { tone }
          }
          .overlay {
            RemoteImage(url: item.artwork, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
              if let image = phase.image { image.resizable().scaledToFill().transition(.opacity) }
            }
          }
          .overlay {
            // Without a picture, a note on the tone, as a row's artwork shows.
            if item.artwork == nil {
              Image(systemName: "music.note")
                .font(.system(size: WSTokens.Space.hitLg, weight: .semibold))
                .foregroundStyle(WSTokens.Color.accentInk)
            }
          }
          .clipShape(shape)
      }
    }
    .scaleEffect(player.isPlaying || reduceMotion ? 1 : 0.86)
    .animation(WSTokens.Motion.Spring.release, value: player.isPlaying)
    .accessibilityHidden(true)
  }

  /// The title over what it belongs to, the heart beside it for a track, and the menu.
  private func heading(_ item: Player.Item) -> some View {
    HStack(alignment: .center, spacing: WSTokens.Space.sm) {
      VStack(alignment: .leading, spacing: 2) {
        Text(item.title)
          .role(WSTokens.Role.heading, weight: .semibold)
          .foregroundStyle(WSTokens.Color.ink1)
        Text(subtitle(item))
          .role(WSTokens.Role.body)
          .foregroundStyle(WSTokens.Color.ink2)
      }
      .lineLimit(1)
      .frame(maxWidth: .infinity, alignment: .leading)
      .accessibilityElement(children: .combine)
      // The heart for a track alone: a recitation or a Library recording is no one's favorite.
      if Music.shared.track(item.id) != nil { heart(item) }
      if item.verse != nil || Music.shared.track(item.id) != nil { menu(item) }
    }
  }

  /// While lyrics or the queue are open: the artwork small beside the title, as the stage
  /// steps aside for them.
  private func compactHeading(_ item: Player.Item) -> some View {
    HStack(spacing: WSTokens.Space.md) {
      // A verse of a sura without a cover keeps its waveform on the sura's tone, as the bar does.
      if item.artwork == nil, let verse = item.verse {
        Waveform(playing: player.isPlaying, size: WSTokens.Space.hitLg, tone: ChapterTile.tone(verse.chapter))
      } else {
        Artwork(url: item.artwork, size: WSTokens.Space.hitLg, seed: item.id)
      }
      VStack(alignment: .leading, spacing: 2) {
        Text(item.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        Text(subtitle(item)).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
      }
      .lineLimit(1)
      .frame(maxWidth: .infinity, alignment: .leading)
      // The heart for a track alone: a recitation or a Library recording is no one's favorite.
      if Music.shared.track(item.id) != nil { heart(item) }
      if item.verse != nil || Music.shared.track(item.id) != nil { menu(item) }
    }
  }

  private func subtitle(_ item: Player.Item) -> String {
    item.verse.flatMap { catalog.chapter($0.chapter)?.title } ?? item.subtitle
  }

  private func heart(_ item: Player.Item) -> some View {
    let on = store.contents.favoriteTracks.contains(item.id)
    return Button {
      Favorites.set(item.id, on: !on, signedIn: session.user != nil)
    } label: {
      Image(systemName: on ? "heart.fill" : "heart")
        .contentTransition(.symbolEffect(.replace))
        .symbolEffect(.bounce, value: on)
        .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
    }
    .buttonStyle(.plain)
    .foregroundStyle(WSTokens.Color.ink1)
    .accessibilityLabel(on ? "Remove \(item.title) from favorites" : "Add \(item.title) to favorites")
  }

  /// What else there is to do with what plays: its artist, its page shared, the reader. The mini
  /// player's close ends it, so the menu has no Stop of its own.
  private func menu(_ item: Player.Item) -> some View {
    Menu {
      if let key = item.verse {
        Button("Open in reader", systemImage: "book") { openReader(key) }
        ShareLink(item: AppConfig.siteURL.appending(path: "quran/\(key.chapter)").appending(queryItems: [.init(name: "verse", value: "\(key.verse)")]))
      } else if let track = Music.shared.track(item.id) {
        ForEach(track.artists) { artist in
          Button("Go to \(artist.name)", systemImage: "music.mic") {
            dismiss()
            router.open(.artist(artist.slug))
          }
        }
        ShareLink(item: track.siteURL, subject: Text("\(track.title) by \(track.credit)"))
      }
    } label: {
      Image(systemName: "ellipsis")
        .font(.body.weight(.semibold))
        .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
        .background(WSTokens.Color.fill, in: Circle())
    }
    .foregroundStyle(WSTokens.Color.ink1)
    .accessibilityLabel("More")
  }

  // MARK: Transport

  /// Back, play or pause, forward, bare and large, as the player's own glyphs stand.
  /// Back, play or pause, and on: a list steps between its items, a recording skips fifteen
  /// seconds within itself, as Podcasts does.
  private func transport(_ item: Player.Item) -> some View {
    HStack {
      Spacer()
      if item.work != nil {
        glyph("gobackward.15", size: .title, label: "Back 15 seconds") { player.skip(by: -Player.skip) }
      } else {
        glyph("backward.fill", size: .title, label: item.verse == nil ? "Previous" : "The verse before", action: player.back)
      }
      Spacer()
      if player.loading {
        // Loading where the pause will stand; a tap still stops it.
        Button(action: player.toggle) {
          ProgressView().controlSize(.large)
            .frame(width: WSTokens.Space.hitLg, height: WSTokens.Space.hitLg)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressGlyph())
        .accessibilityLabel("Loading. Pause")
      } else {
        glyph(player.isPlaying ? "pause.fill" : "play.fill", size: .system(size: WSTokens.Space.xl), label: player.isPlaying ? "Pause" : "Play", action: player.toggle)
      }
      Spacer()
      if item.work != nil {
        glyph("goforward.15", size: .title, label: "Forward 15 seconds") { player.skip(by: Player.skip) }
      } else {
        glyph("forward.fill", size: .title, label: item.verse == nil ? "Next" : "The verse after", action: player.forward)
      }
      Spacer()
    }
  }

  private func glyph(_ symbol: String, size: Font, label: LocalizedStringKey, action: @escaping () -> Void) -> some View {
    Button(action: action) {
      Image(systemName: symbol)
        .font(size)
        .contentTransition(.symbolEffect(.replace))
        .frame(width: WSTokens.Space.hitLg, height: WSTokens.Space.hitLg)
        .contentShape(Rectangle())
    }
    .buttonStyle(PressGlyph())
    .foregroundStyle(WSTokens.Color.ink1)
    .accessibilityLabel(label)
  }

  // MARK: The foot

  /// The quiet controls at the foot, each a glyph that is lit while on.
  @ViewBuilder
  private func footer(_ item: Player.Item) -> some View {
    HStack {
      if let key = item.verse {
        // The sura's verses take the place a song's lyrics take, lit verse by verse.
        footGlyph("quote.bubble", on: panel == .lyrics, label: "Verses") { toggle(.lyrics) }
          .disabled(cues.isEmpty)
        Spacer()
        reciterMenu(key)
        Spacer()
        AirPlayButton().frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
        Spacer()
        footGlyph("repeat", on: settings.repeats, label: settings.repeats ? "Repeating the sura" : "Repeat the sura") { settings.repeats.toggle() }
        Spacer()
        footGlyph("book", on: false, label: "Open in reader") { openReader(key) }
      } else if let work = item.work {
        // A recording's transcript takes the place a song's lyrics take, lit line by line.
        footGlyph("quote.bubble", on: panel == .lyrics, label: "Transcript") { toggle(.lyrics) }
          .disabled(cues.isEmpty)
        Spacer()
        AirPlayButton().frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
        Spacer()
        footGlyph("books.vertical", on: false, label: "Open in Library") {
          dismiss()
          router.open(.work(work))
        }
      } else {
        let track = Music.shared.track(item.id)
        footGlyph("quote.bubble", on: panel == .lyrics, label: "Lyrics") { toggle(.lyrics) }
          .disabled(!(track?.hasLyrics ?? false))
        Spacer()
        AirPlayButton().frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
        Spacer()
        footGlyph("list.bullet", on: panel == .queue, label: "Playing next") { toggle(.queue) }
      }
    }
    .padding(.horizontal, WSTokens.Space.md)
  }

  private func footGlyph(_ symbol: String, on: Bool, label: LocalizedStringKey, action: @escaping () -> Void) -> some View {
    Button(action: action) {
      Image(systemName: symbol)
        .font(.body.weight(.semibold))
        .foregroundStyle(on ? WSTokens.Color.page : WSTokens.Color.ink2)
        .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
        .background(on ? WSTokens.Color.ink1 : .clear, in: RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous))
    }
    .buttonStyle(.plain)
    .accessibilityLabel(label)
    .accessibilityAddTraits(on ? .isSelected : [])
  }

  /// Opens a panel or closes it. A track's lyrics opened or closed by hand is the listener's
  /// choice for every track; the queue closed goes back to where the track rests.
  private func toggle(_ next: Panel) {
    if kind == "track", next == .lyrics { lyricsOff = panel == .lyrics }
    panel = panel == next ? (next == .queue ? rest : nil) : next
  }

  /// Who recites, chosen from the voices grouped by language, the language's letters boxed as
  /// the site's `dock-mark`.
  private func reciterMenu(_ key: VerseKey) -> some View {
    @Bindable var settings = settings
    return Menu {
      ReciterChoices(selection: $settings.reciter, reciters: catalog.reciters)
    } label: {
      HStack(spacing: WSTokens.Space.xs) {
        if let reciter = catalog.reciter(settings.reciter) {
          LanguageMark(language: reciter.language)
          Text(reciter.shown).role(WSTokens.Role.labelSm).lineLimit(1)
        } else {
          Image(systemName: "person.wave.2").font(.body.weight(.semibold))
        }
      }
      .foregroundStyle(WSTokens.Color.ink2)
      .frame(minHeight: WSTokens.Space.hit)
    }
    .disabled(catalog.reciters.isEmpty)
    .onChange(of: settings.reciter) {
      settings.showLanguage(of: catalog.reciter(settings.reciter))
      restart(key)
    }
    .accessibilityLabel("Reciter")
  }

  // MARK: Lyrics and the queue

  private func lyrics(_ item: Player.Item) -> some View {
    Text(Music.shared.track(item.id)?.lyrics ?? "")
      .role(WSTokens.Role.title)
      .foregroundStyle(WSTokens.Color.ink1)
      .textSelection(.enabled)
      .padding(.vertical, WSTokens.Space.md)
  }

  /// Shuffle and repeat as the list's own switches, then the tracks after this one; a press plays
  /// from there.
  private var queue: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      HStack(spacing: WSTokens.Space.sm) {
        Text("Playing next").role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        Spacer(minLength: 0)
        Button { player.setShuffle(!player.shuffle) } label: { Image(systemName: "shuffle") }
          .chip(selected: player.shuffle)
          .accessibilityLabel(player.shuffle ? "Shuffle on" : "Shuffle off")
        Button(action: player.cycleRepeat) {
          Image(systemName: player.repeats == .one ? "repeat.1" : "repeat")
        }
        .chip(selected: player.repeats != .off)
        .accessibilityLabel(player.repeats == .off ? "Repeat off" : player.repeats == .all ? "Repeating the list" : "Repeating this track")
      }
      let next = player.playingNext
      if next.isEmpty {
        Text(player.repeats == .all ? "The list starts again after this track." : "Nothing after this track.")
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink2)
      }
      VStack(spacing: 0) {
        ForEach(Array(next.enumerated()), id: \.element.id) { offset, item in
          Button { player.jump(to: player.index + 1 + offset) } label: {
            HStack(spacing: WSTokens.Space.md) {
              Artwork(url: item.artwork, size: WSTokens.Space.hit, seed: item.id)
              VStack(alignment: .leading, spacing: 0) {
                Text(item.title).role(WSTokens.Role.labelSm).foregroundStyle(WSTokens.Color.ink1)
                Text(item.subtitle).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink2)
              }
              .lineLimit(1)
              Spacer(minLength: 0)
            }
            .padding(.vertical, WSTokens.Space.xs)
            .contentShape(Rectangle())
          }
          .buttonStyle(.plain)
        }
      }
    }
    .padding(.vertical, WSTokens.Space.sm)
  }

  // MARK: Helpers

  private func openReader(_ key: VerseKey) {
    dismiss()
    router.open(.sura(key.chapter, verse: key.verse))
  }

  /// "AR", "EN": the language's two letters, as the site's `languageMark`.
  static func languageMark(_ language: String) -> String {
    language == "arabic" ? "AR" : Translation(rawValue: language)?.mark ?? String(language.prefix(2)).uppercased()
  }

  static func languageLabel(_ language: String) -> String {
    language == "arabic" ? "Arabic" : Translation(rawValue: language)?.label ?? language.capitalized
  }

  /// A new voice restarts the verse being recited, as the site's does.
  private func restart(_ key: VerseKey) {
    Recitation.play(key.chapter, from: key.verse, on: player)
  }

  /// "m:ss", or "h:mm:ss" past an hour, as the site's `clock`.
  static func clock(_ seconds: Double) -> String {
    let total = Int(seconds.rounded(.down))
    let h = total / 3600, m = (total % 3600) / 60, s = total % 60
    return h > 0 ? String(format: "%d:%02d:%02d", h, m, s) : String(format: "%d:%02d", m, s)
  }
}

/// The position as Apple Music draws it: a slim track that thickens under the finger, the part
/// played in the first ink; a drag shows where it will land, and lands when let go. The times
/// either side beneath.
private struct Scrubber: View {
  let elapsed: Double
  let duration: Double
  /// Told of the place under the finger as it moves, where the picture follows it (a video).
  var scrub: ((Double) -> Void)?
  let seek: (Double) -> Void
  @State private var held: Double?

  var body: some View {
    let shown = held ?? elapsed
    let total = max(1, duration)
    VStack(spacing: WSTokens.Space.xs) {
      GeometryReader { place in
        let width = place.size.width
        ZStack(alignment: .leading) {
          Capsule().fill(WSTokens.Color.fill2)
          Capsule().fill(held == nil ? WSTokens.Color.ink2 : WSTokens.Color.ink1)
            .frame(width: width * min(1, max(0, shown / total)))
        }
        .frame(height: held == nil ? WSTokens.Space.xs : WSTokens.Space.sm)
        .frame(maxHeight: .infinity)
        .contentShape(Rectangle())
        .gesture(
          DragGesture(minimumDistance: 0)
            .onChanged { value in
              guard duration > 0 else { return }
              let place = min(total, max(0, value.location.x / width * total))
              held = place
              scrub?(place)
            }
            .onEnded { _ in
              if let held { seek(held) }
              held = nil
            }
        )
        .animation(WSTokens.Motion.Spring.light, value: held == nil)
      }
      .frame(height: WSTokens.Space.lg)
      HStack {
        Text(NowPlaying.clock(shown))
        Spacer()
        Text("-" + NowPlaying.clock(max(0, duration - shown)))
      }
      .role(WSTokens.Role.caption)
      .monospacedDigit()
      .foregroundStyle(held == nil ? WSTokens.Color.ink3 : WSTokens.Color.ink1)
    }
    .accessibilityElement()
    .accessibilityLabel("Position")
    .accessibilityValue("\(NowPlaying.clock(shown)) of \(NowPlaying.clock(duration))")
    .accessibilityAdjustableAction { direction in
      switch direction {
      case .increment: seek(min(total, elapsed + 10))
      case .decrement: seek(max(0, elapsed - 10))
      @unknown default: break
      }
    }
  }
}

/// A bare glyph that dips a little while pressed, as the player's transport does.
private struct PressGlyph: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .scaleEffect(configuration.isPressed ? 0.88 : 1)
      .opacity(configuration.isPressed ? WSTokens.Motion.pressOpacity : 1)
      .animation(WSTokens.Motion.Spring.press, value: configuration.isPressed)
  }
}

/// The system's AirPlay control, which lists the places the sound can go.
private struct AirPlayButton: UIViewRepresentable {
  func makeUIView(context: Context) -> AVRoutePickerView {
    let view = AVRoutePickerView()
    view.tintColor = UIColor(WSTokens.Color.ink2)
    view.activeTintColor = UIColor(WSTokens.Color.ink1)
    view.prioritizesVideoDevices = false
    return view
  }

  func updateUIView(_ view: AVRoutePickerView, context: Context) {}
}

#Preview { NowPlaying().previewEnvironment() }

/// The voices in a menu, each language a section of its own under its name ("English", "Arabic"),
/// in the order the catalog keeps, the chosen voice checked. Each voice is a toggle in its
/// language's section: an inline picker there makes a section of its own, which drops the name.
/// A voice still being recorded carries a compact "In progress" pill on its line, `TagPill` drawn
/// as the item's image, since a menu sets only text and an image; VoiceOver hears "Tina, in
/// progress".
struct ReciterChoices: View {
  @Binding var selection: String
  let reciters: [Reciter]
  @Environment(\.colorScheme) private var scheme
  @Environment(\.displayScale) private var scale

  var body: some View {
    let pill = inProgressPill
    ForEach(languages, id: \.self) { language in
      Section(NowPlaying.languageLabel(language)) {
        ForEach(reciters.filter { $0.language == language }) { r in
          Toggle(isOn: Binding(get: { selection == r.id }, set: { if $0 { selection = r.id } })) {
            if r.isInProgress, let pill {
              Label {
                Text(r.shown)
              } icon: {
                Image(uiImage: pill).renderingMode(.original)
              }
              .accessibilityLabel("\(r.shown), in progress")
            } else {
              Text(r.isInProgress ? "\(r.shown), in progress" : r.shown)
            }
          }
        }
      }
    }
  }

  /// The pill as a picture in the menu's appearance, drawn once for every voice that needs it.
  @MainActor private var inProgressPill: UIImage? {
    guard reciters.contains(where: \.isInProgress) else { return nil }
    let renderer = ImageRenderer(content: TagPill(tag: "In progress").environment(\.colorScheme, scheme))
    renderer.scale = scale
    return renderer.uiImage
  }

  private var languages: [String] {
    var seen: [String] = []
    for r in reciters where !seen.contains(r.language) { seen.append(r.language) }
    return seen
  }
}

/// A reciter's language as its two letters in a hairline box ("AR", "EN"), beside the reciter's
/// name wherever a recitation is named: the player's reciter menu and the bar above the tabs.
struct LanguageMark: View {
  let language: String

  var body: some View {
    Text(NowPlaying.languageMark(language))
      .font(.system(size: WSTokens.Role.caption.size, weight: .semibold, design: .monospaced))
      .padding(.horizontal, WSTokens.Space.xs * 0.5)
      .overlay(RoundedRectangle(cornerRadius: WSTokens.Radius.control * 0.4).strokeBorder(WSTokens.Color.ink3, lineWidth: WSTokens.hairline))
      .accessibilityLabel(NowPlaying.languageLabel(language))
  }
}
