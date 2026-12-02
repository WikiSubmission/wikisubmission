# @ws/reader

The Quran reader's own surfaces: the page sheet, the dock, a verse, a verse word by word, the
book, and the documents set as the book is (the introduction, the appendices and the bylaws, in
`src/document.tsx`). They are built from `@ws/ui` and `@ws/tokens` the way the primitives are,
and like them they may write raw design classes; an app may not.

## The boundary

A primitive any page could use lives in `@ws/ui`. A surface only the reader and its search need
lives here. Moving one across is a change of import path, nothing else. `src/index.ts` is the list
of what is exported; `docs/Rules/primitives.md` says what each is for.

These surfaces know no work's own rules, so a second scripture can use them: the app hands in
the footnote mark (a `Verse` without one shows its text as it is) and how a note's references
are found (`NoteLinks.references`). Nothing here imports `@ws/quran`.

## Styles

`src/styles.css` holds these surfaces' rules. It registers its own `src` with Tailwind
(`@source "."`), so importing it after `@ws/ui/styles.css` is the whole contract. Component rules
sit in the components layer, so a caller's utility class always wins; the few overrides that must
beat a child's utilities sit in the utilities layer at the end of the file.
