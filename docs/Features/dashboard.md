# Dashboard

The tools for running the site: an Overview of every section at the front, one sidebar of work
groups and sections beside the content, each page a panel and each record a sheet over its table.
Update this file in the same change that makes it stale.

## What it is

`/dashboard` is where the people who run WikiSubmission see and change things, and where every
member keeps their own account. The management dashboard is on the web. The apps
report activity to it. For a new screen, see [the panel](#the-panel) and
[chart cards](#chart-cards), then use the [screen review](../Rules/design-system.md#screen-review).

### Navigation

Sections stand under the work they hold (`DASHBOARD_GROUPS` in the registry):

| Group | Sections |
| --- | --- |
| People | Members, App activity, Communities, Requests |
| Content | Library, Quran, Music, Studio, Writers |
| Operations | AI, Push & Mails, Alerts, What's New, Data |
| Your account | Profile, Notifications, Settings |

Permissions decide which sections appear; the role ladder is not the navigation. Roles are one
ladder, each holding the ones below. The least role that opens a section leads its address
(`/dashboard/developer/ai`); Members stands apart at `/dashboard/organization`, and a group's
overview is `/dashboard/<group>`. Changing the navigation does not change a section's route or
permission. A member's Notifications and the developer's Push & Mails are told apart by name.
Each section has a glyph no other section has.

- The sidebar, on a desk, is one flat column beneath the site navbar: the Overview, then each
  group's name, which opens that group's overview, and each section a row beneath. It holds its
  place while the panel scrolls. The site footer ends its pages as it does the site's.
  Hovering a row keeps its neighbors in place. A section with several pages has
  a menu at the trailing edge of its row. It links directly to
  the pages the viewer can open. The panel keeps its page switcher. The sidebar scrolls
  vertically inside a frosted card. The active row and its menu share a glass capsule.
- On a phone, the bar names the dashboard and the current section. The picker opens a
  sheet with the same groups, laid out as the site's own menu is: a group's name opens its
  overview, and its sections stand beneath it two to a line, so all of them fit a tall phone.
- People with work sections can use Find a page in the sidebar or phone sheet. It matches
  words in group, section and page names in any order, including accessible overviews.
  Exact names come first. Enter opens the first result. The arrow keys move between
  results, and Escape clears the field and returns focus to it.
  `/` goes to the search nearest the work: the open sheet's, else the list's, else Find a
  page (`_frame/find-key.ts`). The site's own search keeps Cmd or Ctrl K.
  The field stays in place while the list scrolls (`_frame/dashboard-navigation.tsx`).
- The Overview (`/dashboard`) is where a role with work lands; a member, with only an account,
  lands on Profile (`hasWork`, asked by `app/dashboard/page.tsx`). A section's own address opens on the first of its pages the
  viewer's role opens. The sidebar, phone picker and overview cards link directly to that
  page so the section redirect only runs for a visit to the section address.

### The Overview

The Overview says where things stand before anything is opened (`_frame/overview-page.tsx`). A
segmented control switches between all groups and one group, using the figures already loaded;
a group's own address reads only that group's sections. A fine divider fades at both ends
between sections. Only the header has a contrasting background. Dashboard sections
built with `Group` open by default. The accent chevron beside each title folds the
section, including its actions. Pass a count or date as `subtitle` so it stays visible
below the title when folded.

- Needs attention counts the issues shown and appears only when there are any. Each row opens where it is
  seen to (`_frame/need-list.tsx`). It is derived on every load from the sections' own reads
  (`_frame/overview-reads.ts`), so nothing is dismissed and a thing leaves the list when it is
  seen to: permission requests and suggestions waiting, every line of Push & Mails' Needs
  attention (`developer/notifications/issues.ts`), an indexer that failed, went quiet or never
  ran, and works it could not index. A section whose read failed stands here too, as "Could not
  be read", so an empty list means nothing waits.
- Each group shows its sections in a grid, two across where space allows. The card
  opens its section. Its chart controls and table button work without following the link.
  Cards without a chart list the available pages when there is more than one.
  Communities shows areas, Quran shows its collection, Library counts missing information
  and Music lists the latest tracks.
- Each section reads only what the viewer can open. A failed read leaves that section's figure
  out, its card still opening it, and the others remain available. Requests waiting are read
  apart from the members' figure, so neither failure hides the other.

### Chart cards

Build a daily chart with `DashboardTrend`. It uses `ChartFrame` for the heading,
controls, footnote and table sheet. Use `ChartFrame` alone for a summary such as
Saved account history, where the source gives overlapping periods instead of daily values.

| Part | What goes there |
| --- | --- |
| Heading | Name the subject once. Put the segmented range picker at the trailing edge. Keep the name stable as the selection changes. |
| Figure | Use `Metric` for the current count. Give its unit or audience on the line below. A dated percentage may sit beside the number. Keep explanations out of that line. |
| Plot | Show numbered horizontal guides. Align dates to observations. Give today a date, a dashed final segment and a breathing dot. Keep the dot still with reduced motion. |
| Actions | Put the glass table button beside Daily and Total. Without those controls, put it beside the range picker. A footnote alone does not need a row of actions. |
| Footnote | Put one light ± note inside the card below its controls. Explain what counts, exclusions or cost. A range total follows the picker. Name any separate time window explicitly. |

For example, Push & Mails can show “406” with “Sent today” beneath. Its note can read
“15,285 messages sent in the last 30 days across push and email, including test pings.
0.2% of deliveries failed in the last 24 hours.” Changing to seven days updates the
message count and period. The failure rate still describes the last 24 hours.

| Series | Default and interpretation |
| --- | --- |
| Members | Total starts with the registered account balance before the range. The footnote counts only new accounts in the range. |
| AI and Push & Mails | Daily shows each UTC day's count. Total accumulates from the start of the selected range. Sum the daily values once for the footnote. |
| App activity | Daily counts installations. Adding the days would count repeat visits again. Keep the deduplicated period estimates in the table. |
| AI costs and indexing | Use bars. Label costs in dollars and indexing ranges in runs. A failed run and a run with no work are different states. |

Start at 30 days when available, otherwise the available history. Offer 7, 14, 30 and
90 days when the data covers them. Short histories can offer two or three days and the
full range. Only a complete history, such as Members, supports year to date and all time.
Keep one period visible without a redundant picker.

Compare the two most recent **completed** UTC days and show both dates. For Members
compare account balances. Omit the percentage for unchanged values, a missing day or a
nonpositive baseline. Today's unfinished count never enters that comparison.

The table sheet lists the selected range newest first and follows Daily or Total.
Pointing, tapping and using the arrow keys give exact readings. Check the same date in
the chart and table after switching ranges. A missing series gets an empty state. A
recorded zero remains on the axis.

### App activity

Developers and above open App activity under People at `/dashboard/developer/app-activity`.
The Overview shows today's split by sign-in once an app has reported. Both apps, iOS and
Android filter the four daily charts. Everyone, Guests and Signed in switch the lines between
all installations and each sign-in group. The caption follows the selected group.
The tables compare both groups. For a platform with no reports, keep the platform
picker, show one empty state and omit the audience filter. A zero for a selected
audience is still data. Reading, search and listening show up to 90 days from the
first report on each platform. An installation counts
once for each activity on a UTC day, under the sign-in status of its first successful report.
These estimates count installations, so they cannot be summed to find unique people. Today, 7 days and 30 days each end
today, by UTC. The daily chart leads, with period comparisons in its sheet. Signed-in
reading and searches show seven days by default. The sheet compares all three periods.
These totals are separate windows, so they cannot supply a daily series. A chart begins with the first report. There is no browser counter.

The apps check the account setting or the guest's local choice before reporting. A paused
history or an unavailable setting skips the report. Earlier totals stay in place.
Each app reports an open once a day when it comes to the front online, or reconnects in front. It remembers
its last counted UTC day and sends only the platform, whether someone is signed in and a gap
in days. A gap of 31 covers a first report or more than 30 days away. The server adds one
to the day's counters and returns the UTC day. A report counts toward a period only if the
previous day falls outside it. That first report sets the sign-in split. Returning means there
was another report in the 30 days before it. A person using two devices counts twice.
Older builds, offline use and failed sends can leave gaps. Reinstalls, lost replies and
cleared data can count twice. Public reports are estimates and cannot verify a unique person.

Account history counts distinct accounts with a saved app reading visit or search, and those
active on more than one day. Each reader counts once overall, even when using both platforms.
Visits count on their last day, including visits with audio. Synced guest history can add to
earlier days and forgotten history drops out. The last section counts enabled iOS and Android
notification registrations by account ownership, including older builds. It measures neither
opens nor people. The dashboard itself is on the web only.

### The panel

The globe header spans the sidebar and content at the site margins. Put the parent trail
(Overview, then the work group) above the title and the description close beneath. A section with
a page of its own on the site opens it from the header's foot in a new tab (`sectionPublic`; Music
is the first).
`Breadcrumbs` with `heading="hero"` names the section. The segmented picker names its
pages, so the title can stay the same when switching pages.

The globe, title and description scroll away. Keep the picker and page actions together
in one compact glass row beneath navigation. Reveal the compact title only once there
is room for the full text. Leave space around controls for hover and keyboard focus.
The sidebar and content start together below the header. Loading centers the star in
the available panel. A record sheet names the record.

At the trailing end of the trail an eye says what the viewer may do on the tool, from the registry's `minimum`
and `changes`: "Can view and edit" or "Can view only", then the roles that open and edit it.
The eye also names the permission that can open a page or allow changes and shows which
areas or records the viewer can edit. Account pages open to everyone omit it.

Dashboard searches share `_frame/dashboard-search.tsx`. Escape clears a query before closing
a sheet. The clear button puts focus back in the field. In Members, Clear filters resets both menus and keeps the search and sort order.
Keep a page action such as Add track in the toolbar. A local Add that belongs to one
section is a round glass button at the trailing end of its heading, its plus in the accent (`SectionAdd`, through `Group`'s and
`FlowPart`'s `add`), so the list never pushes it down. Its words are its name aloud and under the
pointer. An empty section says its Add in words instead, never both. A section that has a place among
others of its kind (a language's recitations) has an arrow up and an arrow down before its Add (`useDragOrder`'s
`arrows`), never a second list to order them in. What is done seldom or takes something away is
behind an ellipsis after them (`MoreMenu`). A section of several kinds, such as
Recent, has none. Remove stands at a page's head beside its other acts (`RemoveRecord`), or
in a sheet's foot, which is fixed. It asks first (`RemoveDialog`), since what is removed cannot
come back. When adding a
track, work, announcement or alert, the Next button names the following step.

Changing sections or tools starts the page at the top and replaces the panel with its loading
star; the finished panel replaces that in one step, and the site's page fade stays off dashboard
routes. Opening a record raises one page sheet over the table, which waits beneath with its
filters as they were (`docs/Features/page-sheet.md`).

### One flow

A section whose records are made and changed one at a time can be set as one flow in place of a
table with a sheet of fields. Music was the first, Studio the second and the Quran's section the third; what a new section
takes from both is in `docs/Rules/design-system.md`, Things that are made. Its home is a Line that makes a thing and the
things made; a record is a page of its own that says what it is in a sentence and is changed with
one Line at the foot. The primitives are in `docs/Rules/primitives.md`, One flow; the frame that
joins them is `_frame/flow/`, which knows nothing of music:

- `Flow` keeps which word is open, the Line at the foot, the one player, every save's toast with
  its Undo, and what someone who may only read does not see. Its `line` says what the Line does
  while no word is asking; `live` reads the page again while something is being made.
- `FlowWords` draws the sentence. A `FlowWord` has a `key`, its `text`, its `choices` or its `ask`
  or both, and `save`. A choice with a `picture` makes the choices tiles. `opens` instead opens a
  part of the page where the word is changed together with others.
- `FlowHead` is the picture (`FlowPicture`, whose `glyph` says what a press does at once), the name (`FlowName`), the sentence and everything
  done to the whole of it, its removal included. `FlowText` is a passage edited in place, `FlowPart` a heading over anything else, with its Add
  as `add` and anything else done to it as `action`. `FlowHead`'s `details` follow the sentence as one block with it. `PublicPage` is the way to the public page, on what the public sees.
- `FlowChosen` is one of several a page holds, beneath the `CardTabs` that choose it: its name, sentence, acts
  and parts. The page reads them all, so going between them is at once, and `FlowHead` is `compact` above.
  A record that is a picture (a Studio file) is shown whole over its name with `wide`.
- `FlowProgress` is something being made: what is being done now, for how long, and its `Stages`.
- `FlowPlay` is a row's picture that plays its recording. `large` is a picture on its own, outside a row, with a card's corners.
- `FlowStanding` is where a thing stands, as one button that says it (Live in the success ink) and
  opens the other places it can be put, with Delete last. Never a button for each step of it. A thing
  that stands somewhere in more than one way (live, the default, in Studio) has one for each. Where
  it can be seen there, `opens` adds that page to the same menu. `FlowFeatured` is the one for what leads
  a section's front; a star alone is for the end of a row.
- `FlowRow` takes where a thing stands as `marks`, pills at its end or under its words on a phone,
  and how far along it is as `progress`, a bar before its note. A row that leads somewhere answers
  a press anywhere on it; its grip, player and actions stay their own.
- `useRecording` plays one recording at a time; `Flow`'s `after` says what follows one that ends.

To set another section this way:

1. Give its tool `records: "page"` in the registry. A page below the section's own then opens on a
   round Back and the trail down to it (`BarTrail`) in place of the section's header, which folds
   away. Where an address key opens such a page (`?shelf=` and `?collection=` in Studio), list the
   keys in `within`, outermost first. Every such page says its own name with `FlowName`, and gives
   the page above it as `section` where that is not the section itself. Going down, a page comes in
   from the trailing side, and going back from the leading side (`levelAt`, `ws-way`).
2. Write each record's sentence as a function from the record to strings and `FlowWord`s. What it
   needs before it is public is a word with `missing`; `useFlow().need` opens it from the act that
   wants it.
3. Give every save as a promise of null or the reason a person reads. Pass `run` an undo wherever
   there is a way back, and put back all the act took away.
4. Say on the home's Line what was heard, and make its words find what is on the page too. What
   decides the result (for a track its title, voice, words, length and takes) stands in a `Setup`
   before it is made, and the same rows open again to make another from it.

A section's home, adding and choosing several follow Studio's where the things are files:

- With nothing narrowed, the home is the way to add, then Recent as one row, then a `FlowPart`
  for each kind with its name as the way to all of it and `SectionAdd` at its end. A search or a
  state turns it into the matches, as grids.
- One kind's page has its own name as its title, under Back and the trail, and is parted by whose things they are (Yours, Open
  to others, Kept by others). While Yours is empty it offers to start one in words.
- Files arrive in an `UploadCard`, once it is known where they go. Each becomes a draft, sent
  one at a time, and one that fails leaves the rest alone.
- A mark on a picture chooses it. What is chosen is changed together, with the same sentence.
- Deleting for good is offered on what is unlisted, and asks first. A live thing is taken
  down before it can go.

Keep a table and its sheet where records are many and compared, as Members are. The Library's works
are found in a table and each opens as a page. One flow is for a thing that is made, heard or seen, and judged by itself.

### Sections

- Profile (every role): the notices standing as cards, the viewer's member card with the way to
  change their picture, Religion with a Submitter's Physical community (`PROFILE_SECTIONS`,
  `docs/Features/accounts.md`), Practices (the city they keep, the next prayer and where the
  month of fasting stands; `docs/Features/practices.md`), Permissions (the pills below, with
  Stop editing, Withdraw and the record in one fold), the daily SubmissionAI allowance, and
  Notices.
