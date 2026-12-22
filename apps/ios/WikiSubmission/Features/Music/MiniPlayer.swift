import SwiftUI
import WSTokens

/// What plays, above the tab bar: its artwork and title, which open the player, then play or
/// pause and close at the trailing end, as Music's bar holds them. A recitation, which has no
/// artwork, shows a waveform in its place, as Apple Music's bar does for what has none, and its
/// reciter with the language's two letters, as the player names them; its reciter menu stands
/// before play, so the voice changes without opening the player. The system draws the glass
/// on iOS 26; before it the root lays it on floating glass. Given the root's namespace, the whole
/// bar is where Now Playing grows out from and shrinks back to on iOS 18 and later (`zoom`).
struct MiniPlayer: View {
  /// The root's namespace, which Now Playing's zoom shares, so the sheet grows out of the bar.
  var zoom: Namespace.ID? = nil
  @Environment(Player.self) private var player
  private let catalog = Catalog.shared
  private let settings = ReaderSettings.shared

  /// What Now Playing zooms from: the bar.
  static let zoomSource = "now-playing"

  var body: some View {
    if let item = player.current {
      HStack(spacing: WSTokens.Space.sm) {
        // The words open the player, as Music's bar does; what plays shows its artwork small (a
        // verse its sura's cover), or a verse of a sura without one its tone, moving with it.
        Button { player.showsNowPlaying = true } label: {
          HStack(spacing: WSTokens.Space.sm) {
            Group {
              if item.artwork == nil, let verse = item.verse {
                Waveform(playing: player.isPlaying, size: WSTokens.Space.hitSm, tone: ChapterTile.tone(verse.chapter))
              } else {
                Artwork(url: item.artwork, size: WSTokens.Space.hitSm, seed: item.id)
              }
            }
            .overlay { PlayRing() }
            VStack(alignment: .leading, spacing: 0) {
              Text(item.title).role(WSTokens.Role.labelSm).foregroundStyle(WSTokens.Color.ink1)
              HStack(spacing: WSTokens.Space.xs) {
                if item.verse != nil, let reciter = catalog.reciter(settings.reciter) {
                  LanguageMark(language: reciter.language).foregroundStyle(WSTokens.Color.ink3)
                }
                Text(item.subtitle).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
              }
            }
            .lineLimit(1)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .contentShape(Rectangle())
        }
        .accessibilityLabel("\(item.title), \(item.subtitle). Open the player")
        if item.verse != nil { reciterMenu }
        Button(action: player.toggle) {
          Group {
            // Fetching the file or seeking into it: loading, not a clock standing at 0:00.
            if player.loading {
              ProgressView()
            } else {
              Image(systemName: player.isPlaying ? "pause.fill" : "play.fill")
                .contentTransition(.symbolEffect(.replace))
            }
          }
          .frame(width: WSTokens.Space.hitSm, height: WSTokens.Space.hitSm)
        }
        .accessibilityLabel(player.isPlaying ? "Pause" : "Play")
        Button(action: player.stop) {
          Image(systemName: "xmark")
            .frame(width: WSTokens.Space.hitSm, height: WSTokens.Space.hitSm)
        }
        .accessibilityLabel("Close")
      }
      .buttonStyle(.plain)
      .foregroundStyle(WSTokens.Color.ink1)
      .padding(.horizontal, WSTokens.Space.sm)
      .padding(.vertical, WSTokens.Space.xs)
      .modifier(ZoomSource(namespace: zoom))
    }
  }

  /// The voices as Now Playing's menu lists them, behind the glyph alone, since the bar has no
  /// room for a name. A voice chosen here restarts the verse being recited in it, as there; set
  /// through the binding rather than watched, so only the menu used restarts it.
  private var reciterMenu: some View {
    let selection = Binding(
      get: { settings.reciter },
      set: { id in
        guard id != settings.reciter else { return }
        settings.reciter = id
        settings.showLanguage(of: catalog.reciter(id))
        // The verse reached when the choice lands, since the menu stays open while it moves on.
        if let key = player.current?.verse {
          Recitation.play(key.chapter, from: key.verse, on: player)
        }
      }
    )
    return Menu {
      ReciterChoices(selection: selection, reciters: catalog.reciters)
    } label: {
      Image(systemName: "person.wave.2")
        .frame(width: WSTokens.Space.hitSm, height: WSTokens.Space.hitSm)
    }
    .menuOrder(.fixed)
    .disabled(catalog.reciters.isEmpty)
    .task { await catalog.loadReciters() }
    .accessibilityLabel("Reciter")
  }
}

/// How far what plays has gone, as a ring in the accent around the artwork, over a hairline track:
/// a recitation through its sura (the verses before and the one recited so far), anything else
/// through itself. The one live state the bar marks, so the only accent on it. Drawn apart from the
/// bar, since the clock it reads moves four times a second.
private struct PlayRing: View {
  @Environment(Player.self) private var player

