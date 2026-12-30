# Android

How a screen of the Android app is decided. The design system (`design-system.md`) holds; this
says what it means on an Android phone. Short enough to check a screen against before building it.

This document was written with the first build, before the owner had seen it. The owner's
review found that build's look off and set the direction in the first section. The frame, the
bars and the surfaces below are brought in line; the rest still describes the first build and
is rewritten as its screens are.

## One product on three platforms

- The iOS app is the model: which screens there are, what each holds and in what order, how it
  looks and how it is used. `ios.md` is its standard, and a screen here is checked against its
  iOS counterpart side by side.
- The site and the feature documents say what a thing means and what it is called: the names,
  the copy, the links, the rules of the data.
- It is built natively, and Android keeps what the system itself owns: Back, text selection,
  the share sheet, the keyboard, the screen reader, the system's font size.
- A difference from the iOS app is a decision, written in the feature's document with its
  reason. The fewer the better: the aim is that a feature needs no handling of its own on each
  platform. Never the site's chrome.

## The system carries navigation

- The rooms stand behind the iOS app's tab bar, in its order, Explore first. Each room keeps its
  own stack, the room's front at its foot. The system's Back steps to where the reader came
  from, then from another room's front to Explore, then out of the app.
- Each room uses `RoomStack`. A page and its top bar move together toward the start of the
  line, reversing on Back. Switching tabs changes the selection in place. Keep the bottom bar
  outside the stack and leave the Back gesture to Android.
- A sura opened over a sura takes its place, so a run of next suras, or a link that arrives
  while one is open, leaves the reader in one Back.
- A room's bar is its title large at the leading end and the avatar at the trailing end, which
  opens Settings, the room's buttons in one capsule of glass between (`RoomBar`). A pushed
  screen's bar has Back as a round glass button and its name beside it (`StackBar`). The
  content does not repeat the name. A name that leads to its siblings (a sura's) opens them in
  a popover where it stands; a screen's options are one More menu. A popover is solid glass,
  since nothing on Android blurs what passes beneath.
- A study is a modal bottom sheet. Back closes it before it moves the stack.
- A room with no screen yet keeps its tab and says in one line that it is not on Android yet.
  Inside a room, only what exists is shown: no row and no link to a screen not built.

## Text is the object

- A verse in the reader is one card: its number small in the third ink on a row of its own over
  the text, the text at the verse role across the card, the Arabic beneath from the right in the
  Quran face, the footnotes under the card in the subhead. A section's subtitle separates sections, centered, in the accent. This is the iOS
  reader's hierarchy.
- A tap on a verse washes it and raises its sheet. The sheet holds the verse again, where its
  words can be selected with the system's own handles, and the actions as chips.
- Sharing is the system's share sheet with plain text. Copy goes to the system's clipboard.
- A label is never cut. Actions that do not fit one row wrap to a second.

## Values

- Every color, size, space, radius and type role is read from `WSTokens`, generated from
  `packages/tokens/tokens.json`. `pnpm check` fails on a size or a color written in a screen.
- Type is called by role through `RoleText`, in sp, so the system's font size scales it. A role
  takes its `phone` role below the `md` breakpoint's width.
- Material's components that stand on their own (a sheet, a chip) are drawn in the tokens'
  tones (`WSTheme`). The bars and every surface are the app's own, from `design/`. The
  wallpaper's colors are not taken: the accent is the brand's.
- Every surface goes through `design/Surfaces.kt`, as the iOS app's go through `Glass.swift`: a
  card is the site's `card-surface` with its lift, what floats is the glass tone with its
  stroke and lift, and nothing else takes a shadow.
- A row that acts takes `rowPress` (`design/Press.kt`), so its highlight is rounded; never a bare
  `clickable` on a row.
- A sheet takes `Sheet` (`design/Sheet.kt`) at the heights the iOS app gives the same sheet
  (`Detents`), never the height of what it holds, and its bar `SheetBar` (`design/Bars.kt`), so
  its title stands at the middle whatever either end holds.
- What stays still under a room's title, as Search's field and its results' chips, stands in the
  bar's `below` slot (`RoomBar`, `StackBar`), on the bar's ground. The bar ends in a clean edge, with no fade
  beneath it, and lists scroll under it.
- A grouped list, as the iOS app's inset grouped `List`, takes `GroupedSection` and `GroupedRow`
  (`design/Grouped.kt`) on `groundOfGroups`.
- A person is drawn by `Avatar` (`features/account/Avatar.kt`), wherever they show; a picture from
  the network loads through `rememberRemoteImage` (`design/RemoteImage.kt`).
- A floating action without the accent is `GlassAction` (`design/Shelf.kt`), `large` for one that
  spans its row, as a sign-in's.
- Use `SectionHeader` in `design/Shelf.kt` for a shelf. Its optional `more` opens the
  full list from the title. Keep the forward chevron with the name. The trailing
  actions share a row with `WSTokens.Space.xs` between them and a larger gap to the
  title. Keep each touch target intact. Use `FoldTitle` for a section that opens in place.
- A chevron is one of the app's four (`chevron_up`, `chevron_down`, `chevron_forward`,
  `chevron_back` in `res/drawable`), drawn as the system's are on iOS and as wide as the close
  glyph, so a step in a bar, a row's disclosure and a fold's title read the same size; never a
  Material expand or arrow glyph beside them.
- A row of choices among sets takes `Chip` (`design/Chip.kt`), and a search its `SearchField`
  (`design/SearchField.kt`), which on a page opens from a magnifier in the bar and stays there
  (`design/BarSearch.kt`); a list made to be searched, as Bookmarks and History, keeps its field in
  the bar (`BarField`); a menu's rows take `MenuSection`, `MenuChoice` and `MenuDisclosure`
  (`design/Menu.kt`).
- Both appearances follow the system. Check a screen in each.

## Before a reading screen is settled

Open a real sura, with its Arabic, subtitles and footnotes, on a small phone with the system's
font size at its largest, in both appearances, and step through it with TalkBack. A subtitle is a
heading to the screen reader; a verse's card is read whole, number first; every glyph that acts
has words.

## Words

The words are string resources in `strings.xml`, the site's own words for the same thing
(`voice.md`). No exclamation marks, no dashes.
