# Bookmarks

What a reader keeps to come back to: a verse, a sura, an appendix or a Library work, on the site
and in the iOS app alike. Update this file in the same change that makes it stale.

## What it is

A bookmark is a kind and a reference in the site's own address for the thing, with an optional
note and optional tags. Anyone can keep them: a guest's stay in their browser, and on sign-in they
go up to the account, each keeping the time it was kept. Signed in, every change goes straight to
the account.

- **A verse** is kept from its actions: Bookmark in the menu at the end of a verse card's row
  and of the floating row Reading raises over a verse (Remove bookmark once kept), and the ribbon
  on the card in the verse's own sheet, which fills once kept; a second press removes it.
- **A sura and an appendix** are kept from Bookmark in their sheet's menu, which reads Remove
  bookmark once kept. Until the list is known the item is drawn disabled, as the ribbons are.
- **A Library work** is kept from the Bookmark button in the row under its title. It reads
  Bookmarked once kept.
- **Bookmarks** lists them in one list, the latest kept first, whatever each keeps, in sections by
  when each was kept (Today, Yesterday, Previous 7 Days, Previous 30 Days, then each month, as
  History groups its rows with `byWhen`). It is a sheet raised over whatever is open
  (`?open=bookmarks`), closing back to it, and a page of its own at `/quran/bookmarks`, both
  rendering one list. A row names what it keeps (a verse by its key and text in the reader's
  language, a sura and an appendix by their titles, a work by its title) with the day it was
  kept, opens it on a press (a verse in its sura, landing on it), and its menu removes it. A
  guest is told the list is this browser's, with Sign in. Nothing kept shows the empty cutout;
  an account's list that could not be read says so in the same place, never as an empty list.
  The page is out of search results (`index: false`). In the app the list is grouped, as
  the app's other lists are: each period's rows in one panel under its name.
- Keeping one on the site says so in a toast ("Bookmarked") with View at its end, which opens
  Bookmarks; the app raises its list at once instead. Removing one does neither. View raises
  the list as a sheet over the sheet the press was in, so closing it returns there; on the
  Bookmarks page itself, the sheets over it lower to the list. A press inside a sheet shows no
  toast (a dialog stands above it); its ribbon fills instead. A row in the sheet opens what it
  keeps as any link in a sheet does (`reading-modes.md`).
- **A note and tags** are changed together from a row: Edit note and tags in its menu on the
  site (a dialog, `BookmarkEditor`), Edit Note and Tags in its context menu in the app (a sheet). The
  note, then every tag in use to file it under or take it from, and a field for a new one; a
  new tag spelled as one in use but for case is filed under the one in use. A row shows its note
  and its tags beneath what it names.
- **The filter** narrows the list to one kind, All to begin with: on the site a row of chips
  over the list (All, then each kind kept, with their counts), in the app the system's filter
  button in the toolbar. Once some bookmark has a tag it narrows to one tag as well: a last chip
  on the site opening a menu of the tags in use with their counts, a second picker in the app's
  filter. A tag or a kind no bookmark holds any longer is All again.
- **The field** over the list finds a bookmark by its name, a verse's words or a work's title, its
  note or its tags: every word typed somewhere among them, accents and case aside, a tag's `#`
  set aside (`apps/web/components/bookmarks/find.ts`, with its test beside it), as the app's
  search of its bookmarks matches.
- **Selecting several**: the menu beside the chips chooses some or all of the rows shown and
  removes them at once, asked first. Only rows still shown count as chosen, so a filter changed
  while choosing never removes a row out of sight.
- The way there: the ribbon glyph at the trailing end of the Scripture bar and the Library bar,
  which raises the sheet; and the Bookmarks button under the Quran front's head row and
  Bookmarks in the account menu, which go to the page.

## Where it lives

- `packages/db/supabase/migrations/20261015110635_bookmarks.sql`: the table, its policy and the
  two functions; `packages/db/supabase/migrations/20261021155144_bookmark_tags.sql` adds the tags. `packages/db/scripts/sql/check-bookmarks.sql` proves them.
- `apps/web/lib/bookmarks/index.ts`: the shape (`Bookmark`, from `Row<"bookmarks">`), the kinds, the
  reference rule mirrored from the table's check, the tags' rule (`tidyTags`, mirrored from
  `set_bookmark`) and their counts (`bookmarkTags`), and the guest copy's reader
  (`parseBookmarks`), with its tests beside it.
- In the app: `apps/ios/WikiSubmission/Features/Quran/BookmarksView.swift` (the list and its
  filter), `apps/ios/WikiSubmission/Features/Quran/BookmarkEditor.swift`, and
  `LocalStore.Bookmark.tidy`, the same rule again.
