# Geometry

Line patterns drawn from nineteen, in six tones, that tell cards apart. Update this file in the same change that makes it stale.

## What it is

Six patterns: the nineteen-pointed star {19/7} with its rings, nineteen quarter rings, nineteen
rays, a rosette of nineteen circles, nested diamonds, and waves. Six tones: indigo, teal, sage,
amber, rose, plum. A seed picks the pattern, the tone, and which corner it sits in, so a page of
cards reads as many while each card always looks the same. Two intensities: `fill` paints the tone
across a tile with the lines in white and a sheen, for white words; `line` keeps the card surface
and draws the lines alone in the tone, faintly, in a corner.

## Where it lives

- `packages/ui/src/geometry.tsx`: `Geometry` and `TileLink`.
- `packages/ui/src/geometry-drawings.ts`: the drawings, their masks and `geometrySvg`, free of
  React so `geometry-drawings.test.ts` can hold the stylesheet's masks to them.
- `packages/ui/src/geometry-seed.ts`: `geometryFor` and the kind, tone and corner lists, apart
  from the drawings so `geometry-seed.test.ts` can pin what a seed picks.
- `packages/ui/src/styles.css`: the mask layer, each pattern's mask (`.geometry-art-<kind>`), the
  two intensities, the hover.
- `packages/tokens/tokens.json`: `tile-indigo` to `tile-plum`, each deep enough for white words
  at the `heading` role.
- Web: `fill` on the Quran front page's tiles, the home's doors, the communities pages, the
  Library's work cards, and the dashboard's tiles and panels; `line` is shown in the brand gallery
  and used by no page today.

## How it works

Each pattern is an SVG string computed once at module load and used as a CSS mask, so a card
costs one element however many lines it has, and the tone is a custom property painted through
the mask. A card names its pattern by class and the stylesheet carries each mask once, so a page
of tiles does not repeat a drawing in every tile's markup; after a drawing changes, its rule in
`styles.css` takes the new value, which the test names. The seed is hashed with FNV-1a. The host is `relative isolate` with its radius; the
pattern clips itself, so the host can grow with its words and keep its focus ring.

## What it stores

Nothing.

## What it touches

`Shelf`, which holds rows of tiles, and `Avatar` and `MemberCard`, which take their tone from
the same pick.

## Decisions

None yet.