- Notifications (every role): `docs/Features/notifications.md`.
- Settings (every role, also from the navbar's account menu): Profile (name, email, role,
  joined, how they sign in, the account id, and for someone on the team About you, `bio.tsx`),
  Passkeys, Chats (`chats.tsx`) and Account (Sign out and Delete account, which asks first,
  `account-end.tsx`), each a panel of rows with the control at the row's end
  (`ACCOUNT_SECTIONS`).
- Members holds Accounts (developer) and Team (contributor).
  - Accounts (`/dashboard/organization/members`): everyone with an account as one table, found
    by name or email, narrowed by role and a second menu (Has permissions, New this week,
    Notifications off), ordered from its headings. The database finds, narrows, orders and
    counts (`member_directory`), and the role, the narrowing and the order are kept in the
    address. A row's app pills are the versions the apps write to the account, or, for a build
    too old to, the version its latest device reported. Nothing is edited in a row. A row opens the member's card with their religion and
    community. Developers see app versions and the last recorded event beside those
    choices. Activity cards fit one, two or four across as the sheet widens. Profile and
    Permissions open directly below Activity. Permission history and Role changes start folded. Reading and
    search, SubmissionAI and notifications show the last 30 days. Devices shows the most
    recent device and how many have push enabled. Open a card's details to see the latest
    times for each activity, daily AI limits, notification settings and delivery history,
    or links to individual devices. The snapshot (`member-snapshot.tsx`, `member_snapshot`)
    never shows what someone read, searched or asked. Account details use the field registry
    (`_frame/member-fields.tsx`). Permissions show a summary, with tables of the changes to
    permissions and roles below, as the member's own Profile lists them. An admin edits a fact through `set_member`, which refuses the
    last admin's demotion, an admin's own
    role and a person ranked above the caller (`mayEdit`). Religion is a fact no one but the
    person changes (`set_religion`). A new piece of metadata is one registry entry, a column, and
    a key the function allows.
  - Team (`/dashboard/organization/team`): everyone above member in one grid, highest rank
    first, read through the database's `team()`, which gives a contributor and above the team's
    public facts and nothing of their accounts. A person opens a card that only reads.
  - Signatures (`/dashboard/organization/signatures`, the board's): every document the directors
    sign (`SIGNED_DOCUMENTS` in `apps/web/content/signed-documents.ts`), the date of its text,
    and a row a director, Pending or the signature drawn with its day. Sign opens a card to
    draw the signature and give its day, today unless changed; Sign again replaces it. Remove
    all, after asking, clears every signature of that document. See `docs/Features/bylaws.md`.
- Requests (developer): permission requests and suggestions in one open queue and one history
  (How it works, Permissions).
- Communities (contributor, or a member holding a community): Physical and Online
  (`docs/Features/communities.md`).
- Library (contributor): Works, Shelves and Positions (`docs/Features/submission-library.md`,
  `docs/Features/ai-positions.md`). Every change applies at once and is logged; contributors
  change anything, AI use and the AI preface are an admin's, and removing a work is a
  developer's.
- Quran (contributor): Translations and Recitations. Data (developer): every verse as stored,
  corrected in place. See `docs/Features/quran-data.md`.
- Music (contributor): one page and a page for each track, sound, artist and genre, set as One
  flow (`docs/Features/music.md`).
- Studio (contributor): the files behind the public Studio, their tags, collections and rights, made as Music is: a page per file, and one page for several set together. See `docs/Features/studio.md`.
- Writers (admin, `/dashboard/admin/writers`): what SubmissionAI writes ahead on its own
  (`docs/Features/writers.md`). One tool, each writer in turn (`WRITERS` in
  `admin/writers/writers.ts`): its settings saved through `save_writer_settings` (On, Days
  ahead, Daily cap) with Spent today against the cap, a link to its prompts, its days with
  Regenerate (`request_writer_job`, with an optional note for that day only), and its latest
  fifty jobs with Cancel on a queued one (`cancel_writer_job`). A row opens the day's sheet.
  While a job is queued or running the page reads itself again every four seconds
  (`_frame/poll.tsx`).
  A second writer is an entry in `WRITERS` with its list and sheet named by id (`TARGETS` in
  `writer-panel.tsx`, `SHEETS` in its `[writer]/[target]` page).
- AI (developer): SubmissionAI and External (below).
- Push & Mails (developer): the notify worker and what it sends (below).
- Alerts (developer; admins write): what the site and the app tell readers
  (`docs/Features/notices.md`). The composer's steps are shared with announcements in
  `_frame/compose.tsx` and `_frame/people-table.tsx`.
- What's New (developer; admins write): what each version of the app brought
  (`docs/Features/whats-new.md`).

Every timestamp is `When` in `apps/web/app/dashboard/_frame/local-time.tsx`: the moment in the
reader's own time zone, short, with the whole of it and the zone on hover. The server knows no
reader's zone, so a page arrives in UTC and the reader's follows once the browser has it.

### AI

- SubmissionAI (`ai/submissionai`): five views chosen by a segmented capsule
  (`submissionai/views.tsx`). Usage opens first. Each view loads its own data. Only Indexing
  loads the runs and sources, and its list stays in place beneath the record sheet.
  - Shelves (`shelves-view.tsx`): the library's figures (`library-figures.tsx`: the passages the
    assistant reads, the readers on, the works indexed and how many could not be, how long since
    the indexer last ran, and the passages split by the Library's sections,
    `ai_library_makeup`), then the shelves (`ai_library_shelves`), each with the two things an
    admin sets: Weight, one of the named weights, and In answers, a switch
    (`set_library_shelf_ai`).
  - Usage (`usage-view.tsx`): answers and spend over 30 days (`ai_usage_days`) and the accounts
    that asked, each opening its member sheet (`ai_usage_accounts`). Guest and signed-in
    answers are counted separately. Earlier answers have no sign-in record and never count as guests.
    The chart footnote follows the selected range for answers, spend and sign-in status.
    The account count stays with the 30-day table. Spend includes both groups. The account table counts saved messages from signed-in readers.
  - Indexing (`indexing-view.tsx`): the hourly runs; the readers, each with its switch (a reader
    off reads nothing new, and what it read leaves answers until it is on again); and the
    documents that could not be read.
  - Prompts (`prompts-view.tsx`): one row a prompt, Default or Edited, opening to its editor.
  - Limits (`limits-view.tsx`, `limits/`): admins change guest and member allowances and the
    service ceilings; developers reset an account by email or everyone, and read the latest
    resets. Limit edits are logged in `content_changes`, resets in `ai_allowance_resets`
    (`docs/Features/ai.md`).
  The shelves', readers', prompts' and limits' controls save for an admin and show closed to a
  developer; actions and pages read that role from the tool's `changes` in the registry.
