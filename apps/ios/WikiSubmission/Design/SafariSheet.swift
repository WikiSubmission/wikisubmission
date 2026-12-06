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
  /// unable to open again; dismissing through SwiftUI as well clears it.
  final class Coordinator: NSObject, SFSafariViewControllerDelegate {
    var dismiss: DismissAction?

    func safariViewControllerDidFinish(_ controller: SFSafariViewController) {
      dismiss?()
    }
  }
}
