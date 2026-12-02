import SwiftUI
import WSTokens

/// What plays, above the tab bar: its artwork and title, which open the player, then play or
/// pause and close at the trailing end, as Music's bar holds them. A recitation, which has no
/// artwork, shows a waveform in its place, as Apple Music's bar does for what has none, and its
/// reciter with the language's two letters, as the player names them. The system draws the glass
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
            if item.artwork == nil, let verse = item.verse {
              Waveform(playing: player.isPlaying, size: WSTokens.Space.hitSm, tone: ChapterTile.tone(verse.chapter))
            } else {
              Artwork(url: item.artwork, size: WSTokens.Space.hitSm, seed: item.id)
            }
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