- External (`ai/external`): each provider's bill as the provider bills the organization, where
  the web service holds that provider's admin key (`ANTHROPIC_ADMIN_KEY`, `OPENAI_ADMIN_KEY`):
  this month, the last month, the share of input read from the cache, a bar a day, a table by
  model, and each day as a table in a sheet. Then the organization's API keys, so a key that
  should be gone is seen. Nothing here is changed from the dashboard. The bills carry no split
  by the site's own uses. `apps/web/lib/ai/spend.ts` folds the providers into one shape and
  `apps/web/app/dashboard/developer/ai/spend.ts` reads them once an hour, one read at a time,
  kept in the web process alone; it keeps the last read when a provider refuses the next, and a
  provider that answers a rate limit is not asked again until the time it names. Refresh reads
  again now (`refreshSpend`).

### Push & Mails

The reads are in `developer/notifications/reads.ts`, the admin actions in `actions.ts`; the
feature is `docs/Features/notifications.md`. Four pages:

- Activity, where it opens. Its head (`activity/health.tsx`) lists Needs attention (a stopped
  worker, a kind of device that takes notifications with no sender for it, deliveries stuck or
  overdue, a failing pass, unwritten days) and the outcomes of pushes and emails due in the last
  day (sent, failed as a share, missed), each opening the log filtered to it. Then Senders, each
  way out (iPhone, Android, Browser, Email) Sending, Logging only or Off as the worker reports,
  shown while the worker runs; sends by day, emails among them; what is coming up; and the log:
  the last month of pushes and emails together (`notification_activity`), newest first, one row
  a notification however many devices and inboxes it reached, chosen by status and by channel,
  its Reached column saying how it went out ("1 iPhone, 2 Android, 1 email"). A row opens to
  when it was due, how close to its time each went, what it said, whom it reached, on which
  devices and by email; an account opens its member card and a device its sheet, both over
  Activity (`activity/@device`). A member card's History lists the latest 100 pushes and the
  latest 100 emails to them (`DELIVERY_PAGE`), newest first, with its channel; the worker prunes
  a push's delivery after 30 days. An email's row keeps the subject, heading and words it went
  with (`notification_emails`), so the log reads it as it was sent and never rebuilds it from a
  day edited since.
