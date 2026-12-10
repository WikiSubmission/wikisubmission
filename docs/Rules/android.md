# Android

How a screen of the Android app is decided. The design system (`design-system.md`) holds; this
says what it means on an Android phone. Short enough to check a screen against before building it.

## Three sources, one job each

- The iOS app says what a person can do on a phone: which screens there are, what a verse's
  sheet offers, what a row holds, in what order. `ios.md` is its standard.
- The site and the feature documents say what a thing means and what it is called: the names,
  the copy, the links, the rules of the data.
- Android says how a control behaves: Back, the bar, a sheet, selection, sharing, the keyboard,
  the screen reader. Where Android has a shape for the thing, take it, as the iOS app takes
  Apple's.

Carry over the concepts and the reading hierarchy. Never carry over a control because iOS draws
it that way, and never the site's chrome.

## The system carries navigation

- One activity, one stack, the room's front at its foot. The system's Back steps to where the
  reader came from. From a screen a link opened it steps to the front before it leaves the app.
- A sura opened over a sura takes its place, so a run of next suras, or a link that arrives
  while one is open, leaves the reader in one Back.
- The top bar names the place: the name over where it stands ("The Heifer" over "Sura 2"), the
  Up arrow at its start. The content does not repeat it.
- A study is a modal bottom sheet. Back closes it before it moves the stack.
- Only what exists is shown. A room with no screen yet has no tab, no row and no link.

## Text is the object

- A verse in the reader is one card: its number small in the third ink, the text at the verse
  role, the Arabic beneath from the right in the Quran face, the footnotes under the card in the
  subhead. A section's subtitle separates sections, centered, in the accent. This is the iOS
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
- Material's components are drawn in the tokens' tones (`WSTheme`), so a bar, a sheet or a chip
  needs nothing set where it is used. The wallpaper's colors are not taken: the accent is the
  brand's.
- Depth is tone and hairlines, as everywhere: a card is the card's tone inside a hairline, and
  nothing takes a shadow or a tint for its height.
- Both appearances follow the system. Check a screen in each.

## Before a reading screen is settled

Open a real sura, with its Arabic, subtitles and footnotes, on a small phone with the system's
font size at its largest, in both appearances, and step through it with TalkBack. A subtitle is a
heading to the screen reader; a verse's card is read whole, number first; every glyph that acts
has words.

## Words

The words are string resources in `strings.xml`, the site's own words for the same thing
(`voice.md`). No exclamation marks, no dashes.
