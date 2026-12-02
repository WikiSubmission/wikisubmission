# @ws/ui

Every primitive the apps compose with. Built only from `@ws/tokens`; no app imports a raw class.

## The rule

A variant lives here, never in an app. If a screen needs a new look, add the variant to the
primitive and give it a name from the token manifest, so autocomplete lists the vocabulary and a
manifest change is a type error. `docs/Rules/primitives.md` says what each primitive is for and
`docs/Rules/design-system.md` says how they behave.

## What is exported

`src/index.ts` is the list. `LinkProvider` is the one thing an app hands the package: its
router's link, once at the root, and the addresses that are not pages; every primitive that goes
somewhere renders it for an `href` inside the site (`src/link.tsx`). `cn` merges conflicting utilities across every scale the manifest
names, so a caller's class wins over a primitive's (`src/cn.test.ts` holds it to that). `VStack` and
`Text` take a `width` from the manifest's screen set; nothing else caps a width. The reader's own
surfaces (the page sheet, the dock, verses, words and the book) live in `@ws/reader`.

Nothing only the package uses is exported: a glyph, a helper or a props type. If an app needs
one, export it in the same change that uses it.

The words a primitive says on its own (Close, Clear, Footnote 3) live in `src/copy.ts` as
`UI_COPY`, so the reader's twin of a primitive says the same; a label prop still overrides one.

## Styles

`src/styles.css` holds the primitives' rules and registers this package's `src` with Tailwind
(`@source "."`, relative to the sheet), so importing it once, after `@ws/tokens/css`, is the whole
contract. An app never names a path inside the package.

## Assets

`assets/figures` and `assets/artwork` are served through the package's `./assets/*` export.
The motifs in `assets/artwork` are drawn nowhere and kept as media; `docs/Rules/artwork.md` has
the house style and the naming standard. `src/images.d.ts` types an imported image the way Next
does, so the package typechecks the covers' map on its own.