- In the Android app: `Bookmarks.kt` (the kept list and its file, and the account's copy as the
  iOS app's `Bookmarks` keeps it, through `BookmarkAccount` in `Account.kt`),
  `BookmarksScreen.kt` (the list by period) and the toggles in `VerseSheet.kt` and the reader's
  bar. Verses and suras, with no notes, tags or filter yet (`docs/Features/android-app.md`).
- `apps/web/components/bookmarks/bookmarks.tsx`: `BookmarksProvider` (mounted once in the root
  layout, under `ViewerProvider`), `useBookmarks`, and `useBookmarksOpener`, through which the
  reader's frame (`apps/web/app/quran/_shell/reader-shell.tsx`) and the site's sheets
  (`apps/web/components/site-verse-sheets.tsx`) raise Bookmarks over what is open. With neither
  mounted it goes to `site.bookmarks`.
- `apps/web/components/bookmarks/bookmark-list.tsx`: `BookmarkList`, the one list the page and the
  sheet render, with the tag filter, the field and the choosing.
  `apps/web/components/bookmarks/bookmark-editor.tsx`: `BookmarkEditor`, the note and tags
  dialog. The sheet is the `bookmarks` kind in `apps/web/lib/reader/params.ts`, drawn by
  `apps/web/components/reader-sheets/sheet-content.tsx` and named by `sheetBarOf`.
- `apps/web/components/bookmarks/bookmark-toggle.tsx`: `BookmarkToggle` (the ribbon glyph, plain
  in a row of actions or glass in a sheet's bar), `BookmarkButton` (with its label) and
  `BookmarksBarButton` (the bars' glyph, through `SectionBar`'s `trailing` slot in
  `apps/web/components/section-bar.tsx` and in `apps/web/app/library/library-bar.tsx`).
- `apps/web/app/quran/bookmarks/`: the page. The route is the reader's `bookmarks`
  route (`bookmarksHref` in `apps/web/lib/reader/href.ts`) and `site.bookmarks` in `packages/site`.
- `apps/web/content/bookmarks.ts`: every word the feature says.
- `packages/quran`: `verseTexts(keys, translation)`, single verses from anywhere in the book by
  key, for the list.
- `packages/ui`: `BookmarkGlyph`, filled once kept.

## How it works

`BookmarksProvider` waits for the viewer. A guest's list is read from `localStorage`
(`ws.bookmarks.guest`), every read and write wrapped so a browser that refuses storage keeps them for
the visit. On sign-in, the browser saves the guest list under the account before clearing the
guest copy. If there is no room, the original stays put until a later sign-in. Each bookmark
goes through `import_bookmark` with its date, note and tags. Only the same account can retry a
failed upload. The browser then reads the account's rows newest first. If the first read fails,
the list stays unknown and the bookmark controls stay disabled until a later read succeeds.
A toggle changes the list at once and writes
through (`set_bookmark` or `remove_bookmark`); a write that fails puts that bookmark back as it
was. A note and tags changed go through `set_bookmark` with both, as they are, none included;
the dialog waits for the write and says so when it fails. An import keeps the account's
note and tags and joins the guest's to them.

On iOS, each retry checks whether the change is still waiting and reads the bookmark again.
An edit made while another bookmark uploads takes the place of the earlier edit.

The account's list is read again whenever Bookmarks opens, and when the page comes back into
view (`visibilitychange`, a page restored from the back-forward cache) or the window is focused,
at most once in 30 seconds, so a bookmark kept in the app or another tab or device shows without
a reload. No read starts while a write is on its way, and a read that began before a write is
dropped when it lands, so a change still being written is never undone by it. A guest's other
tabs write the same storage, and its `storage` event brings their changes into this one. The site
uses no Realtime. A toggle that keeps one offers Bookmarks from the provider's toast, so no caller repeats
it: through the opener a mounted reader frame registers, else by going to `site.bookmarks`. A
guest's copy that holds a reference the table would refuse, or a second copy of one, is dropped
as it is read, so what goes up is what the table takes.

The list reads what it names in the browser once the bookmarks are known: the verses' text in
one read of `quran_verses` (`verseTexts`) and the works' titles from `library_catalog`. Suras and
appendices are named from the lists the page or the reader's frame read on the server; over a
page outside the reader, the sheet reads them in the browser. The names last read stand
while a removal reads them again.

## What it stores

`public.bookmarks`, private runtime data, never copied by `pnpm db sync` (it is not in
`CONTENT_TABLES`) and never in a fixture:

| Column | |
| --- | --- |
| `id` | uuid, `public.uuid7()` |
| `user_id` | `auth.uid()` by default, `auth.users` on delete cascade |
| `kind` | `verse`, `chapter`, `appendix` or `work` |
| `ref` | a verse key `C:V` (sura 1 to 114, no leading zero, no verse 0), a sura's number 1 to 114, an appendix's number, or a work's slug (at most 200) |
| `note` | text, `''` by default, at most 2000 |
| `tags` | text[], `'{}'` by default: at most ten, each 1 to 40 characters on one line, single spaced and trimmed, no two the same but for case (`bookmark_tags_hold`) |
| `created_at`, `updated_at` | `now()` by default |

Unique on `(user_id, kind, ref)`, indexed on `(user_id, created_at desc)`. An account reads its
own rows (`Members read their own bookmarks`); no browser role writes the table. The writes are
two security definer functions, executable by `authenticated` alone, each raising `42501` "Sign
in to keep bookmarks." without a session:

- `set_bookmark(p_kind text, p_ref text, p_note text default null, p_created_at timestamptz
  default null, p_tags text[] default null) returns void`: keeps a bookmark or updates the one
  kept. A null note keeps the note there is (`''` on a new one), and null tags keep the tags
  (none on a new one); either given replaces it. Tags are tidied first (`bookmark_tags`: trimmed,
  single spaced, the empty and a second spelling by case dropped); one too long or an eleventh
  is refused, so the clients cut them first. `p_created_at` dates a new bookmark only, and a time ahead of
  now is taken as now. `updated_at` moves when the note or the tags change.
- `remove_bookmark(p_kind text, p_ref text) returns void`.

A malformed reference, an unknown kind or tags past the limits are a check violation (`23514`).

The browser's copy, under `ws.bookmarks.guest`, is a JSON array of `{kind, ref, note, tags, created_at}`
(`created_at` an ISO time; a copy without tags reads as untagged), the shape the iOS app keeps too.
The Android app keeps the same records under `bookmarks` in its kept file (`LocalStore.kt`), and
the changes the account has not taken under `bookmarks_pending`. At a sign-in its merge up is the
one above: each through `set_bookmark` with its `p_created_at`. It drops, as it reads, a record
the table would refuse and a second copy of one.

## What it touches

Accounts (`useViewer`, the session), the reader (verse actions, the sheet's menu through
`useSheetMenu`, the front page's Bookmarks button), the Library's work page and catalog,
the account menu, and the iOS app, which keeps the same shape on the phone
(`docs/Features/ios-app.md`).

## Decisions

- 2026-12-17: at the owner's request, the iOS app's list is grouped again, each period's rows in
  one panel with the periods set close: plain on the page it read as no list of the app's. It
  had been plain since 2026-12-06, when the grouped panels showed through the search field as a
  dark slab as they scrolled under it; that is to be looked for again on a phone.
- 2026-12-14: A guest's bookmarks join the account's at a sign-in without taking anything away
  (`import_bookmark`): one the account lacks is added, and on one both hold a different guest note
  is kept beneath the account's, the tags are joined within ten and the earlier date stands. Every
  add from the site and both apps goes through it; an edit still goes through `set_bookmark`, as the
  4.0 app's every write does. On the site the guest's list moves under the account as the import
  begins, so one that did not go up waits for that account and never reaches the next person who
  signs in on the browser. Bringing a shared browser's history into an account by choice, rather
  than at once, is still open.
- 2026-12-14: A device's store that does not read is moved aside (`local.json.unreadable`) and
  never written over, on iOS and Android, where it had been read as empty and replaced at the next
  save. On iOS a store protected until the first unlock is not written until it reads. Android's
  writes no longer throw on a full disk; the change holds for the launch and says it was not
  written.
- 2026-12-14: The site reads an account's bookmarks a page at a time, ordered by the time kept,
  then kind and reference, as both apps do: one read stopped at the API's thousand rows, so an
  account with more saw part of its list. Each bookmark's writes go one after another, and only
  its latest change is put back when its write fails, so an older failure never undoes a newer
  press, nor lands on another account's list.
- 2026-12-11: a row on the site has one control, a menu to change its note and tags or remove
  it, as a History row has one, and each period's card drops its column head: two buttons on
  every row left a verse's words a narrow column on a phone.
- 2026-12-10: the Android app keeps the account's bookmarks as the iOS app does: pending changes
  sent at a launch, a sign-in and a returning connection, the phone's cleared at a sign-out. A sign-in sends every one on
  the phone up, as the site's guest copy goes, since the phone holds only a guest's then.
