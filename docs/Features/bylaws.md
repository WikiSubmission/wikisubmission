# Bylaws

The bylaws of the organization, set on the site as a founding document is set, at `/legal/bylaws`.
Update this file in the same change that makes it stale.

## What it is

The bylaws as a discussion draft for the board: eight articles on the covenant, the board of
directors, consultation and decisions, officers, delegation and emergencies, money and conflicts
of interest, publications, technology and personal data, accountability, records and continuity,
and amendment, restructuring and dissolution. Article 1 is the covenant; the rest is the
machinery that keeps it, and a rule stands once, in the article that owns it. The draft is the
board's own, revised against the filed articles and the IRS determination letter.

## Where it lives

- Route: `apps/web/app/legal/bylaws/page.tsx`, under the Nonprofit group's section bar.
- Content: `apps/web/content/bylaws.ts`: `BYLAWS`, with the recital, the articles and their
  sections. No status line stands beneath the title; the adoption rows at the foot say where it
  stands.
- Adoption: the directors from `DIRECTORS` in `apps/web/content/transparency.ts`, each Pending
  until every director approves the same final text. The operator keeps adoption records privately.
- Site map: the Nonprofit group (id `legal`) in `packages/site`, after Transparency; the group's page at `/nonprofit` lists it.
- Setting: the document primitives from `@ws/reader` (`Document`, `DocumentBlock`,
  `DocumentHeading`, `DocumentParagraph`, `DocumentCaption`), shared with the Quran's
  `DocumentBody`. `DocumentParagraph`'s `runIn` sets a section's number and name into its first
  line in small caps. The page writes no `document-*` class; their rules live in
  `packages/reader/src/styles.css`.

## How it works

The page is a `Page` at reading width, so the title band and the column share one measure, with
the meridians behind the header as every page header has. The column is the reading register:
the voice face, justified and hyphenated, with a drop initial on the recital; the article's number
in small caps centered above its name; each section's number and title run into its first line in
small caps, the text following in paragraphs; the founding principles before a contents of the
articles as `Row`s with a dotted leader to each article's section range; then the Adoption of
bylaws area at the foot, a row per director with Pending at the trailing edge; and the
draft's date linking to the file's history (`historyHref` in `components/document-page.tsx`, as
the policies link theirs). Every article and section is a hash anchor that clears the two bars.
The breadcrumbs come from `apps/web/lib/legal.ts`, named as the site map names the group.

## What it stores

Nothing.

## What it touches

The reader package's document primitives, `@ws/site` for the link and the group's name,
`document-page.tsx` for the date formatter and the history link, and the transparency content for
the directors.

## Decisions

- 2026-12-16: three clarifications written with the Listing standard in mind
  (`docs/Features/legal-policies.md`). Section 1.4 says that choosing what the organization
  publishes, lists or promotes is not pressure on conscience, restricts no one's use of its
  resources and is no finding about a person's standing. Section 3.1 says that where a
  unanimous policy sets a standing default, the board action is the departure from it.
  Section 4.4 names community listings among the subjects of policy. The draft is not final.
