# Communities

The submitters' communities around the world and online, kept on the dashboard by the people
who hold a grant for them and shown on the public site once published. Update this file in the same change that
makes it stale.

## What it is

Two kinds of record, each with a public view and a dashboard tool: Physical, the places where
submitters gather, and Online, their groups on Discord, WhatsApp, Facebook or Reddit.

### The records

- A community is a place: a city, with its area of the world, a description, a picture, and
  whether it is published. Its id is minted from its name by `communityId` in `packages/db`: the
  name in full, its words joined by hyphens (upstate-new-york, dubai), folded to ASCII, at most 32
  long, a number on a collision. Those minted before are initials (la, slc, oc) and stand until a
  developer changes one. The database holds the same shape and refuses the ids the section's own
  addresses take (`online`, `sitemap`, `areas`). The id is the public address and the key a member
  is tagged with.
- A vicinity is the wider place two or more communities share ("Greater Toronto"), so they are
  met as one place with several gatherings. The communities stay their own rows; a community
  names one vicinity or none (`communities.vicinity`). The two share the address
  `/communities/<id>`, and no id is both (`community_ids_distinct`, `community_vicinity_id_free`),
  so the rows say which one it is: `publishedVicinity` on the site, `Community.isVicinity` in the
  apps. A vicinity's id always holds a hyphen (`VICINITY_ID` in
  `apps/web/lib/communities/vicinities.ts`), since a shipped build of the app
  knows it by that. It is made from a community's sheet by the name typed there and goes with the
  last community to leave it.
- A community's id is its key and its address, `/communities/<id>`. It answers to other ids too
  (`communities.aliases`): a changed id keeps the old one among them, and a developer adds or
  removes one on the sheet's ID row (`id-fact.tsx`, `set_community_aliases`), where one can also
  be made the id, the two changing places. The id itself is removed from its own dialog once there
  is another, and the first of the others takes its place (`removeCommunityId`).
  The site sends another id on to the community's own address for good (`communityByAlias`, the layout of `/communities/[id]`); the app opens the
  same page by either (`Community.own`). No id is held twice, as an id or as another community's
  other id (`community_ids_distinct`). A build of the app from before this opens a community by
  its own id alone.
- A gathering (`community_meetups`) has a name as the community calls it ("Friday prayer"), a
  schedule (one date, daily, weekly, every other week, or monthly on the nth weekday), a start
  and an optional end, a place, a link to join where it meets online, up to eight tags, and
  notes. A community has any number. Its start is a time on the clock or a place by the sun: so
  many minutes before or after sunrise or sunset where the community is (`sun`, `sun_offset`),
  which has no end on the clock. A gathering may have a place, a link, both or neither.
- A location is an exact address with its notes and ways to reach it (website, phone, email,
  Instagram), named everywhere by its address's first line (`locationName` in
  `apps/web/lib/communities/address.ts`). One that Google placed no finer than an area is marked
  `approximate`, and the public page offers it as the general area and says whom to ask for the
  exact address, under a gathering and where the community lists a place and no gathering alike.
- A contact is a person to reach, whether or not they have an account, with their ways to be
  reached (phone, email, Instagram, Discord username). Contacts and locations are shared: one
  record can serve several communities, and a contact several online groups.
- An online group has a platform, a link, Public or Invite only, tags, the people to ask, and
  optionally the community it belongs to. The database refuses to publish an open group without
  a link (`online_communities_open_link`).

### People and names

A person belongs to one community: `profiles.community_id`, set by the person on their Profile or
the public Communities page, or by an admin on their sheet in Accounts. The tag is a fact of
their profile and grants nothing. Below contributor, a person joins only a published community.

A contact is shown by their name as it is kept, whole, on the public page, in the app and on the
dashboard; a name meant to be short is typed short. A reader without a sign-in reads it through
`contacts.short_name`, the one name column the public may read, which holds the name itself and
keeps its old name because every shipped build of the app asks for it so.

### Who writes

Who writes is a grant (`docs/Features/dashboard.md`, Permissions). A contributor edits the areas
they are granted; a member, once a developer approves their request, edits the one community
they asked for and stays a member. A keeper edits a community's facts, gatherings, picture,
contacts and places, publishes and unpublishes it, and reverts a change; adding a community takes
its area. Removing a community, a contact, a location or a group altogether is a developer's, in
the action as in the database. A member who holds no grant writes nothing, whatever community
they chose. Every change is in the content log with the account that made it, and nothing reaches
the public site until it is published.