- Announcements: a table, newest first, each opening to it as it went and, within six hours,
  Withdraw. "Add announcement" (admins) opens the composer's three steps
  (`announcements/composer.tsx`): Audience (who it reaches, the devices a push goes to, the
  iPhone app, the Android app or browsers, and for the iPhone app its versions), Message (a push notification, an email, or both, each written
  for itself) and Review. Review shows the push as a lock screen, the iPhone app, an Android
  phone and a browser draw it. Versions narrow the iPhone app alone: the Android app numbers its
  versions apart, so one range cannot hold both.
- Automatic (`content/`): what notifications say. The day's words, each that has not gone out
  opening a dialog to replace or write it (`save_quran_day`), and each stream's template, with
  its edit glyph opening its parts (title, body and, where the stream has them, If due, Title if due and the Friday greeting). Admins edit templates; developers replace
  days.
- Devices: every device, last seen first, found by name or owner and narrowed by kind and
  state. A device opens in the sheet: its On switch, or why its service refused it, whose it
  is, its kind, build and language, then its deliveries. An admin turns it off or removes it.
  Never its push address, keys or city.

## Where it lives

- `apps/web/lib/dashboard/tools.ts`: the registry. `TABS` (the sections), `TOOLS` (the pages:
  id, address, title, description, section, least role, `changes` where saving takes a higher
  role, `grant` where a grant opens it) and the groups, with `opens`, `dashboardGroupsFor`,
  `toolsFor`, `tabAt`, `toolAt`, `panelHref` and `hasWork`. It holds no components, so
  `apps/web/lib/dashboard/registry.test.ts` imports it and fails when a tool has no route, a
  route never calls `requireTool` with its id, a tool opens below its section or sits outside
  it, a section has no gating page, or a dashboard page draws something without a gate.
