# Artwork

How images are named, generated, stored, and referenced. The motifs' catalog, each with its
final prompt, is `docs/Design/ARTWORK_CATALOG.md`, kept as their record.

## Naming standard

```
<family>-<visual>-<WxH>[-vN]
```

- **family**: `motif` (a generated object on transparent ground, laid over a tile), `cover` (a
  painted portrait poster with no words, a sura's and later a document's, in `assets/covers`;
  its standard and prompts are `docs/Design/COVERS.md`), `track` (a square cover drawn for a track,
  kept under its own id in the `music` bucket and not in git; Track covers and reciters' pictures, below), `figure` (the line figures in
  `assets/figures`), `icon`. New families are added here first.
- **visual**: what the picture is or where it stands, lowercase and hyphenated. Sub-families
  are part of the visual: `theme-mercy`, `prophet-moses`.
- **WxH**: the stored pixel dimensions, exactly (`512x512`).
- **-vN**: only when two or more variants of one visual coexist. The first carries no suffix.
  A regenerated replacement keeps the name and the old file is gone; git has it.

Example: `motif-prophet-noah-512x512`.

The same name is the file, the manifest entry, and the catalog row. No surface draws a topic's,
theme's or figure's motif since 2026-11-29, and their typed map and generator went with them on
2026-11-30: the files, the manifest and the catalog stay as media, referenced by no code.

## Generated on the dashboard

Graphics were made with the dashboard's Graphics tool, from prompts kept in `graphics_prompts`
rather than in this manifest, and are kept in the public `artwork` bucket. They are referenced
by their public link (a card's through `TileLink`'s `backdrop`). The tool is removed for now
(`docs/Features/graphics.md`); the rules below govern the pictures it left and any made again.

### Graphics on a page

A graphic (the default variant of the Graphics tool) is a painting that stands on a public page, usually between two sections. It is not
behind words and not a figure, so these rules govern it.

- **Where.** On pages that are rooms, not documents: the home and the Quran front page. Never in the legal texts, the bylaws, the transparency page or the policies (a
  document is plain words), and never in the dashboard. At most one between any two sections, and
  not beside a figure from `assets/figures`: a section has one picture.
- **How it stands.** A picture at the card radius (20) in the page column or `VStack
  width="reading"`, solid, no shadow, no words over it, never a backdrop to text. It is the same
  in light and dark, so it carries its own deep ground; at the card radius it reads as a framed
  picture on either page, never as a slab bled to the edge. The page may crop it to a strip: the
  prompt keeps the subject in the middle 60 percent of the height and 80 percent of the width.
- **Transparent.** A graphic may keep only its full-color subject on a transparent ground (the
  tool's Transparent switch). It has real alpha around and between its painted-paper forms, with
  no cream backing, sticker rim, haze, glow or drop shadow. The Graphics tool shows it on light
  and dark grounds side by side without changing its colors. Place one where it can sit directly
  on the band or page, never over text or another picture. A stored transparent file has
  `-transparent` in its name.
- **First use.** The home's beliefs (`apps/web/content/beliefs.ts`, shown by
  `apps/web/components/beliefs.tsx`): each belief has a transparent ink drawing
  beside its verse number, above the title in the trailing third of the card.
- **Accent.** Each palette is full color, but one family still leads it. Choose a palette that
  differs from the page's accent moment; violet and rose are the loudest, while indigo, sage and
  plum sit more quietly.
- **Accessibility.** It is decoration: `alt=""`. If a picture ever carries a fact, the fact is
  also in the words. Reduce Motion needs nothing, since it never moves.
- **Weight.** One kept WebP is a few hundred kilobytes at 1536 wide. Load it lazily, give the
  image its width and height so the page does not jump, and never use one above the fold of the
  page's first screen.
- **Where the link lives.** A kept link is a public address in the backend's bucket, and it
  differs between local and production. A page names it in `apps/web/content` as data, from the
  production bucket, and the surface falls back to no picture when the address is missing.
- **Content.** The art direction never depicts God, messengers, angels or prophets, draws people
  only as the anonymous figures below allow, and paints no words, so the same picture serves every
  language of the site. Each section's picture
  is directed by what the section means, and two sections on a page should not look like one
  template.

### What the generated set holds to

The look (since 2026-10-14): a rich editorial illustration with a tactile, hand-made finish.
Painted-paper layers and matte gouache build the large forms; dry colored pencil and a few crisp
ink marks carry the close detail. Warm directional light meets deep colored shadows, subtle paper
grain and a full mineral palette. It is polished without becoming glossy, plastic, photoreal,
cartoonish or generic stock art.

The filled variants use the whole frame: Page graphic for a standalone picture, Backdrop for a
picture with a calmer low-contrast area behind copy. Transparent keeps the same full-color
language but isolates the subject with real alpha. All are Graphics, share one history and one
house style, and retain their variant on the run only for layout and filtering. The default palette
is indigo with lapis, teal, parchment, saffron and terracotta; each other `tone-` row is likewise a
complete palette rather than a single cast.

