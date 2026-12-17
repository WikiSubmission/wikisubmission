# The Liquid Glass engine

The drawing half of Liquid Glass UI (https://liquidglass.onemorethink.dev, registry item
`liquid-glass`, v3.4), copied as published. Do not format or restyle these files: the look is in
their exact constants. Four things differ from the published copy, to be made again when it is
updated:

- A first line in each file that keeps our stricter type check off it.
- In `glass-layer.tsx`, one condition marked `LOCAL`: a host with the class `choice` takes its new
  color at once rather than fading to it, so a filter's fill and its words change together.
- In `engine.ts`, a constant and a condition marked `LOCAL`: glass melts only into glass on the same
  ground (`GROUND`: a scrolling row, the dock, a menu, a sheet, the navbar, or the page). A chip cut
  off at its row's edge still lay under the control beside the row and took half of that control's
  body, and the page's filters melted into the search open over them.
- In `engine.ts`, the light of a press marked `LOCAL` (`DARK_GLASS`, `glowLimit`): dark glass is lit
  by a small step. As published, a press took dark gray to a pale one under white words.

Nothing imports this folder but `packages/ui/src/liquid-glass.tsx`, `packages/ui/src/liquid-glass-kit.ts`,
`packages/ui/src/switch-glass.tsx` and `packages/ui/src/slider-glass.tsx`. The kit's own buttons,
menus and tabs, and the beta UI SDK they need, are left out on purpose: our primitives keep their
own markup, keyboard and names.