- `apps/web/app/dashboard/layout.tsx`: the frame. `apps/web/app/dashboard/page.tsx` and
  `[group]/page.tsx`: the Overview.
- `apps/web/app/dashboard/_frame/`: what every section shares.
  - Gates and frame: `access.ts` (`requireTool`, `requireTab`, `toolMeta`, `tabMeta`),
    `frame.tsx` (`DashboardFrame`, which resets scroll on a change of panel), `sidebar.tsx`,
    `dashboard-bar.tsx` (the phone bar), `tool-panel.tsx` (`ToolPanel`, keyed by the tool),
    `tab-page.tsx` (`TabMain`, `Group`).
  - Records: `record-sheet.tsx` (`RecordSheet`, a tool's base with its records in one sheet
    over it), `sheet-frame.tsx` (`SheetFrame`, `SheetTitle`), `record-facts.tsx`,
    `editable-fact.tsx`, `add-record.tsx`, `add-or-link.tsx`, `remove-record.tsx`,
    `live-switch.tsx`, `use-order.ts` (ordering a table from its headings), `drag-order.tsx`.
  - One flow: `flow/` (`flow.tsx`, `recording.tsx`, `rows.tsx`, `words.ts`), and `poll.tsx`, which
    reads a page again while something of it is being made.
  - People: `member-fields.tsx` (the registry of a person's facts and who changes each),
    `member-facts.tsx`, `member-actions.ts`, `profile-table.tsx`, `permission-pills.tsx`.
  - Edit access: `edit-gate.tsx`, `edit-access.tsx`, `ask-to-edit.tsx`, `request-edit.tsx`,
    `contribution-actions.ts`.
  - Figures and time use `peak.tsx`, `chart-frame.tsx`, `dashboard-trend.tsx`, `trend-card.tsx`,
    `local-time.tsx` and `when.ts`.
- Routes, a folder per least role: `member/` (`profile/`, `notifications/`, `settings/`;
  `access/` redirects to the Profile's Permissions), `organization/` (`members/`, `team/`, `signatures/`,
  `requests/`), `contributor/` (`communities/`, `library/`, `quran/`, `music/`, `studio/`), `admin/writers/`
  and `developer/` (`ai/`, `notifications/`, `notices/`, `whats-new/`, `data/`). A
  section's layout gates it and draws the panel; its page opens the first tool.
- `apps/web/lib/dashboard/`: pure helpers with node tests, among them `navigation.ts`
  (`longestMatch`, the section or tool a path is in), `profiles.ts` (the columns and the name
  rule, which `getViewer` reads), `index-runs.ts` (whether a run stopped, whether the indexer
  went quiet), `permission-summary.ts`, `contributions.ts` (`CONCERNS`) and `roles.ts`
  (`roleLabel`).

## How it works

### Permissions

A role says what a person opens and a permission what they change. The words, the same on the
site and in the app, are `PERMISSIONS` and `EDIT_REQUEST` in `apps/web/content/access.ts`. The
database keeps its own names (`contribution_grants`, `contribution_requests`,
`contribution_events`).

- Grants. A contributor reads every contributor tool and edits only what they hold a grant for,
  a concern at a time: the Library; Library positions; Quran translations, a language at a time;
  Quran recitations; Music; Studio; Communities, an area or one community at a time; and Online
  communities (`CONCERNS` in `apps/web/lib/dashboard/contributions.ts`; `contribution_kinds` in
  the database). A scope is '' for the whole concern, the concern's own unit written bare (an
  area, a language), or a narrower unit as `kind:id` (`community:tucson`), and a grant covers
  every scope inside it (`contribution_within`). Developers and above edit everything.
