import SwiftUI

/// Lays its views out in lines, wrapping as text does, in the layout direction.
struct FlowLayout: Layout {
  var spacing: CGFloat
  var lineSpacing: CGFloat
  /// Each line centered in the width, as an empty state sets its choices; else from the leading
  /// edge.
  var centered = false

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.width ?? .infinity
    var x: CGFloat = 0, y: CGFloat = 0, line: CGFloat = 0, widest: CGFloat = 0
    for view in subviews {
      let size = fitted(view, in: width)
      if x > 0, x + size.width > width {
        y += line + lineSpacing
        x = 0
        line = 0
      }
      x += size.width + spacing
      line = max(line, size.height)
      widest = max(widest, x - spacing)
    }
    // The whole width offered, so a short line starts at the layout's leading edge, the right for
    // Arabic, rather than the row shrinking to its words.
    return CGSize(width: proposal.width ?? widest, height: y + line)
  }

  /// A view at its own width, or at the line's where its own runs past it, so a long label (a
  /// follow-up question, a long name at a large text size) wraps within the line rather than
  /// running off the screen.
  private func fitted(_ view: LayoutSubview, in width: CGFloat) -> CGSize {
    let ideal = view.sizeThatFits(.unspecified)
    guard width.isFinite, ideal.width > width else { return ideal }
    return view.sizeThatFits(ProposedViewSize(width: width, height: nil))
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    // The lines first, each its views and its width, so a centered line knows where to start.
    var lines: [(views: [(LayoutSubview, CGSize)], width: CGFloat, height: CGFloat)] = []
    var current: [(LayoutSubview, CGSize)] = []
    var x: CGFloat = 0, height: CGFloat = 0
    for view in subviews {
      let size = fitted(view, in: bounds.width)
      if !current.isEmpty, x + size.width > bounds.width {
        lines.append((current, x - spacing, height))
        current = []
        x = 0
        height = 0
      }
      current.append((view, size))
      x += size.width + spacing
      height = max(height, size.height)
    }
    if !current.isEmpty { lines.append((current, x - spacing, height)) }
    var y = bounds.minY
    for line in lines {
      var x = bounds.minX + (centered ? max(0, (bounds.width - line.width) / 2) : 0)
      for (view, size) in line.views {
        view.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
        x += size.width + spacing
      }
      y += line.height + lineSpacing
    }
  }
}
