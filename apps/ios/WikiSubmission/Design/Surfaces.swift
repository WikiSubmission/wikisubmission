import SwiftUI
import WSTokens

extension View {
  /// One of a page's sections, as the site sets them (`Section`, `page` or `band`): the page's own
  /// tone, or the band's (`panel-surface`), flat and edge to edge, so sections taken in turn
  /// alternate and the page reads as a run of rooms rather than one long list.
  func pageSection(band: Bool, drawing: BackdropDrawing? = nil) -> some View {
    padding(.vertical, WSTokens.Space.lg)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(alignment: .top) {
        if let drawing {
          GeometryReader { proxy in
            let town = drawing == .town
            let compact = town || drawing == .shelves
            let height = compact ? WSTokens.Figure.section : WSTokens.Figure.hero
            let width = town ? min(proxy.size.width * 0.75, WSTokens.Figure.hero * 1.2) : proxy.size.width
            Backdrop(drawing: drawing)
              .frame(width: width, height: min(proxy.size.height, height))
              .mask {
                if town {
                  EllipticalGradient(colors: [.black, .clear], startRadiusFraction: 0.09)
                } else {
                  Color.black
                }
              }
              .scaleEffect(drawing == .shelves ? 1.10 : 1)
              .opacity(town ? 0.56 : 0.72)
              .frame(maxWidth: .infinity, alignment: .trailing)
          }
        }
      }
      .background(band ? WSTokens.Color.band : Color.clear)
  }

  /// A page's head, its title and the line beneath it (`Lede`), in the reading column: the page's
  /// own ground at its top, part of the way to the band at its foot, as the site's page header
  /// (`.page-head`), so its end is seen with no line; `drawing` stands behind it, fading into the page.
  func pageHead(drawing: BackdropDrawing? = nil) -> some View {
    pageMargins()
      .padding(.vertical, WSTokens.Space.md)
      .frame(maxWidth: WSTokens.Screen.reading, alignment: .leading)
      .frame(maxWidth: .infinity)
      .background(alignment: .top) {
        if let drawing {
          Backdrop(drawing: drawing)
            .frame(height: WSTokens.Figure.section)
            .scaleEffect(1.10)
            .opacity(0.72)
            .frame(maxWidth: .infinity, alignment: .trailing)
        }
      }
      .background {
        LinearGradient(
          colors: [WSTokens.Color.band.opacity(0), WSTokens.Color.band.opacity(0.6)],
          startPoint: .top, endPoint: .bottom
        )
      }
  }

  /// Where a sheet's inline title stands, beneath it in the bar, on iOS 26, which draws one.
  @ViewBuilder
  func sheetSubtitle(_ text: String) -> some View {
    if #available(iOS 26, *) { navigationSubtitle(text) } else { self }
  }
}

/// A row that opens somewhere to change its value, as Settings sets one: the name, the value in
/// the third ink, and the chevron that says it opens, or the up-right arrow where it leaves the
/// app for the browser.
struct SettingRow: View {
  let title: LocalizedStringKey
  /// The row's glyph, in the accent as a Settings row's is, where the rows beside it have theirs,
  /// as a Settings section aligns them.
  var systemImage: String?
  let value: String
  /// Whether the row opens a page outside the app, which its arrow says in place of the chevron.
  var leaves = false
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      HStack(spacing: WSTokens.Space.sm) {
        if let systemImage {
          Label {
            Text(title).foregroundStyle(WSTokens.Color.ink1)
          } icon: {
            Image(systemName: systemImage).foregroundStyle(WSTokens.Color.accent)
          }
        } else {
          Text(title).foregroundStyle(WSTokens.Color.ink1)
        }
        Spacer(minLength: WSTokens.Space.sm)
        Text(value).foregroundStyle(WSTokens.Color.ink3).lineLimit(1)
        Image(systemName: leaves ? "arrow.up.right" : "chevron.right")
          .font(.footnote.weight(.semibold))
          .foregroundStyle(WSTokens.Color.ink3)
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(leaves ? [.isButton, .isLink] : .isButton)
  }
}

/// What a screen shows while its first read is out, and when it fails. One grammar for every
/// list in the app. What lands after a wait fades in and rises into place, and its rows that ask
/// to (`arrives()`) come one after another (`Arrival`); what was already in stands at once.
struct LoadState<Value, Content: View>: View {
  let state: Loadable<Value>
  let retry: () async -> Void
  @ViewBuilder var content: (Value) -> Content
  @State private var arrival: Arrival?

  var body: some View {
    ZStack {
      switch state {
      case .idle, .loading:
        ThinkingStar(size: .large).frame(maxWidth: .infinity, maxHeight: .infinity).transition(.opacity)
      case .failed(let message):
        failed(message).transition(.opacity)
      case .loaded(let value):
        content(value)
          .arrival(arrival)
          .transition(.opacity.combined(with: .offset(y: WSTokens.Space.sm)))
      }
    }
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: phase)
    .onChange(of: phase) { _, now in if now == 2 { arrival = Arrival() } }
    // A read that failed is made again by itself when a connection returns (`Connection`).
    .onReceive(NotificationCenter.default.publisher(for: Connection.returned)) { _ in
      if case .failed = state { Task { await retry() } }
    }
  }

  /// Which of the three stands, for the fade between them.
  private var phase: Int {
    switch state {
    case .idle, .loading: 0
    case .failed: 1
    case .loaded: 2
    }
  }

  private func failed(_ message: String) -> some View {
    Group {
      ContentUnavailableView {
        Label("Could not load", systemImage: "wifi.exclamationmark")
      } description: {
        Text(message)
      } actions: {
        Button("Try again") { Task { await retry() } }.glassAction(size: .regular)
      }
    }
  }
}

/// Keeps a screen current with the packs it reads (`Packs`): a check as it comes into view,
/// whatever the interval, and `reload` once a newer copy of one of them is held, so an edit on
/// the site shows without a pull.
private struct ReadsPacks: ViewModifier {
  let packs: Set<String>
  let reload: () async -> Void

  func body(content: Content) -> some View {
    content
      .onAppear { Packs.engaged() }
      .onReceive(NotificationCenter.default.publisher(for: Packs.changed)) { note in
        guard let id = note.object as? String, packs.contains(id) else { return }
        Task { await reload() }
      }
  }
}

extension View {
  /// This screen shows what `packs` carry: they are checked as it comes into view and it reads
  /// again when a newer copy lands (`ReadsPacks`).
  func readsPacks(_ packs: Set<String>, reload: @escaping () async -> Void) -> some View {
    modifier(ReadsPacks(packs: packs, reload: reload))
  }
}

enum Loadable<Value> {
  case idle, loading, loaded(Value), failed(String)

  var value: Value? {
    if case .loaded(let v) = self { v } else { nil }
  }
}
