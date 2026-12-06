import SwiftUI
import WSTokens

// Liquid Glass where the system has it (iOS 26), and the tokens' own glass before it, so iOS 17
// draws the same objects in the material it has. Every surface in the app goes through these;
// a view never calls `glassEffect` or a material itself.

extension View {
  /// Floating glass: what sits over the page and moves with it, as a control cluster, a mini
  /// player or a toast. Lifted on `glassLift` before iOS 26; the system lifts its own after.
  /// Tinted where it holds a live state (`tint`), as the composer asking for a deeper answer.
  @ViewBuilder
  func floatingGlass<S: Shape>(in shape: S, interactive: Bool = false, tint: Color? = nil) -> some View {
    if #available(iOS 26, *) {
      glassEffect(Glass.regular.tint(tint).interactive(interactive), in: shape)
    } else {
      background { shape.fill(.regularMaterial).overlay(shape.fill(tint ?? .clear)) }
        .overlay(shape.stroke(WSTokens.Color.glassStroke, lineWidth: WSTokens.hairline / 2))
        .shadow(color: WSTokens.Color.glassLift, radius: WSTokens.Material.floatLift / 2, y: 8)
    }
  }

  /// A card, the shape every content surface takes: Liquid Glass on iOS 26 over the system's page,
  /// answering a touch where it is one (`interactive`), tinted where it holds what plays (`tint`);
  /// before iOS 26 the solid card with its hairline, the surface the site draws because a browser
  /// has no glass.
  @ViewBuilder
  func glassSurface(radius: CGFloat = WSTokens.Radius.card, tint: Color? = nil, interactive: Bool = false) -> some View {
    if #available(iOS 26, *) {
      let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
      glassEffect(Glass.regular.tint(tint).interactive(interactive), in: shape)
    } else {
      solidCard(radius: radius, tint: tint)
    }
  }

  /// The solid card on every version, for the two places glass draws wrongly: rows grouped as a
  /// list groups them, as the system's inset grouped list is (glass casts a soft shadow that grows
  /// with its height, and under a tall group of rows in a scroll view it spread past the scroll's
  /// frame, which cut it into a hard grey box), and a face that turns over in perspective
  /// (`rotation3DEffect`), as the site's deck card turns its own solid surface.
  func solidSurface(radius: CGFloat = WSTokens.Radius.card) -> some View {
    solidCard(radius: radius, tint: nil)
  }


  /// A card: glass on iOS 26 (`glassSurface`), the solid card with its hairline before.
  func cardSurface(radius: CGFloat = WSTokens.Radius.card) -> some View {
    glassSurface(radius: radius)
  }

  fileprivate func solidCard(radius: CGFloat, tint: Color?) -> some View {
    let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
    // Flat: a sheen fading down from the top edge read as a shadow across the card.
    return background {
      shape.fill(WSTokens.Color.card)
        .overlay(shape.fill(tint ?? .clear))
    }
    .overlay(shape.strokeBorder(WSTokens.Color.hairline1, lineWidth: WSTokens.hairline / 2))
  }

  /// The one action that leads on a screen, felt as it acts (`feel`: a tap, or where it finishes
  /// something, the success in its place).
  @ViewBuilder
  func primaryAction(size: ButtonSize = .large, feel: Haptics.Kind = .tap) -> some View {
    if #available(iOS 26, *) {
      // The label and its glyph white on the accent: a glyph left to the tint would vanish into it.
      felt(feel).buttonStyle(.glassProminent).controlSize(size.control).tint(WSTokens.Color.tinted)
        .foregroundStyle(WSTokens.Color.accentInk)
        .fontWeight(.semibold)
    } else {
      felt(feel).buttonStyle(PrimaryButtonStyle(size: size))
    }
  }

  /// Every other action that floats: glass without the accent. Both set their label semibold, as
  /// the system's own buttons are, so an action reads as one against the words around it. A
  /// quiet action is felt a step lighter than the one that leads.
  @ViewBuilder
  func glassAction(size: ButtonSize = .large, destructive: Bool = false) -> some View {
    if #available(iOS 26, *) {
      felt(.press).buttonStyle(.glass).controlSize(size.control)
        .tint(destructive ? WSTokens.Color.danger : WSTokens.Color.ink1)
        .foregroundStyle(destructive ? WSTokens.Color.danger : WSTokens.Color.ink1)
        .fontWeight(.semibold)
    } else {
      felt(.press).buttonStyle(GlassButtonStyle(size: size, destructive: destructive))
    }
  }

  /// An action set as a whole row of a grouped list, at the row's full width on the page's ground
  /// rather than as text on a row, so a Settings action reads as the app's button.
  func actionRow() -> some View {
    frame(maxWidth: .infinity)
      .listRowBackground(Color.clear)
      .listRowInsets(EdgeInsets())
      .listRowSeparator(.hidden)
  }

  /// Controls pinned under the navigation bar as part of it, as Music pins its library's picker:
  /// the system's bar on iOS 26, the scroll's edge effect behind it; the bar's material before.
  /// The bar is offered the screen's width and its content set from the leading edge: a row of
  /// chips scrolling sideways was given no width of its own, and stood as an empty band (the
  /// row takes its width itself now, `RowChips`).
  ///
  /// `opaque` sets the bar on the page's own ground, for a screen that leaves the scroll's edge off
  /// (Search on a Mac, `appSearchEdges`): with no edge there is nothing behind the bar, and the
  /// rows that pass under it showed through the chips.
  @ViewBuilder
  func pinnedBar<Content: View>(opaque: Bool = false, @ViewBuilder _ content: () -> Content) -> some View {
    if opaque {
      safeAreaInset(edge: .top, spacing: 0) {
        content().frame(maxWidth: .infinity, alignment: .leading).background(WSTokens.Color.page)
      }
    } else if #available(iOS 26, *) {
      safeAreaBar(edge: .top) { content().frame(maxWidth: .infinity, alignment: .leading) }
    } else {
      safeAreaInset(edge: .top, spacing: 0) {
        content().frame(maxWidth: .infinity, alignment: .leading).background(.bar)
      }
    }
  }

  /// A scroll that holds glass, kept bare of the edge effect iOS 26 lays at its ends, which drew
  /// as a box over the glass inside.
  @ViewBuilder
  func bareScrollEdges() -> some View {
    if #available(iOS 26, *) {
      scrollEdgeEffectHidden(true, for: .all)
    } else {
      self
    }
  }

  /// The action that leads among quiet ones, where a filled button would shout: glass with its
  /// label in the accent, a weight up, the size of the buttons beside it. Felt as the primary is.
  @ViewBuilder
  func tintedAction(size: ButtonSize = .regular) -> some View {
    if #available(iOS 26, *) {
      // The tint colors the glyph alone in dark; the label is set the same by hand.
      felt(.tap).buttonStyle(.glass).controlSize(size.control).tint(WSTokens.Color.accent)
        .foregroundStyle(WSTokens.Color.accent).fontWeight(.semibold)
    } else {
      felt(.tap).buttonStyle(TintedGlassStyle(size: size))
    }
  }

  /// A source an answer rests on, as the smallest glass: a chip a reader can tap, in a rail
  /// beneath the words, smaller than any action.
  @ViewBuilder
  func sourceChip() -> some View {
    if #available(iOS 26, *) {
      felt(.press).buttonStyle(.glass).controlSize(.mini).tint(WSTokens.Color.ink1)
    } else {
      felt(.press).buttonStyle(MiniGlassStyle())
    }
  }
}