- Members. A member may ask for and hold only the kinds a concern opens to members
  (`contribution_member_kinds`): one community. Access is a grant, not a role: a member keeping
  a community stays a member, reads that community whole (`kept_communities`) and nobody else's,
  and the Communities section and its Physical tool open to them by the grant (`grant` on the
  registry entry, `opens`).
- The database decides. Every write function asks `can_contribute(concern, scope)`; a
  community's writes ask its keeper (`can_save_community`, `can_keep_community`), and a contact
  or a place shared between communities needs every community it serves (`can_keep_contact`,
  `can_keep_location`).
- The dashboard offers only what will be allowed. Each tool or record sits in an `EditGate`
  (`_frame/edit-gate.tsx`), whose access the shared controls read (`EditableFact`, `LiveSwitch`,
  `SegmentedFact`, `AddRecord`, `AddOrLink`, `RemoveRecord`, the drag grips) along
  with `EditOnly` around a tool's own. Someone without the grant sees the same pages read only,
  and at the trail's end stands Request to edit (`AskToEdit`, `request_contribution`), then
  Requested. A list that asks a scope at a time (`asksInList`) offers `RequestEdit` where each
  scope stands: Physical at each area's heading and Translations at each language's row. Where
  gates nest, the innermost speaks for the page. A community's public page carries the same way
  in (`app/communities/[id]/edit-access.tsx`). A member has at most three requests open at once
  and makes at most six in a day, withdrawn ones counted, so asking and withdrawing in turn ends
  (`request_contribution`).
- One grammar of pills shows someone's permissions everywhere (`permissionSummaries`,
  `_frame/permission-pills.tsx`): Manages for a community, Edits for anything else, Requested,
  or Edits everything for a developer and above. They stand on the person's own Profile, a
  member's sheet and the Accounts list. Whoever asked withdraws an open request, and gives up a
  grant, on their Profile.
- Requests (`organization/requests`): developers and above approve a request, which grants, or
  decline it with a note (`decide_contribution_request`); each asks first, naming the person and
  the permission. Suggestions, the changes anyone signed
  in has suggested to a thing the site shows (`suggestions`), stand in the same queue, each
  opening in a sheet with Mark as made or Dismiss (asked first); the sender is told the answer and never who gave it
  (`decide_suggestion`).
- By hand: an admin grants a contributor on their sheet in Accounts (`grant_contribution`); a
  developer and above take a grant back there with a note (`revoke_contribution`).
- A role change ends what the new role may not hold (`profiles_end_contributions`): a developer
  holds nothing, a member keeps a community and loses the rest, and a request that can no longer
  be granted is closed.
