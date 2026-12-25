# Bylaws

The bylaws of the organization, set on the site as a founding document is set, at `/bylaws` (`/legal/bylaws` redirects there).
Update this file in the same change that makes it stale.

## What it is

The bylaws as the working final for the board: eight articles on the foundation, the board of
directors, decisions, officers and delegation, money and conflicts of interest, publications,
technology and personal data, accountability, records and continuity, and amendment and
dissolution. Article 1 is the foundation; the rest is the machinery that keeps it, and a rule
stands once, in the article that owns it. The text is kept to principles and to what the board
can keep every year; operating detail belongs in a board policy. The draft is the board's own,
revised against the filed articles and the IRS determination letter, and is not adopted until
every director has signed the same dated text.

## Where it lives

- Route: `apps/web/app/bylaws/page.tsx`, under the Nonprofit group's section bar.
- Content: `apps/web/content/bylaws.ts`: `BYLAWS`, with the recital, the articles and their
  sections, each section its `rule` in a sentence and the `points` that follow from it. No status line stands beneath the title; the adoption rows at the foot say where it
  stands.
- Adoption: `DocumentSignatures` (`apps/web/components/document-signatures.tsx`), the rows every
  signed document closes on, read through `apps/web/lib/signatures.ts`. The Listing standard
  closes on the same rows (`docs/Features/legal-policies.md`).
- Site map: the Nonprofit group (id `legal`) in `packages/site`, after Transparency; the group's page at `/nonprofit` lists it.
- Setting: the document primitives from `@ws/reader` (`Document`, `DocumentBlock`,
  `DocumentHeading`, `DocumentParagraph`, `DocumentList`, `DocumentItem`), shared with the
  Quran's `DocumentBody`. The page writes no `document-*` class; their rules live in
  `packages/reader/src/styles.css`.

## How it works

The page is a `Page` at reading width, so the title band and the column share one measure, with
the meridians behind the header as every page header has. The column is the reading register:
the voice face, justified and hyphenated, with a drop initial on the recital; the article's number
in small caps centered above its name; each section's number and name a plain subheading (a
label in the primary ink, in its own case), its rule one
paragraph beneath and its points a list lettered a, b, c, so the heads and rules alone give the
document's shape and a point is cited as Section 2.3(b); the founding principles before a contents of the
articles as `Row`s with a dotted leader to each article's section range; then the Adoption of
bylaws area at the foot, a row per director with Pending at the trailing edge, which closes
the page. The text's date stands in the rail, linking to the file's history (`historyHref` in
`components/document-page.tsx`, as the policies link theirs). Every article and section is a hash anchor that clears the two bars.
The breadcrumbs come from `apps/web/lib/legal.ts`, named as the site map names the group.

## Signatures

A signed document is an entry in `SIGNED_DOCUMENTS` (`apps/web/content/signed-documents.ts`): its
key, its address, the date of its text and the words above its rows. A new one is an entry there
and `<DocumentSignatures document="key" />` at its foot; no migration.

- A director is an account with the board role. `document_signers(document, version)` gives
  every director with the moment each signed that dated text, or null, the mark each drew and
  the day each gave, and anyone who signed it and has since left the board. It is public.
- A director signs on the dashboard's Signatures page (`sign_document`), as themselves, for the
  text as the registry dates it: they draw their signature and give its day. The mark is kept as
  the path it traced (`document_signatures.mark`, moves and lines in a 300 by 100 box), so it is
  drawn in the page's ink in either appearance (`SignatureMark`), on the dashboard and at the
  foot of each signed document with its day beneath. A second signing replaces the first.
- Any director can clear a document's signatures, every text's at once
  (`clear_document_signatures`), from Remove all signatures, in the menu beside the document's name.
- A signature is for one dated text. When a document's `updated` date changes, every row reads
  Pending again; the older signatures stay in the table under their date.
- A page shows a row a director: the name the account gives, then Pending or "Signed" and the
  day. Where the database names no director, or cannot be read, the directors of record
  (`DIRECTORS` in `apps/web/content/transparency.ts`) stand, every one pending. A director with
  no board account is therefore missing from the rows once any account holds the role.
- The read is cached under one tag (`SIGNATURES_TAG`), which a signing clears, as does a change
  to a member's role or name on the dashboard, so a new director shows at once.

## What it stores

`document_signatures`: the document's key, the date of the text, the signer and when. No role
reads the table itself (`pnpm db check signatures`).

## What it touches

The reader package's document primitives, `@ws/site` for the link and the group's name,
`document-page.tsx` for the date formatter and the history link, and the transparency content for
the directors.

## Decisions

- 2026-12-18: the draft became the working final for the directors, about a quarter shorter.
  Article 1 is named Foundation, names Submission, and names the translation once in place of
  five mentions of its translator; the mission no longer carries the clause on worldwide unity.
  Every decision still takes every director's agreement. Three rules are new: what the board
  last approved stays in force until it agrees otherwise, bad-faith use of the agreement rule
  is cause, and the recurring duties are one annual meeting's business.
- 2026-12-18: at the owner's request the text holds principles only. Directors have no terms
  and serve until resignation or removal; the board has no upper size; notice periods and other
  day counts are "reasonable" in place of numbers. A number or a term is easy to add later and
  hard to take out, so one goes in when the board is confident of it. The text carries no hedge
  on legal compliance ("to the extent law permits", "as law requires"): the law binds without
  being cited.
- 2026-12-18: at the owner's request the text is set to be read at a glance, not as terms of
  service: a section is a subheading, its rule in a sentence, and lettered points. The
  subheading is the plain one, since small caps at the subhead's size were too faint to read.
  Section 1.1 says the mission is to make the message freely accessible and examinable, with
  WikiSubmission there to empower the seeker, not to rule on the truth. Four lines elsewhere follow it:
  the organization presents its evidence where it persuaded, and a donor or sponsor has no say
  over what it publishes where the text spoke of its conclusions and positions. The run-in
  section head left `DocumentParagraph`, which nothing else used. Sections were renumbered:
  the policies are in 4.2, the meaning of cause in 7.1, the publishing of records in 7.2 (the
  Transparency page's link follows), continuity in 7.3.

- 2026-12-16: the Nonprofit group's documents left `/legal` for the site's root, as its other
  pages stand: `/transparency`, `/bylaws` and `/listing-standard`, which joined the group. The
  old addresses redirect (`apps/web/lib/redirects.ts`). The policies stay under `/legal`.
- 2026-12-16: a signature is drawn and dated by its signer and shown as drawn, in place of the
  words "Signed" and a date; a director may sign again, and any director may remove a
  document's signatures. The page opens as the other documents do, full width, with the
  articles as contents beside the text; a phone keeps the contents in the text.
- 2026-12-16: the directors sign on the dashboard, and the bylaws and the Listing standard both
  close on their signatures. A signature belongs to a dated text, so an edit returns every row
  to Pending without anyone clearing it. The directors are the accounts with the board role, so
  a change of the board needs no code.

- 2026-12-16: three clarifications written with the Listing standard in mind
  (`docs/Features/legal-policies.md`). Section 1.4 says that choosing what the organization
  publishes, lists or promotes is not pressure on conscience, restricts no one's use of its
  resources and is no finding about a person's standing. Section 3.1 says that where a
  unanimous policy sets a standing default, the board action is the departure from it.
  The policies section names community listings among the subjects of policy.