extension View {
  /// Glass over a picture (`media-glass`), as iOS's clear glass over media: on iOS 26 the system's
  /// clear glass, which lets the painting through; before it a dark blur under the near-clear white
  /// body and its brighter stroke. What stands on it is white (`accentInk`), set by the caller.
  @ViewBuilder
  func mediaGlass<S: Shape>(in shape: S) -> some View {
    if #available(iOS 26, *) {
      glassEffect(Glass.clear, in: shape)
    } else {
      background {
        shape.fill(.ultraThinMaterial)
          .overlay(shape.fill(WSTokens.Color.mediaGlass))
          .environment(\.colorScheme, .dark)
      }
      .overlay(shape.stroke(WSTokens.Color.mediaGlassStroke, lineWidth: WSTokens.hairline / 2))
    }
  }

  /// An action over a picture, beside the one that leads: glass over media with white words, on
  /// the box the primary takes. The system's glass button on iOS 26, held dark so its words read.
  @ViewBuilder
  func mediaAction(size: ButtonSize = .large) -> some View {
    if #available(iOS 26, *) {
      felt(.press).buttonStyle(.glass).controlSize(size.control)
        .tint(WSTokens.Color.accentInk)
        .foregroundStyle(WSTokens.Color.accentInk)
        .fontWeight(.semibold)
        .environment(\.colorScheme, .dark)
    } else {
      felt(.press).buttonStyle(MediaButtonStyle(size: size))
    }
  }

  /// The bar pinned at a screen's foot (the deck's, a study's): the system's bar material,
  /// running into the home indicator's room, and a hairline along its top.
  func dockSurface() -> some View {
    background(.bar, ignoresSafeAreaEdges: .bottom)
      .overlay(alignment: .top) {
        Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline)
      }
  }
}