Listings are held to the Listing standard (`/listing-standard`, `docs/Features/legal-policies.md`).
Every communities page closes on a notice that the pages are a directory and not an endorsement
(`apps/web/content/communities.ts`, `CommunitiesNotice`), which a community or group can be set to
leave off (`set_community_disclaimer`).

### The dashboard

The Communities section has two tools.

Physical opens on the viewer's own community as one card where they have one
(`physical/your-community.tsx`), which opens its sheet, with Change. Beneath it are four views chosen with a
segmented capsule (`physical/views.tsx`), each label with its count, each an address and the base
of the record sheet:

- Communities: every place under its area, in the areas' order, each area's rows dragged into
  order by a grip (`sorted-area.tsx`, `reorder_communities`). A search narrows the places, with
  reordering off while searching. A place the viewer holds on its own carries a You manage pill,
  and one not yet published a quiet Not public pill.
  Add community opens a city search with suggestions from Google. Add online group asks for
  a name and platform. Both open the new listing so the editor can add details.
- Contacts and Locations: every record under each region, with the communities it serves
  (`contacts-by-region.tsx`, `addresses-by-region.tsx`, `represents.tsx`). A record with
  communities in two regions is under both.
- Vicinities: each with its communities and where its tile's picture comes from
  (`vicinities-list.tsx`); a vicinity's sheet changes its name and its own picture
  (`save_vicinity`, kept by whoever keeps every community it holds).

A community's sheet (`physical/[id]/`) holds its facts from the registry (`fields.ts`), Public
the last of them; its locations and contacts as tables, each opening a page within the sheet,
with one pill that adds a new one by name or links a match; its gatherings as a table, each a
page within the sheet (`gathering-fields.tsx`, `add-meetup.tsx`) with its time as one fact (on
the clock with an optional end, or by sunrise or sunset with the minutes before or after,
`setMeetupTime`) and its link beside its place; its picture; its changes, a
page from the clock in the sheet's bar (`[id]/changes/`, `history.ts`): the latest thirty logged
edits in words with who made each and when, with Revert on each that still stands; and, for a
developer, Remove, beside Public page, the sheet's one primary button (`_frame/public-page.tsx`, the
same on every record's sheet). The ids are one row that scrolls sideways: a plus to add one, the id,
then the others that open it (`id-fact.tsx`).

A contact's ways are one row of pills (`ways.tsx`, `contact-facts.tsx`): a press opens a way's
field, whose Remove takes it off after asking, and Add offers the ways it lacks. A phone field starts with the
calling code of the community's country, formats the number as it is typed, and keeps it
international (`apps/web/lib/communities/phones.ts`, on libphonenumber-js). The actions that
save a number keep it the same way whoever sent it (`phoneAsKept`), so the app's editor, which
sends what was typed, stores "+966 55 198 9386" too: the site and the apps show the stored
words and none formats a number itself.

The dashboard shows the people of a published community to every account that opens it, as the
public page does: where the viewer's own read finds no one, `reads.ts` reads as a guest.

Online is one table of the groups in their own order, set by dragging a row
(`online/sorted-online.tsx`), which the public page keeps. A group's sheet holds its facts, the
people to ask, the community it belongs to among its facts, Published, and in its footer
Remove for a developer and Public page.

## The public pages

`/communities` has two views, Physical and Online (`/communities/online`). On the site a
Communities bar stands beneath the navbar on every Communities page (`CommunitiesBar` in
`views.tsx`, set by the section's layout), as the Library's bar stands over its pages. On the two
views the links share the home page's moving glass selection. Beneath them it is the way down to the page
(`lib/communities/trail.ts`): an area under Communities, a vicinity under its area, a place under
its area, its country where the area holds many (Europe, then Sweden, which has no page), and its
vicinity where it shares one; each step back a link, the page last. It has the bar's whole room
(`components/bar-trail.tsx`): where the way is longer than a phone's bar it scrolls sideways,
resting on the page's own name. An area, a vicinity and a place also have a back pill just above the title
(`trail-back.tsx`), naming the nearest step above with a page of its own, as the app's bar names
its back button, and on a phone it is the way back. The bar ends, on every Communities page, on
the communities' search (`CommunitiesSearch` in
`components/communities/communities-search.tsx`), a page search (`search.md`): a button that opens
the site's search panel on the communities alone, the first six before anything is typed, then the
places, vicinities and groups that match, each opening where it lives. No page beneath keeps a field of its own. The app's tab has its own navigation, so it has no bar.
The iOS Communities list uses the same lit town behind both views. On iOS 18 and later it fades
as the list scrolls.

### Physical

On the web, Recently listed comes first in both views of the physical directory. It shows up to
eight places, newest first by the creation date of each published community. A vicinity takes
one spot, ordered by its newest member. Edits leave the order alone. The apps still lead with areas.

