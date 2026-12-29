# Transparency

What comes in, where it goes, and the records behind the organization, at `/transparency` (`/legal/transparency` redirects there).
Update this file in the same change that makes it stale.

## What it is

A Document on the Documents pattern (`docs/Rules/design-system.md`), its summary the header's
lede: Organization, a `Facts` table (name, EIN, tax-exempt status, contact, board); then
Financial statements, a row; then Legal documents, a row; then Bylaws, one sentence naming the
section of the bylaws that asks for these records. The rows are the
files in two public Google Drive folders, each tile one link opening the file where it is. The
date of incorporation is not among the facts. A fact's name stands on its value's first line
where the value wraps (`Fact` in `packages/ui`), as on every table of facts.

## Where it lives

- Route: `apps/web/app/transparency/page.tsx`, with `published-documents.tsx` for the list
  and its heading, `document-tile.tsx` for a file's tile and `folder-sheet.tsx` for the sheet of a
  whole folder.
- Content: `apps/web/content/transparency.ts`.
- Data: `apps/web/lib/transparency.ts` lists either public folder through the Drive API
  (`apps/web/lib/drive.ts`, with its test) with an API key, newest first, every page of the
  folder, cached an hour under the `transparency` tag, which `apps/web/lib/cache.ts` lists with
  the other content tags, so `/revalidate` clears them (`pnpm db prod:revalidate` after a rename
  or a new statement, if the hour is too long to wait). Variables:
  `GOOGLE_DRIVE_API_KEY`, `TRANSPARENCY_FOLDER_ID`, `STATEMENTS_FOLDER_ID`.
- Site map: the Nonprofit group (id `legal`) in `packages/site`, first in it, before the bylaws, the privacy policy and the terms.

## How it works

`DocumentPage` takes `append`, live content a section ends with by the section's id; Bank
statements (`bank-statements`) ends with the statements folder and Legal documents
(`legal-documents`) with the founding documents. The two ids are set in the content rather than
taken from the titles, so a retitled section keeps its list and its anchor. Both
rows are the `Shelf` at its `extraLarge` size, two wide tiles to the column, each the plain `TileLink`:
the tone alone with no pattern, tones in turn, the title in white on one line at the head and the
document glyph at the foot's trailing corner. The rows scroll freely. While a folder holds files,
its heading (`DocumentPage`'s `headings`) is the way to all of it, the title with the chevron at
the heading's scale as the Quran page heads a row, opening a sheet (`?open=statements`,
`?open=documents`) with a field over a grid of every tile that finds them by name or month.
Closing a sheet its heading opened goes back over that step, so Back then leaves the page;
one opened by its address is closed by replacing the address.
The route renders on every request (`dynamic = "force-dynamic"`), never at build: a page with no
dynamic input is otherwise rendered once at build, where the host's variables are absent, and
served as built until the next regeneration, so every deploy would reset it to "not connected"
for an hour. The listings stay
cached an hour, so a request costs one cached read; `/revalidate` clears them. Only an answer is
cached: a Drive request that fails or takes more than five seconds throws inside the cache, which
keeps nothing, and the page says the folder cannot be listed right now until the next request asks
again. An unset variable reads the same way. Either fault is logged once, from the library,
naming the folder and, for an unset one, the variable; an empty folder says the first file will
appear there. Nothing is uploaded or copied: each folder is shared with anyone who has the link, and the
page links to the files there. A statement is named for its month in Drive as `2026-04`, which
sorts the shelf newest first and reads on the tile as "April 2026".

## What it stores

Nothing.

## What it touches

Google Drive (read only, public files, an API key), `@ws/site` for the status and EIN.

## Decisions

- 2026-12-21: At the owner's request, the business address is no longer listed under Organization.
- 2026-12-16: At the owner's request the page carries a line under its title, as the policies
  do (`summary` in `apps/web/content/transparency.ts`), where a page of records had none.
