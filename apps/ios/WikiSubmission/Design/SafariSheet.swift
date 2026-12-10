import SafariServices
import SwiftUI

/// A page of the web in Safari's own view, shown as a sheet over the app, so the reader looks
/// without leaving and Done brings them back where they were; `openURL` would hand them to Safari.
/// Present it with `.sheet`.
struct SafariSheet: UIViewControllerRepresentable {
  let url: URL

  func makeUIViewController(context: Context) -> SFSafariViewController {
    let controller = SFSafariViewController(url: url)
    controller.delegate = context.coordinator
    return controller
  }

  func updateUIViewController(_ controller: SFSafariViewController, context: Context) {
    context.coordinator.dismiss = context.environment.dismiss
  }

  func makeCoordinator() -> Coordinator { Coordinator() }

  /// Safari's Done dismisses through UIKit, which leaves the sheet's binding set and the sheet
  /// unable to open again; dismissing through SwiftUI as well clears it. On the main actor, as
  /// UIKit calls its delegate and as `DismissAction` must be called, the conformance
  /// `@preconcurrency` as the video stage's coordinator has it.
  @MainActor final class Coordinator: NSObject, @preconcurrency SFSafariViewControllerDelegate {
    var dismiss: DismissAction?

    func safariViewControllerDidFinish(_ controller: SFSafariViewController) {
      dismiss?()
    }
  }
}