/// Before iOS 26: an action over a picture, its white label on the glass over media.
private struct MediaButtonStyle: ButtonStyle {
  let size: ButtonSize

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .role(WSTokens.Role.labelSm, weight: .semibold)
      .foregroundStyle(WSTokens.Color.accentInk)
      .padding(.horizontal, size == .small ? WSTokens.Space.sm : WSTokens.Space.controlX)
      .frame(minHeight: size == .large ? WSTokens.Space.hit : WSTokens.Space.hitSm)
      .mediaGlass(in: Capsule())
      .opacity(configuration.isPressed ? WSTokens.Motion.pressOpacity : 1)
  }
}

/// Before iOS 26: the quiet glass button with its label in the accent, a weight up.
private struct TintedGlassStyle: ButtonStyle {
  let size: ButtonSize

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .role(WSTokens.Role.labelSm, weight: .semibold)
      .foregroundStyle(WSTokens.Color.accent)
      .padding(.horizontal, size == .small ? WSTokens.Space.sm : WSTokens.Space.controlXSm)
      .frame(minHeight: size == .small ? WSTokens.Space.hitXs : WSTokens.Space.hitSm)
      .background(WSTokens.Color.glass, in: Capsule())
      .overlay(Capsule().strokeBorder(WSTokens.Color.hairline1, lineWidth: WSTokens.hairline))
      .opacity(configuration.isPressed ? WSTokens.Motion.pressOpacity : 1)
  }
}

/// Before iOS 26: the smallest glass, a chip in the caption role.
private struct MiniGlassStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .role(WSTokens.Role.caption, weight: .medium)
      .foregroundStyle(WSTokens.Color.ink1)
      .padding(.horizontal, WSTokens.Space.sm)
      .frame(minHeight: WSTokens.Space.hitXs)
      .background(WSTokens.Color.glass, in: Capsule())
      .overlay(Capsule().strokeBorder(WSTokens.Color.hairline1, lineWidth: WSTokens.hairline))
      .opacity(configuration.isPressed ? WSTokens.Motion.pressOpacity : 1)
  }
}