- Every step is kept in `contribution_events` with who took it, read through
  `contribution_history`; grants and requests are read with what they cover in words through
  `contribution_access` and `contribution_request_list`. The queue reads every open request and
  suggestion a page at a time past the API's row cap (`everyRow`), and the counts in navigation
  and on the Overview are counted by the database (`waiting`), never from the rows read. In the
  sidebar and the phone's section menu the count follows Requests' name alone in the danger ink,
  never with a dot beside it (`_frame/request-count.tsx`).
- News goes on the `account` notification stream (`notification_messages`,
  `docs/Features/notifications.md`): deciders hear a request is waiting, and the person who asked
  hears the answer. A manual grant or removal is news only when the person making it chooses
  Tell.

### Adding to it

- A new tool: an entry in `TOOLS` with its section and least role, and a folder at its address
  whose page (or layout) calls `requireTool(id)` and exports `metadata = toolMeta(id)`. A tool
  whose records open in the sheet adds a layout with a `RecordSheet` and an `[id]/` page that
  names itself with `SheetTitle`.
- A record's address is its code, six capitals and digits (`M4X7QT`), or eight where a table's rows run to
  the many thousands. A new table that has pages adds `code text not null default
  public.short_code(6, 'public.<table>')` with its shape and a unique constraint, as
  `20261230150000_short_codes.sql` does. Its link builder takes the record (`Coded`), and its page reads the
  address with `addressed` (`apps/web/lib/dashboard/codes.ts`). Its place in
  `apps/web/lib/dashboard/addresses.ts` is what lets the proxy send an id on to the code before the page
  renders; a redirect thrown after a read, once a page streams, can leave the response open. The id stays the
  key, and is what a query, an action and a Storage path use. Members, devices and shared chats are
  addressed by their id. `packages/db/scripts/sql/check-codes.sql` proves the codes.
- A new section: an entry in `TABS` with its glyph, its place in a group, and a folder whose
  layout calls `requireTab` and draws a `ToolPanel`, and whose page opens the first tool.
- A new part of Settings is an entry in `ACCOUNT_SECTIONS`
  (`apps/web/app/dashboard/member/settings/sections.tsx`) with its least role and a component.

### Behavior

- The phone bar and the sidebar read the registry on the client from the address. The phone
  picker opens a top `Sheet` with `DashboardNavigation` and grouped `Option` links.
  The dashboard scrolls with the page at every width.
- A panel is keyed by the tool, so changing tools resets it. The route's `loading.tsx` replaces
  the old panel at once; the global `PageTransition` skips dashboard routes. A record opening
  inside a tool leaves the panel in place and raises the sheet; while the sheet is up the panel
  is inert.
- A press on a link into one of a tool's records raises the sheet at once, before the record's
  page arrives; a link into another tool's record changes the panel and opens that tool's sheet.
  Lowering waits for the sheet to go before the address changes, then steps back in history to
  the table (`apps/web/lib/dashboard/sheet-history.ts`), so the browser's Back leaves the table
  rather than raising the sheet again; a record opened by its own link is replaced by the table. A route's loading screen inside
  a sheet takes the same place as the sheet's own wait (`useInPageSheet`).
- A list filtered in the browser keeps its words and choices in its address
  (`useListAddress` in `apps/web/app/dashboard/_frame/list-address.ts`): Tracks, Devices and the
  Overview's groups. The address is replaced, so Back leaves the list rather than undoing a
  filter. A list that holds only the latest rows says so when a search finds nothing.
- A browser tab names the page and its section ("Activity, Push & Mails").
- Days are UTC. While the reader's own date is another, a chart calls its last day Today in UTC.
- A form with something unsaved asks before it is lost ("Discard changes": Keep editing or
  Discard). It says so with `useUnsaved` (`apps/web/app/dashboard/_frame/unsaved.tsx`), and lowering
  its sheet, a link to another page and closing the tab then ask. The verse editor, Add track, Add
  work, the alert composer and the AI prompts do. The announcement composer keeps its draft in the
  tab instead. The browser's Back, the site's search and a field dialog's own Cancel, Escape and
  scrim do not ask.
- The Overview and SubmissionAI run as the viewer, so row-level security decides what they
  count. The indexer needs someone when the last run stopped or when no run finished in three
  hours. A run whose only failures were documents finished: `ai_runs.documents_failed` says how
  many.
- A stranger who loads a dashboard address is sent to sign in by the dashboard's layout, before
  any page's gate runs, and comes back to the page they asked for (the address the proxy
  forwards as `x-ws-path`). A page below the viewer's role is not found.
- Every `revalidatePath` reads its address from the registry, which the registry test holds. A
  save that changes a public page's cached read expires its tag at once
  (`revalidateTag(tag, { expire: 0 })`), so the next visitor reads the change.
- If a page's code fails to load, the dashboard reloads the current address once, like the rest
  of the site (`apps/web/lib/use-page-retry.ts`). Try again always reloads the full address.
  A dashboard error without signs of missing or mixed code waits for that choice.
- Records are `Table` everywhere: declared columns and rows that link. A record usually opens on
  `Facts`. Members open on an overview, with profile edits under Profile.
- Switches and choices apply at once, hold their new state while the save is on its way, and go
  back if it fails. A failure is a toast (`Failure` in `apps/web/components/failure.tsx`); a
  reason inside a dialog stays in the dialog.
- No field shows a live tally of characters left or judges what is typed while it is typed.
  Checks report when the save is asked for, as `docs/Rules/design-system.md` has it.
- An empty state is as wide as its column whatever its stack aligns to (`EmptyState` in
  `packages/ui`), so an empty section never stands as a narrow box beside a full one.
