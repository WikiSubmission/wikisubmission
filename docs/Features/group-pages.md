# Group pages

The website has a page for each group in the navigation. Update this file when those pages change.

## What it is

The Scripture heading names the Old, New, and Final Testament. The page opens the Quran, then offers SubmissionAI, the apps, and topics.
Music is a group of one page, so its word in the navbar goes straight to `/music`.
`/media`, the page it will share once the archive is built, redirects there for now (a 307).
Nonprofit at `/nonprofit` has who we are as its header's lede, one paragraph in our own voice:
what we make, that it is free, and who answers for the work. Then everything in the group as
compact cards, each with a name and description. The particulars
(status and EIN) stand in the footer, on Transparency and on Donate. Donate and Contact are also listed in Nonprofit, after Bylaws, and then the policies
of the footer's Legal group, which is part of it (`partOf`, `partLinks`).
Brand at `/brand` is one of Nonprofit's pages, after the Listing standard, and open to everyone.
It opens on the name with the mission beneath it and the mark on a light ground, on a dark one
and with none; then the colors, the type and the primitives that ship, drawn from the manifest.
Each chapter is a stripe of the page under a title at `title` size and one line (`Lede`) that
alludes to what holds for it; a specimen is its name and the thing itself, with no small print.
It is also the gallery `docs/Rules/primitives.md` asks a new primitive to appear in, and that
document holds what each is called with. The apps do not list Nonprofit's pages, so it is the
site's alone.

## Where it lives

- `packages/site/src/index.ts`: `home` on a `SiteGroup`, the group's page. A test holds it to a
  path of its own that no other group and none of its links share.
- `apps/web/components/group-directory.tsx`: `GroupDirectory`, the shared directory cards.
- `apps/web/app/scripture/page.tsx` and `apps/web/app/nonprofit/page.tsx`: the pages.
- `apps/web/lib/site-groups.ts`: `homedGroup`, a group by id with its page, which fails the build
  when the site map loses either. Scripture, Nonprofit and the scripture bar read it.
- `apps/web/lib/legal.ts`: `LEGAL_INDEX`, Nonprofit's page, which the documents' trails open on.
- `apps/web/app/brand/page.tsx`: the Brand page; a chapter is a file under
  `apps/web/app/brand/_chapters`, listed in `CHAPTERS` (`parts.tsx`), and the demos that hold
  state are in `apps/web/app/brand/demos.tsx`.
- `apps/web/next.config.ts`: `/legal` redirects to `/nonprofit`.

## How it works

- A note below the Quran card says the Old and New Testaments are coming soon.
  It has no link and disappears when the Bible goes live.
- In the same section, Scripture has SubmissionAI as the home page has it
  (`AskSection` in `apps/web/components/ask-section.tsx`): the way into the chat and the day's
  questions, shown only where the AI is configured.
- Apps follows in the same section. Its heading is plain text above the store buttons
  (`AppButtons`). The navbar still links to `/apps`.
- The second section shares the Library's topic shelf (`apps/web/components/book-shelves.tsx`).
  It draws from topics with published passages. The Topics heading opens the full directory.
  If no passages are available, the shelf stays hidden and the Quran remains available.
- Each live destination gets one card with its name and description from the site map.
  The description uses `subhead` below the title. Reading shortcuts stay on the Quran page.
- A card with a painting takes the full row. The Quran uses the open book from its introduction.
  The painting fades into charcoal beside the title, or below it on a phone.
  This directory is web only. Both phone apps have their own Quran navigation.
- Other cards use a `TileLink` with pixels drifting behind the words
  (`TileField`), the tones taken in order so
  neighbors differ: the name in `title` and its description beneath. A
  planned link is not shown until it is live. Two columns from the narrow breakpoint, one on a
  phone. `compact` sets an index of documents (Nonprofit, Donate's records): shorter tiles of the
  tone alone, without the drifting pixels, the name in `heading`, and the small glass chevron at the
  bottom trailing corner that a vicinity's communities carry (`OpenMark`); `lg` gives a full-width page four to
  a row on a wide desk.
- The navbar's group with a `home` links to it. Its chevron button opens the group's panel
  and moves focus to its first link (`docs/Features/navbar.md`). The phone's menu links the
  page from the group's heading.
- The footer titles the group with its page on a desk and lists it first, as Overview, in the
  phone's folded group. The legal documents and Donate share a section bar that links back to the group.
- The pages-sitemap lists every group's page. `apps/web/app/site-routes.test.ts` fails when a
  group's page has no route, and the smoke suite checks the `/legal` and `/media` redirects and looks for links to the Quran and a Library work inside the main content of their pages.

## What it stores

Nothing. The cards are the site map's links.

## What it touches

The navbar, the footer, the section bar, the pages-sitemap, and the legal documents' breadcrumbs.

## Decisions

- 2026-12-29: At the owner's request, the brand page is open to everyone and listed in Nonprofit.
  It was the developers' gallery, behind a sign-in and out of the index. Its header names the
  place and its chapters are the page's stripes, each under a strong title and one line, in place
  of a row of chips. A first pass set it as a document, with the contents beside a narrow column
  of specimens under small titles, each with its code line and a caption; the owner found that
  cramped and wordy, so the code lines and captions are gone and the specimens have the page's
  width. The mark shows on a light ground, on a dark one and transparent. Also gone: the line "A
  quiet library for the message of God" and the philosophy beneath it (the mission stands
  there), the chapter of figures no page draws, the Bars specimen, and Rashad Khalifa's name on
  a sample account; the sample people carry plain invented names. `Bars` still draws the AI
  panel's two charts, and the figures' files stay.
- 2026-12-18: At the owner's request, Nonprofit's cards are compact, carry no date and no pixels, and its
  organization section is gone; who we are is the header's lede, in place of the group's
  description.
- 2026-12-18: Apps joins the Quran and SubmissionAI in the first section. Topics follows in its own section.
- 2026-12-16: At the owner's request, the navbar's Media is Music, straight to its page, and
  `/media` redirects there until the catalogue grows. The redirect is temporary, so no browser or
  search engine keeps it.
