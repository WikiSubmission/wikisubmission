# The Liquid Glass engine

The drawing half of Liquid Glass UI (https://liquidglass.onemorethink.dev, registry item
`liquid-glass`, v3.4), copied as published. Do not format or restyle these files: the look is in
their exact constants. Three things differ from the published copy, to be made again when it is
updated:

- A first line in each file that keeps our stricter type check off it.
- In `glass-layer.tsx`, one condition marked `LOCAL`: a host with the class `choice` takes its new
  color at once rather than fading to it, so a filter's fill and its words change together.
- In `engine.ts`, one condition marked `LOCAL`: glass in a scrolling row (`.rail`) never melts into
  glass outside it. A chip cut off at the row's edge still lay under the control beside the row, and
  took half of that control's body.

Nothing imports this folder but `packages/ui/src/liquid-glass.tsx`, `packages/ui/src/liquid-glass-kit.ts`,
`packages/ui/src/switch-glass.tsx` and `packages/ui/src/slider-glass.tsx`. The kit's own buttons,
menus and tabs, and the beta UI SDK they need, are left out on purpose: our primitives keep their
own markup, keyboard and names.