- Server actions check the role before they write, and the database checks it again. An action
  answers an expected refusal with a sentence, since a production build hides a thrown action's
  message, and an update that matched no row is not a save.
- A grip drags by touch as well as by mouse (`useDragOrder`). The browser cancels a mouse's pointer
  as its own drag begins, so only a touch's cancel ends a drag; taken for both, it had stopped
  every mouse drag from landing.
- Figures share one treatment: a peak is a card with the figure in the `numeral` role and its
  note beneath, the danger ink only where the figure says something is wrong; every chart stands
  on a card; a share is one bar with the share in words beneath, so the bar is never the only
  way to read it.

## What it stores

The public client adds to `app_action_counts` through `count_app_action`. The only fields
are platform, activity, UTC day and the two counts. Developers and above read the daily
series through `app_action_days`. No account, device, content or query identifies a report.
The apps add to `app_activity_counts` through `count_app_open` using the public client.
The table has one pair of counters per day, platform and gap. Only developers and above can
read the totals through `app_activity` and `app_history_activity`. There are no individual
open records. Other sections read and write their features' tables through their functions.

- Members: `profiles`, `member_join_days`, `member_directory`, `member_snapshot`, `team()`, `set_member`,
  `document_signatures` through `document_signers` and `sign_document`.
- Permissions: `contribution_grants`, `contribution_requests`, `contribution_events`,
  `suggestions`.
- AI: `ai_source_summary`, `ai_sources`, `ai_documents`, `ai_passages`, `ai_runs`,
  `ai_library_makeup`, `ai_library_shelves`, `ai_limits`, `ai_usage_days`, `ai_usage_accounts`,
  `ai_prompts`, `my_ai_allowance` (Profile); writes `ai_sources.enabled`,
  `ai_documents.enabled`, `library_shelves.ai_enabled` and `ai_weight` (`set_library_shelf_ai`),
  the limits (`save_ai_limits`) and `ai_prompts.body` (`add_ai_prompt` where it has no row).
- Music: the catalog and studio tables through their functions (`docs/Features/music.md`).
- Writers: `writer_overview`, `save_writer_settings`, `request_writer_job`,
  `cancel_writer_job`, reading `quran_days`.
- Push & Mails: the notification tables, writing `notification_templates`, announcements and
  the devices through their admin functions. The Devices list filters by account link, type and status.

## What it touches

Accounts and roles (`docs/Features/accounts.md`), the page sheet (`docs/Features/page-sheet.md`),
the AI library (`docs/Features/ai-library.md`), the
providers' admin APIs for the bills, every
feature whose section it holds, and the navbar's account menu, which leads here.

## Decisions

- 2026-12-30: At the owner's request a record's address is a short code, with the UUID kept as the key and
  for links from before. Replacing the keys was looked at and set aside: the shipped apps read them as UUIDs.
- 2026-12-25: At the owner's request the phone's picker was redrawn. Every group had a row for its overview
  that repeated its name, and one long column ran past the screen.
- 2026-12-25: At the owner's request Signatures is set as the other pages are: each text by its name, with
  who has signed in a panel beneath, and Remove all in the menu beside it.
- 2026-12-24: At the owner's request the Line draws the eye wherever it appears. A picture opened to be
  changed brought it in without a sign. It now rises each time, and one swell of accent light goes
  round it as it comes and as it takes up another part. The page dims only for a question: a picture's
  choices must stay in view.
- 2026-12-24: At the owner's request a category and a collection in Studio open as pages of their
  own. They kept Studio's header over them, so a page two steps down read as its front. The header
  now folds away for Back, the trail and the page's own name, and the page slides the way it was
  gone to. Back is a round button beside the trail, which already names the page above, where the
  public pages, whose trail is in the bar, name it on the button.
- 2026-12-24: At the owner's request the Line is seen to open. A plus or a word that asks a
  question put it at the foot of the window in silence, often far from the press. It now rises as
  the page dims behind it, in every section set as one flow, and a press on the page closes it,
  which on a phone nothing did.
- 2026-12-24: A request to edit tells every developer by push and mail, and a withdrawn one no
  longer counted against the three that may stand open, so an account could ask and withdraw in
  turn without end. A day's requests are now counted too, six for a member, and the count is
  taken under a lock so requests sent at once cannot slip past it. The site and both apps word
  the new refusal.
- 2026-12-24: Typed words were lost in two places. Lines edited in place went back to what was
  stored when their save was refused; they now stay as typed and are tried again as the field is
  next left, while a refused name still goes back (`InPlaceText`). The Library's part editor let a
  step to another part discard what was typed; it now asks first, as the other editors do.
- 2026-12-22: At the owner's request, no action stands beneath content that grows: Remove moved to
  the head of a page, and a list's Add from under the list to over it. The access eye moved from
  beside the title to the end of the trail.
- 2026-12-22: At the owner's request, a section may be one flow rather than tables and forms, with
  its parts shared so other sections can follow. Editable words show a wash and a pencil at rest,
  and the header folds as a record's page opens rather than dropping out.
- 2026-12-18: At the owner's request, the member sheet's permission and role histories are
  tables, as Profile's permission history is, in place of a hand-drawn timeline, and its meters
  draw in ink rather than the accent, which marks only what is live.
- 2026-12-18: At the owner's request, the members list shows an app's version from the
  member's latest device where the account holds none, so Android builds before 524 get a pill.
- 2026-12-17: Supporting text moved below section titles so a count cannot separate
  the chevron from the words it opens. Chart notes moved inside the card so the reader
  can tell which graph they describe. See [Chart cards](#chart-cards) for the shared layout.
