# Legal policies

The public terms and privacy policy describe the reader's side of the current service: reading,
searching, asking the AI, and an account. Update this document and the policy text when those
practices change.

## What it is

Plain-language policies for a nonprofit service. The terms protect the project against misuse
and unreasonable reliance without imposing arbitration, a blanket indemnity, or a claim to own
contributions. The privacy policy separates local browser storage from processing by our
servers and AI providers. Rights that cannot lawfully be waived remain intact.

## Where it lives

- `apps/web/content/legal.ts`: the dated terms, privacy policy, Rights and credits (`RIGHTS`)
  and Listing standard (`LISTINGS`), section links, and the contact address.
- `apps/web/components/document-page.tsx`: the shared article, contents, revision date, and
  links.
- `apps/web/lib/legal.ts`, with its test: the group's page (`/nonprofit`, the site map's `home`;
  `/legal` redirects there), its name from `@ws/site`, and the breadcrumbs above each page.
- `/legal/terms` and `/legal/privacy`: public routes linked at sign-in and in site navigation.
- `/legal/rights`: who
  holds the Quran's translation and the works we host, what is ours, how the material may be
  shared, names and marks, and the translators of the Quran into each language, read live from
  the Library's International shelf (`app/legal/rights/translator-credits.tsx`: a work's credit
  in the role translator, or "Translator not yet credited"). The terms' Rights and reuse section
  points here, and its Studio files section says how a Studio file may be used. Studio files alone may be altered, on the terms each gives; every other hosted work is shared whole and unchanged. The page states the organization's position on Dr. Khalifa's translation (published
  as it was, unaltered, credited, never sold, in the belief that he meant it to reach everyone)
  and invites a rights holder to write. A change of that position is a dated edit of the text.
- `/listing-standard` (once `/legal/listings`, which redirects there; it stands in the
  Nonprofit group with the bylaws): what a listed community is held to. A listed space is open to a newcomer,
  with no one placed in between; a community may keep part of itself closed for good reason,
  so long as a newcomer still has a plain way to reach it. The welcome is the heart of it: courtesy to whoever reaches out, and
  nothing asked in return. A community worships God alone and holds to God alone, the Last Day and a
  righteous life, and the practices a listing names agree in general with Dr. Rashad Khalifa's
  method. Doubt favors the listing, and one is declined or taken off under the standard only
  when every director entitled to vote agrees, the words of the bylaws. The directors decide by the standard alone, with no regard to who a community is and no
  say in how it runs. It holds alike for a community in a place and a group online. A contact
  is given a fair time to answer, with no fixed periods. The record grounds, what is not
  judged, and when a listing's notice comes off follow. A change is a dated edit of the text.
  The page closes on the directors' signatures (`docs/Features/bylaws.md`, Signatures).
  Who receives a record and how existing contacts accept the standard are not built.

## How it works

The policies cover reading and searching, asking the AI, an account (what sign-in shares, what
the profile keeps, who can see it), religion and the community a person chooses, the contact
persons a community page lists, what a reader submits, sharing with providers, and requests to
see, correct or delete information. The private contact is `contact@wikisubmission.org`.

The terms distinguish AI from scripture and attributed human writing, ask readers to verify
sources and respect third-party rights, and take only the permission needed to run the feature a
submission was made to, rather than ownership.

What concerns the people who run the site (library uploads and indexing, the artwork tool and the
pictures it publishes, records of staff work, roles) is not in the policies, and no terms for staff
cover it yet.

## What it stores

The policy pages themselves add no storage or tracking. Their privacy descriptions were checked
against these implementations:

- `apps/web/lib/ai/chat-session.ts` and `apps/web/lib/ai/chat-fast.ts`: session-storage conversation and local speed preference, and a
  signed-in account's saved chats (`ai_conversations`, `ai_messages`, `ai/conversations.ts`),
  their removal and the JSON download (`app/api/chats/export`).
- `apps/web/lib/reader/params.ts`, `tabs.ts`, and authentication helpers: reading preferences,
  browser tabs, and session cookies. Cookies reach the server; they are not device-only storage.
- `packages/db/supabase/functions/ai/handler.ts`, `tasks.ts`, and `limits.ts`: request handling,
  account/address limits, no-store chat responses, and cacheable search/library responses.
- AI library ingestion and search: stored source text and embeddings, provider processing,
  and enabled sources that inform answers even when hidden from public search.