- An area at a time, ordered for the reader by nearness (`near-areas.tsx`): the area holding
  their community, then by how near its nearest community stands to their city, then the area
  holding their country, then the areas' own order. Nothing folds on this page: an area's title opens the area, a
  forward chevron in the second ink right after the name, as a heading that leads on. On the
  site it is a link to the area's own page (`AreaTitle`); in the apps it raises the list of every
  community on that region (iOS `regionHeader` with `HeadingChevron`, Android `RegionLink`).
  Recently listed, with no page of its own, is its words alone. The summary and its link sit
  outside the title's link. The apps' Explore keeps the fold (`RegionHeader`), its chevron in the accent. Close beneath the title, a
  sentence in the body role, light, in the second ink says the area in plain words, open or folded: its first five communities by their
  own names, never a vicinity's, then how many more it has, as "Los Angeles, Orange County,
  Campbell, San Jose, Columbus and 7 more", with no full stop. The "7 more" is a link: on the site to the area's own page
  (`areaHref`), in the apps to the area's full list. On the web, hovering over the count
  or focusing the link with the keyboard shows the remaining names in order. Escape closes the preview.
  A country's own area
  does not say the country again; an area of many says each community's country in brackets, as
  "Riyadh (Saudi Arabia) and Dubai (United Arab Emirates)"
  (`areaSummary` and `AreaSentence` on the site, `RegionTitle.summary` and `regionSummary` in the
  apps, in the same words): on the communities' page of all three and on the apps' Explore.
- On the site's home page, `homePlaces` orders all communities, one from each area in turn, for the
  map there (`communities-map.tsx`), which names them by vicinity (`listedPlaces`). The first is
  the one named on it as it opens. It comes from the same area that starts open on the apps' Explore (`homeArea`), the one holding the reader's own community, else the
  one nearest their city, which is the one that leads; only without a city, the one holding their
  country. One opened or folded by hand stays as it was left when the city changes.