extension View {
  /// A chip among choices, as a search's sets: the one chosen solid in the first ink with the
  /// page's ink on it, so it reads at a glance in both appearances, the rest plain glass, never the
  /// accent, which marks only what leads or plays. A chip not yet chosen is felt as a selection
  /// as it acts; the one chosen already changes nothing.
  @ViewBuilder
  func chip(selected: Bool) -> some View {
    if #available(iOS 26, *) {
      if selected {
        buttonStyle(.glassProminent).controlSize(.small).tint(WSTokens.Color.ink1)
          .foregroundStyle(WSTokens.Color.page)
      } else {
        felt(.selection).buttonStyle(.glass).controlSize(.small).tint(WSTokens.Color.ink1)
      }
    } else {
      felt(selected ? nil : .selection).buttonStyle(ChipStyle(selected: selected))
    }
  }

  /// A card or tile that opens what it shows (a sura's cover, a work, a community, a module), drawn
  /// as its label draws it and felt firmly as it opens (`Haptics.Kind.open`).
  func cardLink() -> some View {
    felt(.open).buttonStyle(.plain)
  }

  /// A button that floats over content, round for a glyph or a capsule for a label, as the
  /// reader's controls. The system's glass button on iOS 26, which takes the touch and the
  /// morph together; an interactive glass effect laid on a button swallows its tap.
  @ViewBuilder
  func floatingControl(round: Bool = false) -> some View {
    if #available(iOS 26, *) {
      felt(.press).buttonStyle(.glass)
        .buttonBorderShape(round ? .circle : .capsule)
        .controlSize(.large)
        .tint(WSTokens.Color.ink1)
    } else {
      felt(.press).buttonStyle(FloatingControlStyle(round: round))
    }
  }

  /// Bar controls in the first ink.
  func toolbarForeground() -> some View { tint(WSTokens.Color.ink1) }
}

extension ButtonSize {
  var control: ControlSize {
    switch self {
    case .small: .small
    case .regular: .regular
    case .large: .large
    }
  }
}

/// The floating control before iOS 26: the label on the regular material, lifted, with the press.
private struct FloatingControlStyle: ButtonStyle {
  let round: Bool

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .foregroundStyle(WSTokens.Color.ink1)
      .padding(.horizontal, round ? 0 : WSTokens.Space.md)
      .frame(minWidth: WSTokens.Space.hit, minHeight: WSTokens.Space.hit)
      .floatingGlass(in: round ? AnyShape(Circle()) : AnyShape(Capsule()))
      .scaleEffect(configuration.isPressed ? WSTokens.Motion.pressScale : 1)
      .animation(.easeOut(duration: WSTokens.Motion.pressRelease), value: configuration.isPressed)
  }
}

/// A button's label that shows work under way without changing the button: the words keep their
/// place, unseen, and a spinner stands over them at their size.
struct BusyLabel: View {
  let title: LocalizedStringKey
  let busy: Bool

  var body: some View {
    Text(title)
      .opacity(busy ? 0 : 1)
      .overlay {
        if busy { ThinkingStar(color: nil) }
      }
      .frame(maxWidth: .infinity)
      .animation(.easeOut(duration: WSTokens.Motion.fast), value: busy)
  }
}

/// A chip before iOS 26: the chosen one filled in the first ink with the page's ink on it, the rest
/// the panel with a hairline.
private struct ChipStyle: ButtonStyle {
  let selected: Bool

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .role(WSTokens.Role.labelSm)
      .foregroundStyle(selected ? WSTokens.Color.page : WSTokens.Color.ink1)
      .padding(.horizontal, WSTokens.Space.controlXSm)
      .frame(minHeight: WSTokens.Space.hitSm)
      .background(selected ? WSTokens.Color.ink1 : WSTokens.Color.panel, in: Capsule())
      .overlay(Capsule().strokeBorder(selected ? .clear : WSTokens.Color.hairline1, lineWidth: WSTokens.hairline))
      .opacity(configuration.isPressed ? WSTokens.Motion.pressOpacity : 1)
  }
}