People: include them when the maker's direction calls for them. Keep them anonymous and natural,
usually seen from behind, in profile at a distance, or small in the wider scene; never use an
identifiable face or third-party likeness, and never imply that a figure is a messenger or prophet.
There is no recurring figure.

- One house prompt and every variant beneath it: a new use is a variant (a row under the house prompt),
  never a new style. A shared part is written once and named in braces.
- Every image has a full palette (the `tone-` rows: graphite, violet, indigo, teal, sage, amber,
  rose, plum), with a leading family, supporting hues and a small warm or cool counterpoint.
- Variety comes from the maker's creative direction and sets of layout and surface-treatment
  choices, not from rewriting the house style per image. Specific requests for setting, subject,
  materials, light, point of view and placement carry through to the image model.
- The subject follows the creative direction. Do not replace a named scene with a generic symbol.
  Abstract ideas may use a grounded scene, natural form or familiar object when the relationship
  makes the meaning clear. Anything about God, a messenger, prophet or angel is never depicted.
- Never add identifiable faces, third-party likenesses, religious symbols the maker did not ask
  for, text, captions, logos, signatures or watermarks. A picture must plainly be about its topic;
  one that would suit any topic is wrong. Say "no text" outright and never put the brand's name in
  text the image model reads: it paints what it is told about.
- Say where the subject falls, in percentages, and keep it clear of the crop.
- Review against the real tile. When a pass fixes something, add a dated line to the feature's
  decisions saying what the earlier pass got wrong, so the next prompt learns from it.
- Do not paint what the geometry or a backdrop can draw, and do not draw what needs a painting:
  the patterns and accent backdrops are code; a picture with a subject is generated.

### Track covers and reciters' pictures

A track's cover is a variant of the one house look, made on the dashboard as the track is
(`docs/Features/music.md`), so the catalog reads as one set however many people add to it.

- **The look is one prompt**, `artwork-look`, sent to the image model word for word. A sound adds
  its palette, light and materials after it and nothing else, so a sound's covers are a family
  within the house. `artwork-subject` directs the scene. Both are edited on the dashboard.
- **The scene is chosen for the track**, one plain subject in the middle of a filled square, simple
  enough to read at 44. It is told the scenes already drawn for that sound, so no two repeat.
- **The first live track in a sound is its reference**: its cover is given to the image model for
  the ones after, to match the hand, palette and light of, never the scene.
- **Without a picture** a track wears its sound's line drawing (`Artwork`'s `drawing`) on the
  dashboard and the usual stand-in for listeners. A cover is never needed to go live.
- **A reciter's picture** is one standard picture filled in, never a scene of its own
  (`docs/Features/quran-data.md`): a person reciting, seen from the side in cut paper with a blank
  face, the voice opening from the mouth. The view, the crop and the paper never change. Three things
  do, each given in turn so that no two reciters look alike: the person, a man or a woman by whose
  voice it is, what the voice is made of (arcs, ribbons, rays, dots, leaves), and the colors. The first
  two are lists in `artwork-reciter`, which is sent to the image model word for word and alone.
- **Its colors are put in by code**, never asked for: the picture is drawn in gray and takes a pair of
  the tiles' own tones (`RECITER_COLORS` in `packages/db/supabase/functions/ai/finish-picture.ts`), the
  first pair no other reciter wears. It is drawn beside no other picture. Shown one of the set, the
  model copied its color and traced its head, whatever it was told to change.
- It is not a likeness, and the studio is never given the name; a real reciter's photo is added by hand.
- **Every picture is trimmed.** The image model leaves a white margin whatever it is asked, so the
  service cuts it away before a cover or a reciter's picture is kept.
- Everything under What the generated set holds to applies: no words, no faces, nothing about God,
  a messenger, a prophet or an angel depicted.
- The model and its request are in `packages/db/supabase/functions/ai/elevenlabs.ts`, the scene in
  `packages/db/supabase/functions/ai/artwork.ts`. Neither knows of music, so another section's
  pictures are asked for the same way.

## Where assets live

- `packages/ui/assets/artwork/`: the motifs, kept and drawn nowhere, one WebP with alpha per
  asset at 512 square, and `artwork.json`, the manifest with a frame per family and each item's
  family, visual, generation size, use and subject.
- `docs/Design/ARTWORK_CATALOG.md`: one row per motif with the exact prompt it was drawn from.

## Motifs

Kept as a record of how they were made. One object alone, no ground, backdrop, shadow or glow,
photographed, never illustrated or rendered: true colors, real materials and their wear, a
subject a camera could shoot (a fig branch, a carved model ark). It filled most of the frame,
whole, with a clear margin on every side, and the tile set it in its bottom trailing corner,
under the title at the top, on the tile's own tone. The subject related to the title literally
and simply, an object anyone would name. No text, no letters, no calligraphy, no people, no
faces, no hands, no religious symbols, no frames or borders, no third-party likenesses. These
rules are the family's text under `frames` in the manifest.

They were drawn by `pnpm artwork` with OpenAI `gpt-image-1` at 1024 square on transparent
ground and stored at 512 square. The script, its typed map (`@ws/ui/artwork`), the tile's motif
slot and CI's check of them were removed on 2026-11-30, when nothing drew a motif any more; git
has them should motifs return.
