import SwiftUI
import UIKit
import WSTokens

extension EnvironmentValues {
  /// The page's side margin: the system's, which its navigation titles stand at, 16 on most
  /// iPhones and 20 on the largest. The tokens' `pageMargin` is the web's page margin.
  @Entry var pageMargin: CGFloat = 16
}

extension View {
  /// The page's side margin, the one a large navigation title sits at, so every edge in a room
  /// lines up with its title.
  func pageMargins() -> some View { modifier(PageMargins()) }

  /// Reads the system's layout margin from the window and hands it to everything beneath as
  /// `pageMargin`. Set once, at the root.
  func systemPageMargin() -> some View { modifier(SystemPageMargin()) }
}

private struct PageMargins: ViewModifier {
  @Environment(\.pageMargin) private var margin
  func body(content: Content) -> some View { content.padding(.horizontal, margin) }
}

private struct SystemPageMargin: ViewModifier {
  @State private var margin: CGFloat = 16

  func body(content: Content) -> some View {
    content
      .environment(\.pageMargin, margin)
      .background { MarginProbe { margin = $0 }.frame(width: 0, height: 0).accessibilityHidden(true) }
  }
}

/// A view with nothing to draw that reports its window's minimum layout margin, the one UIKit's
/// navigation bar lays its titles out by, whenever layout runs (a rotation, a new size class).
private struct MarginProbe: UIViewRepresentable {
  let report: (CGFloat) -> Void

  func makeUIView(context: Context) -> Probe { Probe(report: report) }
  func updateUIView(_ view: Probe, context: Context) { view.report = report }

  final class Probe: UIView {
    var report: (CGFloat) -> Void
    private var last: CGFloat?

    init(report: @escaping (CGFloat) -> Void) {
      self.report = report
      super.init(frame: .zero)
      isUserInteractionEnabled = false
    }

    required init?(coder: NSCoder) { nil }

    override func didMoveToWindow() {
      super.didMoveToWindow()
      send()
    }

    override func layoutSubviews() {
      super.layoutSubviews()
      send()
    }

    private func send() {
      guard let root = window?.rootViewController else { return }
      let margin = root.systemMinimumLayoutMargins.leading
      guard margin > 0, margin != last else { return }
      last = margin
      DispatchQueue.main.async { [report] in report(margin) }
    }
  }
}
