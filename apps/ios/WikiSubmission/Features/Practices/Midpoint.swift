import SwiftUI
import WSTokens

/// The afternoon prayer at the midpoint between noon and sunset (`MIDPOINT_PREFERENCE`), as the
/// site sets it out (`apps/web/app/practices/midpoint.tsx`): a quiet card among Practices' own
/// naming the method in use, the standard one until the midpoint is chosen; a quiet
/// line under the city while it is; and a sheet on the backdrop, as SubmissionAI's choice stands,
/// saying how it works, with the choice at its foot. Off until chosen: a
/// few prefer it.
struct MidpointCard: View {
  let on: Bool
  let open: () -> Void

  /// Headed as Practices' modules are, in their quiet caption, with one plain line beneath: the
  /// method in use, the standard one until the midpoint is chosen. No figure and no accent, so it
  /// stands back among the cards rather than asking to be changed.
  var body: some View {
    Button(action: open) {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        HStack(spacing: WSTokens.Space.xs) {
          Image(systemName: "sun.min")
          Text("Afternoon prayer").textCase(.uppercase)
          Spacer(minLength: 0)
          Image(systemName: "chevron.right")
        }
        .role(WSTokens.Role.caption, weight: .semibold)
        .foregroundStyle(WSTokens.Color.ink3)
        .accessibilityHidden(true)
        Text(on ? "Midpoint method" : "Standard method")
          .role(WSTokens.Role.label)
          .foregroundStyle(WSTokens.Color.ink1)
      }
      .padding(WSTokens.Space.md)
      .frame(maxWidth: .infinity, alignment: .leading)
      .glassSurface()
      .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    }
    .cardLink()
    .accessibilityElement(children: .combine)
    .accessibilityLabel(on ? "Afternoon prayer, midpoint method" : "Afternoon prayer, standard method")
  }
}

/// Under the city while the midpoint is in use: the line in the footnote's ink, and its glyph opens
/// the sheet.
struct MidpointLine: View {
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      HStack(spacing: WSTokens.Space.xs) {
        Text("Using midpoint method for afternoon")
        Image(systemName: "info.circle").foregroundStyle(WSTokens.Color.accent)
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel("Using midpoint method for afternoon")
    .accessibilityHint("Opens the midpoint method.")
  }
}

/// The midpoint method, on the backdrop in Practices' amber as SubmissionAI's choice stands on the
/// accent's: the name and a line, how it works each said briefly beside a glyph, then the choice,
/// the one that changes it leading. Large, without the drag indicator, since the choice is how it closes.
struct MidpointSheet: View {
  @Environment(\.dismiss) private var dismiss
  @State private var appeared = false
  /// The method as the sheet opened on it, held while it closes: the choice is kept at once, and
  /// read live the actions would turn to the other choice's as the sheet went down.
  @State private var on = LocalStore.shared.contents.midpoint

  private struct Point: Identifiable {
    let symbol: String
    let title: LocalizedStringKey
    let detail: LocalizedStringKey
    var id: String { symbol }
  }

  /// How it works, then what it changes in practice: on most days an earlier afternoon, by as much
  /// as half an hour, and later only on short winter days far from the equator.
  private static let points: [Point] = [
    Point(symbol: "sun.min", title: "Halfway from noon to sunset",
          detail: "The afternoon prayer begins at the midpoint of the daylight left after noon."),
    Point(symbol: "ruler", title: "In place of a shadow's length",
          detail: "The usual method waits until a shadow has grown its own length past noon."),
    Point(symbol: "clock", title: "Usually a little earlier",
          detail: "Most days it comes up to half an hour sooner. Far from the equator, winter days can bring it later."),
  ]

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
            Text("Midpoint method")
              .role(WSTokens.Role.display)
              .foregroundStyle(WSTokens.Color.ink1)
              .accessibilityAddTraits(.isHeader)
            Text("An alternative time for the afternoon prayer.")
              .role(WSTokens.Role.lead)
              .foregroundStyle(WSTokens.Color.ink2)
          }
          .entering(appeared, after: 0.3)
          VStack(spacing: WSTokens.Space.md) {
            ForEach(Array(Self.points.enumerated()), id: \.element.id) { index, point in
              HStack(alignment: .top, spacing: WSTokens.Space.md) {
                Image(systemName: point.symbol)
                  .font(.title3)
                  .foregroundStyle(WSTokens.Color.ink1)
                  .frame(width: WSTokens.Space.xl)
                  .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                  Text(point.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
                  Text(point.detail).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
              }
              .frame(minHeight: WSTokens.Space.hit)
              .accessibilityElement(children: .combine)
              .entering(appeared, after: 0.7 + Double(index) * 0.18)
            }
          }
        }
        .padding(.top, WSTokens.Space.xl)
        .padding(.bottom, WSTokens.Space.md)
      }
      .scrollIndicators(.hidden)
      .bareScrollEdges()
      .scrollBounceBehavior(.basedOnSize)

      VStack(spacing: WSTokens.Space.sm) {
        // The choice that changes leads, whichever method is in use; the other keeps it as it is.
        if on {
          Button { choose(false) } label: {
            Text("Use the standard method").frame(maxWidth: .infinity)
          }
          .primaryAction(feel: .success)
          Button { dismiss() } label: {
            Text("Keep the midpoint method").frame(maxWidth: .infinity)
          }
          .glassAction()
        } else {
          Button { choose(true) } label: {
            Text("Use the midpoint method").frame(maxWidth: .infinity)
          }
          .primaryAction(feel: .success)
          Button { dismiss() } label: {
            Text("Not now").frame(maxWidth: .infinity)
          }
          .glassAction()
        }
      }
      .padding(.vertical, WSTokens.Space.md)
      .entering(appeared, after: 0.7 + Double(Self.points.count) * 0.18)
    }
    .pageGutter(WSTokens.Space.xl)
    .frame(maxWidth: WSTokens.Screen.sheet, maxHeight: .infinity, alignment: .topLeading)
    .frame(maxWidth: .infinity)
    .background(alignment: .top) {
      GeometryReader { proxy in
        Backdrop(drawing: .dawn, prominence: 1.3, hue: WSTokens.Color.tileAmber)
          .frame(height: proxy.size.height * 0.6)
      }
      .ignoresSafeArea()
    }
    .pageBackground()
    .presentationDetents([.large])
    .presentationDragIndicator(.hidden)
    .onAppear { appeared = true }
  }

  /// The choice, kept on the phone at once and where the reminders read it after.
  private func choose(_ on: Bool) {
    Task { await Notifications.shared.setMidpoint(on) }
    dismiss()
  }
}