- `graphics_runs` and the public artwork bucket: the topic, composed prompt, model, settings
  and creator of each picture the removed Graphics tool drew, kept with the pictures
  (`docs/Features/graphics.md`). Nothing writes them now.
- `AppActivity.swift` and `AppActivity.kt` send a daily foreground count through the anonymous
  client only when History is on. Pause History stops future counts. Clearing history cannot
  remove an individual open from earlier totals. The server stores only totals by day, platform, sign-in status and days since the
  last count, capped at 31. The dashboard also shows totals from saved app history
  (`docs/Features/dashboard.md`). No guest history or device identifier goes with an open.
- Authentication, content changes, and staff tools: account records and attributed activity.
- Profiles: religion and its affirmation date, and the community chosen. Profiles are read by
  their owner and by developers and above; `team()` shows a team member's name, picture, bio,
  role and community to contributors and above.
- `packages/db/supabase/functions/ai/allowances.ts`: daily chat counts per account, and per keyed
  hash of a guest's address.
- `apps/web/lib/communities/index.ts`: the contact columns a public page reads (the name given,
  phone, email, Instagram, Discord).

## What it touches

Anthropic and OpenAI process API requests. The infrastructure runs Supabase software on
Hetzner servers behind Cloudflare; Apple and Google provide sign-in, and passkeys are handled by Supabase Auth. Operational logs, backups, and provider retention
are distinct from local storage and application tables.

Reference sources checked on 2026-10-01:

- [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data)
- [Anthropic commercial-data training policy](https://privacy.claude.com/en/articles/7996885-how-do-you-use-personal-data-in-model-training)
- [FTC guidance on AI privacy commitments](https://www.ftc.gov/policy/advocacy-research/tech-at-ftc/2024/01/ai-companies-uphold-your-privacy-confidentiality-commitments)

The provider statements describe published API defaults, not verified account-specific
settings. No zero-retention arrangement, hosting region, fixed log expiry, or backup deletion
schedule was verified. The policies deliberately do not promise these. The contact inbox must
be monitored; updating the text does not provision mail or automate deletion requests.

## Decisions

- 2026-12-21: At the owner's request, the privacy policy's Asking the AI section and its paragraph on
  email are written again in shorter sentences, one subject to a paragraph: what is sent and to
  whom, chats with an account, chats without one, who reads them, sharing, and the daily count.
  What they say we do is unchanged.
- 2026-12-14: An error report keeps a page's address as its route, with ids, email addresses and
  tokens taken out of the address, the message and the breadcrumbs (`reportedPath`, `scrub` in
  `apps/web/lib/monitoring.ts`), so a shared chat's link no longer reaches Sentry. The browser's
  policy reports, which carry the whole address past those filters, are not sent from a shared
  chat, an email link, sign-in or the dashboard (`PRIVATE_PAGES`). The policy's words, "the page's
  address", still hold.
- 2026-12-09: the repository is public, so `site.repositoryPublic` is true: a policy's updated
  date links to its file's history on GitHub, and `llms.txt` names the source.
- 2026-12-08: the privacy policy's Contact persons paragraph says a contact is listed by the
  name given for them, which can be given short; it had promised a first name and last initial,
  which the database made. A contact's name is theirs to give and to change, so the page shows
  it as kept (`docs/Features/communities.md`).
- 2026-12-16: the Listing standard asks more than how people are treated. Listing is no longer
  open to any community that asks: a listing meets a baseline of an open door, a culture of
  respect toward a newcomer, and belief in God alone, the Last Day and a righteous life, with
  named practices in general agreement with Dr. Rashad Khalifa's method. Interpretation is not
  weighed in its details, doubt favors the listing, and finding that one falls short takes every
  director's agreement. This replaces the decision of 2026-12-04 that a contact's beliefs are
  their own; the welcome without payment, devotion to a person or pressure stays, and so do the
  record grounds. The fixed periods (14 days to answer, six months to ask again, 30 days of
  silence) are gone as arbitrary: a contact has a fair time to answer. The page says "every director", not a number, since the bylaws
  allow three to seven.

## Reading and navigation

A policy is a `Document` (`apps/web/content/document.ts`) rendered by the shared
`apps/web/components/document-page.tsx`: the title on the band, one
paragraph in plain words, then the sections as an `Article` at reading width. The contents beside
them (`apps/web/components/document-contents.tsx`) follow the reader. Beneath the contents, the
updated date, which links to the file's history on GitHub only while `site.repositoryPublic` is
true. The aside is left off a phone.

The texts are short and about the reader: what reading, asking the AI, and signing in involve,
who information reaches, and how to see, correct, or delete it. A provider that receives a
reader's data directly is named: Google Maps, Apple, Google, Amazon Web Services, Anthropic,
OpenAI, Sentry and flagcdn.com.

`/legal` redirects to `/nonprofit`, the group's directory of the documents as cards
(`docs/Features/group-pages.md`). The section bar is the Nonprofit group's (id `legal`), as
Scripture has its own.

- 2026-10-02: Cut both policies to six or seven sections of one paragraph each and removed the
  staff-facing material (uploads, the artwork tool, edit records, roles) and every vendor name;
  the policies describe the reader's experience and name providers by kind. Removed the ledes,
  the "In short" band and its caption; the opening paragraph carries the plain version. The
  contents follow the scroll again, through `Contents`' `active`.
- 2026-10-01: Retired the sticky section picker on phones (a third sticky row left a third of a
  phone's screen to the text) for the Article. The pattern is Documents in
  `docs/Rules/design-system.md`.
- 2026-10-04: The group is named Nonprofit again, at the owner's request, in the order transparency, bylaws, privacy policy, terms of service. Its id stays `legal` and the routes stay under `/legal`, both being stored keys; the index page and the trails above each document say Nonprofit.
- 2026-10-06: The privacy policy's Accounts section says what a profile keeps (the name, email and
  picture the provider shares, the role, sign-in records) and that administrators can see it; it
  had said only an identifier was kept. This document's opening and How it works now describe the
  reader's scope the policies were cut to on 2026-10-02, and What it stores says every generated
  image is stored publicly as it is drawn (there is no Keep step). From the October 6 audit.
- 2026-10-08: The privacy policy says what the site has stored since October 8: passkeys (their
  public key, name and dates), the bio, religion with its affirmation date (optional, kept because
  a community is for Submitters, seen only by the person and by developers and above), a
  community's membership and who verified it, notices and which were seen, the AI's daily message
  counts, and a community's contact persons, published by the name given for them with their
  phone, email, Instagram and Discord. Two sections were added for them, Religion and
  community and Contact persons, so the policy is nine sections. The terms' Accounts section names
  passkeys. Both are dated 2026-10-08. From the October 8 audit (finding 12), after finding 3
  narrowed what a public page reads. The policy now has eight sections.
- 2026-10-09: Community membership is no longer verified and there are no notices, so the privacy
  policy's Religion and community section says the chosen community is kept with the account and
  seen by the person, developers and administrators, and on a team member's card; Contact persons
  says contributors keep the entries, since a person no longer lists themselves. Dated 2026-10-09.
- 2026-10-09: The group's index moved from `/legal` to Nonprofit's own page, `/nonprofit`, a
  directory of the documents as cards (`docs/Features/group-pages.md`); `/legal` redirects there
  and the documents keep their addresses.
- 2026-10-11: The privacy policy says a team member's card is seen by the people who help run the
  site (contributors and above), as `team()` has allowed since that day; it had said everyone signed
  in.
- 2026-10-14: Asking the AI says what saving chats keeps: a guest's chat in the browser alone,
  a signed-in account's saved until removed or the account closes, removal at once and from
  backups within 27 days (35 since the move to Hetzner), Save this chat for one begun as a guest, no reading by the team beyond
  running the service or the law, an answer from staff-only material held back after access is
  lost, and no memory or training. From the October 14 chat audit.
- 2026-10-28: The privacy policy caught up with the service. Error reports go to Sentry (errors
  only, no account data, `apps/web/lib/monitoring.ts`); the app finds a city through Apple and
  can use an approximate location with permission (`apps/ios/WikiSubmission/Features/Practices/CityLookup.swift`), where the policy had said
  location is never asked for; prayer and fasting reminders can come by email; bookmarks and their
  notes are kept with an account; the servers are in Germany; backups age out in 35 days (R2's
  lifecycle rule), not 27.

The privacy page describes optional location use on both clients, following the current city,
the compass's true-north fix, guest-link expiry and avatar cleanup. The app manifest includes
searches, reading activity, religion and photos. Error reports remove request bodies, headers,
query strings and console breadcrumbs before leaving the app.
