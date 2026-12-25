# The Liquid Glass engine

The drawing half of Liquid Glass UI (https://liquidglass.onemorethink.dev, registry item
`liquid-glass`, v3.4), copied as published. Do not format or restyle these files: the look is in
their exact constants. Nine things differ from the published copy, to be made again when it is
updated:

- In `glass-lens.tsx`, `optionSelector` includes segmented links. Modified clicks keep their browser behavior.
- In `glass-lens.tsx`, the handoff marked `LOCAL` keeps the fill at its old position until the
  canvas draws, blends the card over the track and changes the label state only at travel boundaries.
- In `glass-lens.tsx`, the light on the rim marked `LOCAL` does not lean to the pointer. `LiquidGlass`,
  the switch and the slider ask the same of the parts they use.
- A first line in each file that keeps our stricter type check off it.
- In `glass-layer.tsx`, the local rim setting skips the white line on pale controls on light
  surfaces. Dark and floating glass keep their rim.
- In `glass-layer.tsx`, one condition marked `LOCAL`: a host with the class `choice` takes its new
  color at once rather than fading to it, so a filter's fill and its words change together.
- In `engine.ts`, a constant and a condition marked `LOCAL`: glass melts only into glass on the same
  ground (`GROUND`: a scrolling row, what unfolds in place, the dock, a menu, a sheet, each glass bar and its separate panel,
  or the page). A chip cut off at its row's edge still lay under the control beside the row and
  took half of that control's body, choices unfolding over a page's buttons tore them the same way,
  and the page's filters melted into the search open over them.
- In `engine.ts`, the light of a press marked `LOCAL` (`DARK_GLASS`, `glowLimit`): dark glass is lit
  by a small step. As published, a press took dark gray to a pale one under white words.
- In `dom-snapshot.ts` and `glass-lens.tsx`, the icons marked `LOCAL` (`inlineUses`, `iconOf`): our
  glyphs are `<use>` of the page's sprite, which an icon copied into an image cannot reach, so every
  icon under the segmented lens or behind floating glass was blank. The drawing is copied in, loaded
  as the control mounts, and keeps its last picture while the next loads.

Nothing imports this folder but `packages/ui/src/liquid-glass.tsx`, `packages/ui/src/liquid-glass-kit.ts`,
`packages/ui/src/switch-glass.tsx` and `packages/ui/src/slider-glass.tsx`. The kit's own buttons,
menus and tabs, and the beta UI SDK they need, are left out on purpose: our primitives keep their
own markup, keyboard and names.
