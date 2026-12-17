import SwiftUI
import WSTokens

/// The page: Apple's grouped background in both appearances, the deepest tone, so cards and
/// bands lift from it.
struct PageBackground: ViewModifier {
  func body(content: Content) -> some View {
    content
      .scrollContentBackground(.hidden)
      .background(WSTokens.Color.page.ignoresSafeArea())
  }
}

extension View {
  func pageBackground() -> some View { modifier(PageBackground()) }

  /// A grouped list's ground, as Apple's grouped background is: the band's gray in light, so its
  /// white rows stand off it, and the page's black in dark, where the rows are the band's tone.
  /// The plain page under white rows in light left them with nothing to stand on.
  func groupedBackground() -> some View {
    scrollContentBackground(.hidden)
      .background(
        Color(uiColor: UIColor { traits in
          traits.userInterfaceStyle == .dark ? UIColor(WSTokens.Color.page) : UIColor(WSTokens.Color.band)
        })
        .ignoresSafeArea()
      )
  }

  /// A grouped list's rows on the panel's tone, the band's in dark (white in light): set on rows,
  /// or round a list's content for all of its rows, so they stand alike at every height of a sheet,
  /// where the system's own rows turned the raised sheet's gray once the sheet was pulled up. A row
  /// with a background of its own (a card, an empty state) keeps it.
  func panelRows() -> some View {
    listRowBackground(WSTokens.Color.panel)
  }

  /// An empty state set as a whole row of a grouped list, on the list's ground, as the site's
  /// `EmptyState` stands in for a list with nothing in it yet.
  func emptyRow() -> some View {
    listRowInsets(EdgeInsets())
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)
  }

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

/// Every empty list and every value not given yet, the site's `EmptyState`: a card's solid
/// surface (glass on iOS 26), a quiet sentence centered in the second ink, and beneath it, where there is one,
/// the action that fills it, always the small glass button (`glassAction(size: .small)`): an empty
/// state invites, it never leads with the accent. Never inside a card of its own. `compact` is the
/// note within a row, as Apple sets one: the info glyph in the accent leading on the first line, the sentence
/// beside it read from the start, a short inset, a control's corners; for what a detail lacks (a place
/// given only as its area), not for an empty list.
struct EmptyState<Action: View>: View {
  let text: Text
  var compact = false
  @ViewBuilder var action: Action

  init(_ text: LocalizedStringKey, compact: Bool = false, @ViewBuilder action: () -> Action = { EmptyView() }) {
    self.text = Text(text)
    self.compact = compact
    self.action = action()
  }

  /// One whose sentence carries a link, as a mail address to write to.
  init(attributed text: AttributedString, compact: Bool = false, @ViewBuilder action: () -> Action = { EmptyView() }) {
    self.text = Text(text)
    self.compact = compact
    self.action = action()
  }

  var body: some View {
    if compact {
      HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
        Image(systemName: "info.circle")
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink2)
          .accessibilityHidden(true)
        text
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink2)
          .linkInk()
          .fixedSize(horizontal: false, vertical: true)
        action
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(WSTokens.Space.sm)
      .glassSurface(radius: WSTokens.Radius.control)
    } else {
      VStack(spacing: WSTokens.Space.sm) {
        text
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink2)
          .multilineTextAlignment(.center)
          .linkInk()
        action
      }
      .frame(maxWidth: .infinity)
      .padding(.horizontal, WSTokens.Space.md)
      .padding(.vertical, WSTokens.Space.lg)
      // A solid surface, never the translucent fill, which read as a ghost over a backdrop.
      .glassSurface()
    }
  }
}

/// Every switch in the app: the system's own, on in the accent's violet, since a switch's on
/// state is a live one, in `tinted`, the filled controls' violet. Set once at the root, which
/// sheets inherit. It restyles nothing else: a toggle in a menu stays the checked row the menu
/// draws. The label takes the app's tint, the accent, since a menu draws a toggle's glyph and
/// checkmark in the toggle's tint: left in the first ink, a menu's toggles (Reading, Verses,
/// Arabic) stood in white beside its buttons in the accent. A label's words are the first ink
/// either way. The inner toggle is the system's own style, so this one is not applied to itself
/// again. A switch that warns sets `.toggleStyle(.switch)` and its own tint.
struct AccentToggleStyle: ToggleStyle {
  func makeBody(configuration: Configuration) -> some View {
    Toggle(isOn: configuration.$isOn) { configuration.label.tint(WSTokens.Color.accent) }
      .toggleStyle(.automatic)
      .tint(WSTokens.Color.tinted)
  }
}

extension View {
  /// A link in prose (a verse in a footnote, an address in a notice) in the accent, the one way
  /// text takes it: the app's tint is the first ink, so a link left to it read as the words
  /// around it.
  func linkInk() -> some View { tint(WSTokens.Color.accent) }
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
