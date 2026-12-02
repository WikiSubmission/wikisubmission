import AVKit
import Combine
import SwiftUI
import WSTokens

/// A Library video in Now Playing, where a song's artwork stands: its picture at its own shape (an
/// old program's 4:3, a newer one's 16:9) across the sheet's whole width, drawn by the system's
/// player without controls of its own, since the sheet's scrubber and transport drive it. As a
/// phone's video does, a tap on the picture, the expand glyph at its corner, or the phone turned
/// on its side opens it full screen (`FullScreenVideo`). Leaving the app while it plays moves it
/// into picture in picture, and back from there the sheet opens again.
struct VideoStage: View {
  @Binding var fullScreen: Bool
  @Environment(Player.self) private var player
  /// The picture's width for its height, read from the video once it says; 16:9 until then.
  @State private var aspect = WSTokens.Aspect.video

  var body: some View {
    SystemVideoPlayer(player: player.video, controls: false) { player.showsNowPlaying = true }
      .aspectRatio(aspect, contentMode: .fit)
      .background(Color.black)
      .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
      .overlay {
        // Over the picture, so the tap reaches here rather than the player's own view.
        Color.clear.contentShape(Rectangle()).onTapGesture { fullScreen = true }
      }
      .overlay(alignment: .bottomTrailing) {
        Button("Full screen", systemImage: "arrow.up.left.and.arrow.down.right") { fullScreen = true }
          .labelStyle(.iconOnly)
          .floatingControl(round: true)
          .controlSize(.small)
          .padding(WSTokens.Space.sm)
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel("Video")
      .task(id: player.current?.id) {
        guard let item = player.video?.currentItem else { return }
        for await size in item.publisher(for: \.presentationSize).values where size.width > 0 && size.height > 0 {
          aspect = size.width / size.height
        }
      }
      // The phone turned on its side, as it turns a video full screen elsewhere. The screen
      // itself stays upright here, so it is the device's turning that is watched.
      .onAppear { UIDevice.current.beginGeneratingDeviceOrientationNotifications() }
      .onDisappear { UIDevice.current.endGeneratingDeviceOrientationNotifications() }
      .onReceive(NotificationCenter.default.publisher(for: UIDevice.orientationDidChangeNotification)) { _ in
        if UIDevice.current.orientation.isLandscape, !fullScreen { fullScreen = true }
      }
  }
}

/// A video full screen on its side. The phone turns upright and on either side throughout the app
/// (`AppDelegate`'s orientations), so a video only asks to be turned on its side as it opens; once
/// it closes the screen stands as the phone is held.
@MainActor enum Turning {
  /// Turns the screen on its side for a video as it opens; on close, leaves it as it stands.
  static func allow(_ on: Bool) {
    guard on, UIDevice.current.userInterfaceIdiom == .phone else { return }
    let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState == .foregroundActive }
    scene?.requestGeometryUpdate(.iOS(interfaceOrientations: .landscape)) { _ in }
  }
}

/// The video playing over everything, on its side on a phone, with the system's controls and
/// picture in picture, and Close at the top leading corner back to the sheet, which stands
/// upright again.
struct FullScreenVideo: View {
  @Environment(Player.self) private var player
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    SystemVideoPlayer(player: player.video, controls: true) { player.showsNowPlaying = true }
      .ignoresSafeArea()
      .background(Color.black.ignoresSafeArea())
      .overlay(alignment: .topLeading) {
        Button("Close", systemImage: "xmark") { dismiss() }
          .labelStyle(.iconOnly)
          .floatingControl(round: true)
          .padding(WSTokens.Space.md)
      }
      .environment(\.colorScheme, .dark)
      .onAppear { Turning.allow(true) }
      .onDisappear { Turning.allow(false) }
  }
}

/// The system's player as UIKit gives it, since SwiftUI's `VideoPlayer` offers no full screen:
/// its controls where asked for, and picture in picture, which a playing video enters on its own
/// when the app is left. Left without it (the phone locked), the system would pause a video on
/// screen, so the controller lets go of the player until the app is back and the sound plays on
/// (Apple's "Playing audio from a video asset in the background"). Back from picture in picture,
/// `restore` brings its place back.
struct SystemVideoPlayer: UIViewControllerRepresentable {
  let player: AVPlayer?
  var controls = true
  var restore: () -> Void = {}

  func makeCoordinator() -> Coordinator { Coordinator(restore: restore) }

  func makeUIViewController(context: Context) -> AVPlayerViewController {
    let controller = AVPlayerViewController()
    controller.player = player
    controller.showsPlaybackControls = controls
    controller.allowsPictureInPicturePlayback = true
    controller.canStartPictureInPictureAutomaticallyFromInline = true
    controller.videoGravity = .resizeAspect
    controller.delegate = context.coordinator
    context.coordinator.controller = controller
    return controller
  }

  func updateUIViewController(_ controller: AVPlayerViewController, context: Context) {
    context.coordinator.restore = restore
    // A player let go of in the background is given back on return, not by a redraw meanwhile.
    if context.coordinator.held == nil, controller.player !== player { controller.player = player }
  }

  @MainActor final class Coordinator: NSObject, @preconcurrency AVPlayerViewControllerDelegate {
    var restore: () -> Void
    weak var controller: AVPlayerViewController?
    /// The player let go of while the app is in the background.
    var held: AVPlayer?
    private var pictureInPicture = false

    init(restore: @escaping () -> Void) {
      self.restore = restore
      super.init()
      let center = NotificationCenter.default
      center.addObserver(self, selector: #selector(left), name: UIApplication.didEnterBackgroundNotification, object: nil)
      center.addObserver(self, selector: #selector(returned), name: UIApplication.willEnterForegroundNotification, object: nil)
    }

    @objc private func left() {
      guard !pictureInPicture, let controller, let playing = controller.player, playing.timeControlStatus == .playing else { return }
      held = playing
      controller.player = nil
    }

    @objc private func returned() {
      guard let held else { return }
      controller?.player = held
      self.held = nil
    }

    func playerViewControllerWillStartPictureInPicture(_ controller: AVPlayerViewController) {
      pictureInPicture = true
    }

    func playerViewControllerDidStopPictureInPicture(_ controller: AVPlayerViewController) {
      pictureInPicture = false
    }

    /// Back from picture in picture, the video returns to its place.
    func playerViewController(_ controller: AVPlayerViewController, restoreUserInterfaceForPictureInPictureStopWithCompletionHandler completionHandler: @escaping (Bool) -> Void) {
      restore()
      completionHandler(true)
    }
  }
}