  /// The gap between the artwork's edge and the ring, and the ring's weight.
  private static let gap: CGFloat = 3
  private static let weight: CGFloat = 2

  var body: some View {
    let shape = RoundRing(radius: WSTokens.Radius.control + Self.gap)
    ZStack {
      shape.stroke(WSTokens.Color.hairline2, lineWidth: Self.weight)
      shape.trim(from: 0, to: fraction)
        .stroke(WSTokens.Color.accent, style: StrokeStyle(lineWidth: Self.weight, lineCap: .round))
        .animation(.linear(duration: 0.25), value: fraction)
    }
    .padding(-Self.gap)
    .accessibilityHidden(true)
  }

  private var fraction: Double {
    let within = player.duration > 0 ? min(1, max(0, player.elapsed / player.duration)) : 0
    guard player.current?.verse != nil, player.queue.count > 1 else { return within }
    return min(1, (Double(player.index) + within) / Double(player.queue.count))
  }
}

/// A rounded square traced from the middle of its top edge clockwise, so a ring drawn along it
/// starts at twelve o'clock, as a clock's hand and the system's progress rings do.
private struct RoundRing: Shape {
  let radius: CGFloat

  func path(in rect: CGRect) -> Path {
    let r = min(radius, rect.width / 2, rect.height / 2)
    var path = Path()
    path.move(to: CGPoint(x: rect.midX, y: rect.minY))
    path.addLine(to: CGPoint(x: rect.maxX - r, y: rect.minY))
    path.addArc(center: CGPoint(x: rect.maxX - r, y: rect.minY + r), radius: r, startAngle: .degrees(-90), endAngle: .degrees(0), clockwise: false)
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY - r))
    path.addArc(center: CGPoint(x: rect.maxX - r, y: rect.maxY - r), radius: r, startAngle: .degrees(0), endAngle: .degrees(90), clockwise: false)
    path.addLine(to: CGPoint(x: rect.minX + r, y: rect.maxY))
    path.addArc(center: CGPoint(x: rect.minX + r, y: rect.maxY - r), radius: r, startAngle: .degrees(90), endAngle: .degrees(180), clockwise: false)
    path.addLine(to: CGPoint(x: rect.minX, y: rect.minY + r))
    path.addArc(center: CGPoint(x: rect.minX + r, y: rect.minY + r), radius: r, startAngle: .degrees(180), endAngle: .degrees(270), clockwise: false)
    path.closeSubpath()
    return path
  }
}

/// The place Now Playing grows out of, on iOS 18 and later, where the root gave the bar its
/// namespace; nothing before it, or without one (a preview).
private struct ZoomSource: ViewModifier {
  let namespace: Namespace.ID?

  func body(content: Content) -> some View {
    if #available(iOS 18, *), let namespace {
      content.matchedTransitionSource(id: MiniPlayer.zoomSource, in: namespace)
    } else {
      content
    }
  }
}

/// What stands in a recitation's artwork: a waveform on the tile a song without a cover takes,
/// in the sura's own tone (`ChapterTile`), so it holds still from verse to verse and matches the
/// sura's tile; the bars move while it plays and rest when paused, as Apple Music's do.
struct Waveform: View {
  let playing: Bool
  var size: CGFloat = WSTokens.Space.hit
  let tone: Color

  var body: some View {
    Color.clear
      .frame(width: size, height: size)
      .background(tone)
      .overlay {
        Image(systemName: "waveform")
          .font(.system(size: size * 0.45, weight: .semibold))
          .foregroundStyle(WSTokens.Color.accentInk)
          .symbolEffect(.variableColor.iterative, options: .repeating, isActive: playing)
      }
      .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous))
      .accessibilityHidden(true)
  }
}

#Preview { MiniPlayer().previewEnvironment() }