- Within a country's own area, each country has a row (`country-shelf.tsx`). On the web,
  `/communities` uses `large` cards, a little over one and a quarter across on phones
  (`place-shelf`, toward the apps' wider cards) and up to four on desktop. The native apps keep the wider cards. An area is one country's
  own when it holds that country alone (Turkey) or its title is the name of one it holds (the
  United States, which also holds Puerto Rico) (`areaIsCountry`, the app's `Area.isCountry`); its
  rows are titled only where it holds another country too, and its cards say their state. An area
  of many (Europe, the Middle East), and the places in no area, are one row with no title, a
  country's places together in it, and each card says its country in place of its state, so
  Stockholm reads Sweden; the area's own page does the same. The reader's own community leads (`ownFirst`), then the places within 200 km of their
  city, nearest first, then the rest of the reader's own country nearest first, then the rest in
  the order a keeper set (`nearFirst`, `lib/communities/order.ts`). No row ends on See all,
  on the site or in the apps: the link in the area's sentence is the way to every place in it.
  In the apps the link raises
  one sheet of every community (`CommunitySearch`): a search field, All and each area as a choice
  beneath it, opened on the area asked for, each community a row with its
  picture where a flag had stood on every row, as the suras' sheet sets each sura beside its
  painting. Explore links to the directory for search and keeps the area links.
- The places show as cards or as rows, chosen by two glyphs in the bar as Topics chooses its view:
  in the Communities bar beside its search on the site (`PlaceViews` in `views.tsx`, one glyph
  turning to the other on a phone), in the bar on the apps (`TileLayoutItem`, the Segmented in
  `StackBar`). The choice is kept on the device (`ws.communities.view` on the site and on iOS,
  `communities_view` on Android). As rows, each country's shelf is its places' rows under the same
  name, in the same order, each its picture, its name, where it is, and the seal or Nearby
  (`PlaceRow` on the site in a panel, `CommunityLine` and `PlaceLine` in the apps, the rows the
  sheet of every community sets).
  The page's own search, for places and groups online, is a button in its bar whose field stays
  as the list scrolls (`barSearch`, `BarSearch`).
- A vicinity's communities stand together as one tile where the first of them stood
  (`listedPlaces`).
- Where the reader is: the account's kept city, read on the server; a guest's kept in the
  browser (`useHere`); else about where the edge places the request (the CDN's visitor location
  headers, `requestHere`, read for the response and never stored). The country is the request's
  first (the edge's, else the region of the browser's first language), and is guessed from a
  nearby community only where neither says (`countryNear`).
- An area's page (`/communities/areas/<area>`) is every place in it as a grid (`PlaceGrid` in
  `area-grid.tsx`), found in the bar's search above, a 404 for an area that names nothing or
  holds no place. The subheading names the first five communities and counts the rest,
  with the same preview as the directory. The navbar's
  Communities panel lists the areas that hold a community (`listedAreas`).

A tile (`CommunityTile`, `VicinityTile`, `TilePills` in `apps/web/components/communities/`) takes
the community's picture as its backdrop where it has one, a vicinity's its own or the first of
its communities'. For Unsplash photos the browser picks a width for the tile and screen density.
The picture and its blurred layer share that download. If it fails the tile tries the original.

### Online

The groups as a list in the dashboard's order (`online-list.tsx`), each with its platform's mark,
"Based in" a published community where it names one, its tags, what it is, and Join where it is
open or Request to join where it is by invite: a message to the first of its people who can take
one (`requestHref` in `lib/communities/request.ts`). Its people are never listed beside it.

### A community's page

`/communities/<id>` (`[id]/page.tsx`, `[id]/details.tsx`), rendered on request since the next
gathering is counted from now:

- The header: the way back, the city as the title with its state and country beneath, over the
  community's picture where it has one. At its trailing end stand the way to make it the
  reader's community (the chooser) and the way to edit (`[id]/edit-access.tsx`): Edit for a
  keeper, Request to manage with an optional note, Requested while a request waits, or a sign-in
  first.
- Gatherings, the soonest to meet first (`bySoonest`): each by its name, with how long until it
  next meets (`untilWords`, kept current by `UntilPill`; past a day, the days are counted by the
  calendar on the community's clock, as the agenda names them) and its tags, its notes, then When (the
  schedule in words, `scheduleWords`, over the times on the community's clock) and Where (the
  address, the location's notes, its ways to reach, and Address, one button for Apple Maps,
  Google Maps and Copy address, `apps/web/components/map-links.tsx`). The sittings of one name
  that fall the same way stand together. A gathering on a single date leaves the page once it is
  over.
- A start by the sun reads as it was given ("1 hour before sunrise") with the time it comes to
  on the day it next meets under it ("5:21 AM today"), worked out from the community's own
  coordinates as the prayer times are (`sunStart`, `prayerSchedule`); without coordinates the
  words stand alone and the countdown goes by the time kept when it was saved.
- A gathering online closes with Online: the link's host and Join. Its times name the clock
  they are on ("8 PM to 10 PM, India Standard Time", `zoneWords`), since its readers are on
  others, and the reader's own time follows in brackets, close under them, where it differs
  ("(6:30 AM to 8:30 AM your time)", `LocalTime`, in the browser alone, so the page's markup is
  one for every reader).
- The places it gathers that hold no gathering close the section one to a row. A community with
  a place and no gathering lists the place under Where we gather, and says no times are listed
  and whom to ask, unless every place is given as its area, whose own note has said whom.
- Contact persons (`ContactPersons`): each name with the ways to reach them. A number opens a
  text, never a call; a Discord username is plain words.
- Its groups online, as the Online view lists them.
- Prayer times where it gathers (`community-prayers.tsx`), worked out on the reader's device as
  Practices works them out (`docs/Features/practices.md`).
- Help with this listing (`[id]/help.tsx`): Request to manage and Suggest a change, a one-off
  change sent through `submit_suggestion` that whoever keeps the listing makes; for a keeper,
  Edit.
- With no gathering set the page sends a reader to the people, and with no one to reach to the
  organization's address (`site.contact`), the mail's subject naming the community. Nothing
  records the request but the mail itself.

A vicinity's page (`[id]/vicinity.tsx`) shows the number of communities in the vicinity above
their cards on the site; the apps open on the cards, the bar naming the vicinity. Each card there
carries a chevron in its bottom trailing corner, after Selected or Nearby (`leads`), on the site
and both apps: it says the card opens the community. The apps draw it as a count is. The site
draws it in the liquid glass (`OpenMark`), which moves as the pointer reaches the card. On the site and both apps, Upcoming gatherings groups rows under Today, Tomorrow
or the date. Each row shows the countdown beside the gathering name and the city, schedule
and times on one line that can wrap. A centered chevron leads to the community. Gatherings
without a next date appear under Later without a countdown. The page ends with Contact persons,
Help with these listings (`VicinityHelp`) and Also nearby.
It has no prayer times.

Also nearby (`[id]/also-nearby.tsx`, `alsoNear`) closes a community's page and a vicinity's: the
others within a drive, then the rest of the country, nearest first, eight at most. A vicinity's is
read from the nearest of its places and names none of them. Both apps have it on both pages.

The community's own place carries no maps link; only a location does. Structured data
(`docs/Features/metadata.md`) is a `WebPage` about the community's `Place` and an `Event` for
each gathering from the next one (`nextGathering`); a daily one repeats by the day, and one with
a link is online, or mixed where it has a place too, with the link as its `VirtualLocation`.

### The chooser

`choose-community.tsx` is a dialog over a search field and the communities under their regions,
the person's own region first and then by nearness. The field finds every word typed in the
city, state, country or area, accents and case aside, and a country by its common short name
("UAE"; `ALSO` in `match.ts`). None, to leave one's community, is offered only while there is one
to leave. The member settings' chooser
(`apps/web/app/dashboard/member/settings/community-fact.tsx`) lists every community with no
search.

### Reads

The public reads are the publishable key's, so row security shows only what is published and the
contacts of what is published, and of a contact only `id, short_name, phone, email, instagram,
discord`. They are cached an hour under the `communities` tag, which every save in the
Communities section expires and `pnpm db prod:revalidate` refreshes. Contacts and locations come
in their link's position, then by id. `/communities/sitemap.xml` lists each page. The home page's
shelf lets the reader narrow the places by area (`docs/Features/landing-page.md`).

## Where it lives

- `apps/web/app/dashboard/contributor/communities/`: `layout.tsx` gates the section; `physical/`
  and `online/` are the tools, each a `RecordSheet` over its views; `fields.ts` holds the
  registries of facts; `reads.ts`, `actions/` (a file per record), `history.ts` (a community's
  changes and their reverts) and `links.ts` beside them.
- `apps/web/app/communities/`: the public index (`(index)/page.tsx`), a community's or a
  vicinity's page (`[id]/`, whose layout answers 404 for one that is not published), an area's
  page (`areas/[area]/`), Online and the section's sitemap.
- `apps/web/components/communities/`: the tiles, the prayer times, the online list and the
  page's tree (`branches.tsx`). `apps/web/components/map-links.tsx`,
  `apps/web/components/copy-address.tsx` and `apps/web/components/suggest-field.tsx` are shared.
- `apps/web/lib/communities/`: `index.ts` (the public reads, cached), `time.ts` (when a
  gathering falls and next meets on a zone's clock), `near.ts` (nearness, pure; `NEAR_KM` is
  200), `match.ts` (the words typed and `placeText`, everything a place is found by), `order.ts`,
  `vicinities.ts`, `areas.ts`, `address.ts`, `maps.ts`, `phones.ts`, `request.ts`, `viewer.ts`
  (who is looking, on the server) and `use-here.ts` (the city nearness reads in the browser),
  most with a node test beside them.
- `apps/web/lib/geocode.ts`: Google's Places Autocomplete, Geocoding and Time Zone APIs, on the
  server with `GOOGLE_MAPS_API_KEY`. `apps/web/lib/practices/zone.ts`: the zone at a community's
  coordinates where it keeps none.
- `apps/web/lib/dashboard/communities.ts`: the communities as choices for the tag.
- `apps/web/content/communities.ts`: the copy the site and the app share.
- `packages/db/src/community-id.ts`: the id formula, with its test. `pnpm db check communities`
  holds the database's rules.
- The app's side is in `docs/Features/ios-app.md`.

## How it works

- Every write is a database function (`save_community`, `save_meetup`, `save_contact`,
  `save_location`, `save_vicinity`, `save_online_community`, the links and unlinks, the reorders
  and the removes), each taking a patch of the keys the registry edits and checking the right
  (`can_save_community`, `can_keep_community`, `can_keep_contact`, `can_keep_location`,
  `can_keep_vicinity`; developer for removing a record altogether). The browser's roles hold no
  write on the tables, and the policies decide reads alone: the public reads what is published,
  and a contact or a location where a community or group it answers for is published; a
  signed-in member reads the same, a keeper the communities they keep whole (`kept_communities`),
  and a contributor and above every one.
- The add actions pass `fresh`, so `save_community` and `save_online_community` refuse an id
  already taken. A save with no key makes a new row, its key a time-ordered UUID.
- An address field asks the server for Google's suggestions as it is typed (`suggestAddresses`),
  and a chosen one travels as its place id behind a mark (`pid:`), so the save geocodes the place
  itself and saves what Google returns (address, locality, region, country, coordinates, place
  id, and for a community its area). Words typed and left, or a suggestion that does not resolve,
  are refused for a location.
- A community whose `time_zone` is empty gets one at read time from its coordinates with
  `geo-tz` (`zoneAt`, called by `publishedCommunities` and cached with the rest), so nothing is
  written; a zone kept in the row wins.
- The sheets draw their facts through `RecordFacts` from the registries in `fields.ts`, so a new
  piece of data is one entry and a key the function allows. A server component hands a client
  component a bound action, never a function of its own.

## What it stores

- `communities`: id, aliases, name, description, address, locality, region, country, area,
  vicinity, latitude, longitude, place_id, time_zone, image_url, published, disclaimer, position.
  `communities.area` is snake case (`united_states`, `middle_east`).
- `community_areas` (id, title, position, countries), `community_meetup_kinds` (id, title,
  position) and `community_vicinities` (id, title, position, image_url): reference rows, not
  lists in code, which the site, the app and the grants read. A community's area, vicinity and
  a meetup's kind are held to them by triggers, and one in use keeps its id; a title changes
  freely. The first areas and kinds are in
  `packages/db/scripts/fixtures/040_community_reference.sql`.
- `locations` (name, address, latitude, longitude, place_id, approximate, notes, website, email,
  phone, instagram) and `community_locations` (which places a community gathers at).
- `community_meetups`: community_id, location_id, name, tags, repeat (once, daily, weekly,
  fortnightly, monthly), nth, from_date, on_date, weekday, starts_at, ends_at, url, sun
  (sunrise, sunset), sun_offset (minutes, below zero before), notes, position, and `kind`,
  worked out by `save_meetup`. The older columns stay for shipped app builds: a daily gathering
  keeps a weekday and one by the sun keeps in `starts_at` the time it came to on the day it was
  saved.
- `contacts` (name, short_name which is the name as the public reads it, phone, email, instagram,
  discord) and `community_contacts`.
- `online_communities` (id, name, platform, url, description, tags, community_id, access,
  position, published, disclaimer) and `online_community_contacts`.
- `profiles.community_id`.

The database holds the formats the dashboard's fields check: an image address starts with
https://, an email is one address, an Instagram handle is the handle alone, a phone is
international (`contacts_phone_check`). All of these tables are content: logged, never truncated,
and synced down by `pnpm db sync`, which copies a contact's phone and email as null
(`BLANKED_COLUMNS` in `packages/db/scripts/lib.sh`), so no laptop holds how to reach a real
person. The read-only role the sync and CI use may not read those two columns at all.

## Staying compatible

The app is a shipped build that reads these tables by column, with a copy of the `communities`
pack on the phone, so a change to their shape reaches a reader only when they update. A column
an app build selects is never renamed or removed, and never made nullable where that build
decodes it as required (`weekday`, `starts_at`, `notes`); a new shape is a new column or a new
table, which an older build does not read. What is likely to change is rows: the areas and the
kinds of gathering are tables for that reason, read at every launch. A table added to a pack an
older build holds would have it refuse the whole pack, so new reference tables travel as a pack
of their own (`community-reference`, `docs/Features/offline.md`). A change of meaning an older
build cannot show is paired with a notice asking for the update.

A build from before 4.15 reads a repeat it does not know as weekly and knows nothing of the sun
or the link, so it shows a daily gathering as weekly on the weekday the row keeps, a start by
the sun at the time kept in `starts_at`, and no way to join online. An older editor that saves
`starts_at` or `ends_at` alone leaves a start by the sun as it was (`save_meetup`).

A build up to 4.19 takes any id with a hyphen for a vicinity's. It lists a community whose own id
holds one as any other, but opening it, from the list or a link, says "There is no such
community." until the app is updated. A hyphenated id among a community's other ids costs such a
build nothing but the link made with it.

## Removing a contact's details

The change log keeps whole `contacts` rows, name, email and phone with them, and
`community_history` shows them to contributors, so removing a contact from the dashboard leaves
their details in the log. When a person asks to be removed, a developer does it in one
`pnpm db prod:run` file, in one transaction, then runs `pnpm db prod:revalidate`:

```sql
-- The contact, its links, and every logged value that named it.
delete from public.contacts where id = '<contact id>';
update public.content_changes set old_value = null, new_value = null
where (table_name = 'contacts' and row_key ->> 'id' = '<contact id>')
   or (table_name in ('community_contacts', 'online_community_contacts')
       and row_key ->> 'contact_id' = '<contact id>');
```

The delete cascades to `community_contacts` and `online_community_contacts`. Only the change
log's values go; who edited and when stay, so the log still shows that a contact was removed.

## What it touches

Accounts and roles (`docs/Features/accounts.md`), the dashboard and its permissions
(`docs/Features/dashboard.md`), Practices for prayer times and zones, Google's Places, Geocoding
and Time Zone APIs, the home page, the navbar's Communities panel (`docs/Features/navbar.md`),
metadata, and the iOS app.

## Decisions

- 2026-12-21: At the owner's request, a group online's page in both apps is set closer to a
  community's: its tags stand just over what it is, the words in the lead, Join a step beneath, and
  the footnote a section's step below. Each had stood the same distance from the next.
- 2026-12-19: At the owner's request, the site's rows of places are a little larger on a phone,
  and the app's bar marks the reader's own community with the filled seal Selected wears, green
  with its check white, where an outline in the accent read as off brand.

- 2026-12-18: At the owner's request, on the site the places' grid or list is one glass glyph
  that turns to the other view, on every width, as Topics' is; the two glyphs in a track are
  gone. An area's sentence under its title, here and on the home page, keeps to a reading
  width.
- 2026-12-18: At the owner's request, the Communities page's areas no longer fold, on the site
  and both apps: a title opens its area, with a forward chevron in the second ink, not the
  accent. The home page and Explore keep their folds.
- 2026-12-18: At the owner's request, a community's card on a vicinity's page carries a chevron
  in its bottom trailing corner, on the three platforms, so it reads as something to open. Cards
  elsewhere (the list's shelves and grid) are unchanged.
- 2026-12-18: At the owner's request, the apps' vicinity page drops the line counting its
  communities, the countdown beside a gathering's name in the site's vicinity rows is the small
  pill, which the regular one stood taller than the title's line, and the drawing behind the iOS
  list is held at half its strength. The Android list has no drawing.
- 2026-12-17: At the owner's request, the places can be shown as rows, on the site and in both
  apps. The apps' list button, which raised the sheet of every community on All, gave way to the
  choice, since the rows now stand on the page; the area's link still raises the sheet.
- 2026-12-17: At the owner's request, the apps' Communities page opens its search from the bar, in
  a field that stays as the list scrolls.
- 2026-12-17: At the owner's request, a vicinity's page has Also nearby, on the site and in both
  apps. It ended on Help with these listings, with no way on to the communities around it.
- 2026-12-17: At the owner's request, a community's ids stand in one row with Add first, and Public
  page is a primary button. On a phone the id broke in the middle of a word beside Add, so Add is
  a plus alone there, which leaves the id its room.
- 2026-12-16: At the owner's request, a community's picture in the apps stops growing at 320
  points tall (`pictureFrame`), keeping the column's width. At 3:2 of a Mac's or an iPad's width it
  filled the window before anything about the community showed. Its shade is measured for the
  shape it is drawn at.
- 2026-12-16: At the owner's request, a community's id is its name in full with hyphens
  (upstate-new-york), where it was the initials (uny), and an id typed by hand may hold hyphens.
  They had been refused because the hyphen told a vicinity from a community at their one address;
  the rows tell them apart now. The id a community was made with can be removed, not only joined
  by others.
- 2026-12-16: The area that starts open on the home page and on Explore is the one nearest the
  chosen city. It went by the phone's or the request's country, so with a city in Australia on a
  phone set to the United States, Australia led and the United States stood open.
- 2026-12-16: At the owner's request, an area's title no longer says how many places it holds, on
  all three; the sentence beneath it says how many more there are.
- 2026-12-16: See all under a long row was removed on the site (with its sheet) and in the
  apps, whose Explore regions gained the sentence, at the owner's request: the "N more" link in the area's sentence
  does its work.
- 2026-12-16: The search finds a vicinity by the name its card has. "San" found nothing beside a
  card titled San Francisco Bay Area, since only the towns' own names were looked through, on the
  site and in both apps. The site lists the vicinity itself; the apps find the places it holds.

- 2026-12-15: At the owner's request, an area's title says how many places it holds, in the
  same face and the second ink, on the site and in both apps, so a folded area says what is
  under it. It stood after the name at first and moved the same day to the trailing end, before
  the chevron.
- 2026-12-15: The app's sheet of every community showed its filters indented past the field and
  the cards, cut short of them at the trailing end, with an empty band above and a section's gap
  beneath. They had moved from a pinned bar into the list as its first row, as History sets its
  own, but this list is grouped where History's is plain: a grouped list insets a section from
  the screen's sides and spaces it from its neighbors, and the row added the page's margin again.
  The row adds no margin of its own, its section keeps no gap to the first region, and the list
  begins close under the search field.
- 2026-12-15: The bar's search looked narrowed to the country on a community's page: a match
  opened from the field left it focused with its list marked shut, so the next search showed
  nothing. The list now depends on the words and the focus alone. It finds every community and
  group from every page.
- 2026-12-15: At the owner's request, the Communities bar's search stands on every Communities
  page, beside the trail as beside the two views, and an area's page lost the field over its
  grid. A phone's trail is the page alone, since the step above left the field too narrow for its
  prompt. A match pressed in Safari now opens: the field's blur had closed the list under it.
- 2026-12-14: At the owner's request, the communities' search on the site is a field at the
  trailing end of the Communities bar on the two views, in place of the dock's round button at
  the foot, which read as no search at all. The home page's Communities still opens the dock on
  the same search. `SearchField` takes a `small` size, 32 tall as a segmented control is, for a
  field in a bar.
- 2026-12-14: Taking back a community's edit is one database decision
  (`revert_community_edit`): the row is locked and compared with what the edit left, and the undo
  goes through the same save or link in the same transaction, refused with "Changed since" when
  another contributor changed it in between. The dashboard had checked and saved in two requests,
  so a change published between them was undone too.
- 2026-12-14: An address whose lookup failed (the map unreachable, a refused key) is not saved,
  and the community keeps the place it had. It had saved the new words with no coordinates beside
  the old city, country and zone, a place made of two.
- 2026-12-13: At Sarim's request, a back pill stands just above the title of an area, a vicinity
  and a place, beside the Communities bar's trail, as the apps' back button stands.

- 2026-12-10: At the owner's request, See all raises one sheet of every community, with All and
  each area as choices, opened on the area of the row it ends, in place of a sheet for that row's
  country or area alone, on the site and in the app; the app's list button and Explore's search
  raise the same sheet on All. A region's flag stands once beside its title, and each of the
  app's rows shows the community's picture where it repeated the flag, as the suras' sheet shows
  a sura's painting. The chip saying how long until a gathering counts days by the calendar on
  the community's clock, on both platforms: rounding the hours, early on a Thursday it said "In
  3 days" over both Saturday's and Sunday's gatherings. A section title that folds draws its
  chevron in the accent on the site (`Disclosure` as a heading, the area titles' `FoldTitle`),
  as the app's `FoldTitle` does; the site had set it in the third ink.
- 2026-12-09: At the owner's request, the Communities front page no longer opens on Your
  community, on the site or in the app's list; a reader's own community is chosen and changed on
  its page, in the dashboard, and in the app's Practices and Settings, and its tile is still
  marked as theirs.
- 2026-12-09: At the owner's request, the site's Communities pages stand under a bar of their own
  holding the Physical and Online choice, as the Library's do, and beneath them the way down to
  the page (area, country, vicinity, place) in place of each page's back button, and a vicinity's Upcoming
  gatherings are an agenda by day of rows on one card, on both
  platforms, in place of a tree of headings, pills and links that was hard to scan. A card
  for each gathering was tried and turned down.
- 2026-12-09: The reader's own time for a gathering online stands in brackets against the line
  it restates; a step apart and bare, it read as one more time of the gathering. Where every
  place is given as its area, "No times are listed yet." is gone: the place's note already says
  whom to ask, and the two notes stacked. The other places closing Gatherings stand one to a
  row; two to a row held a lone place, and its note, to half the width.
- 2026-12-09: A gathering may repeat daily, start by the sun and meet online, after a community
  in Chennai asked to list three daily gatherings in Tamil on one link, two of them set from
  sunrise and sunset. They are columns on the gathering (`url`, `sun`, `sun_offset`) and one
  more repeat, not an online group: an online group is a standing place to talk with no times,
  and these have times and belong to a city. The sun is read at the community's own
  coordinates, so no place is asked for twice. The app's editor offers the same three from
  4.15.
- 2026-12-08: A community answers to more than one id, and a change of id keeps the old one, so
  a link made to the old address still opens the page; a change had left the old address naming
  nothing (rsa for Riyadh could not be put right). A contact is shown by their name as kept,
  whole: the short form the database made cut a name its owner had given, and a name meant to
  be short is typed short. On a record's Reach row, Add stands at the pills' height.
- 2026-12-08: An area of many countries is one row, on the site and in the app: a row a country
  had stood Riyadh and Dubai each alone on a line of its own. A place given as its area says so
  where the community lists no gathering too, with the note beneath it cut to "No times are
  listed yet." where every place has already said whom to ask; it had said so only under a
  gathering, so Chennai and Ahmedabad read as exact addresses.
- 2026-12-08: A phone number is spaced where it is saved, not where it is shown: the app's
  editor had stored bare digits, which the app then showed unspaced. The numbers already stored
  bare are respaced by a one-time edit of production's content. The home page's communities and the app's Explore row
  pass each card its country as the Communities page does; they had shown the state.
- 2026-12-06: In an area of many countries each card says its country in place of its state, with
  no title over its row, on the site and in the app.
