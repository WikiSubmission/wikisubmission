# Practices

The five daily prayers and the month of fasting, for one city the reader keeps. Update
this file in the same change that makes it stale.

## What it is

One area, Practices, with no tabs, as in the app: Prayer times (`/practices/prayer-times`), whose
cards open the rest. Fasting (`/practices/fasting`) opens from its card, and Any place, the last
card, looks up anywhere in a sheet. `/practices`, the navbar's link, opens on the prayer times.
One city serves both views and the dashboard, so it is chosen once.

### The city

The city has its own card on the prayer times and a footnote under the month's days on Fasting.
Change and Update open the city dialog: a `FieldDialog` titled Your city whose field suggests
cities as they are typed (`SuggestField`), Use my location, Save, and once there is a city,
Remove, which asks first. When no city is saved, both web views show a Your city card with a Choose a city button.
It shares its width, left alignment and spacing with How to pray on the prayer times page.

Use my location (`lib/practices/locate.ts`, `lib/practices/use-follow.ts`) takes one coarse fix
from the browser, only ever from a tap, and asks the server for its city (`placeAt` in
`lib/practices/actions.ts`): the point rounded to about a kilometer, named by Google's reverse
geocoding (`lib/practices/reverse.ts`, or "Your location" where nothing is named), its zone from
`geo-tz`. The city then follows the location as the app's `PlaceFollower` does: as Practices
opens, whenever the last look was, since opening it is the person asking, and only where the
browser already allows the location, one coarse look; a move past 20 km, or the same place named better, becomes the city. A city chosen
by name, kept from Any place, or removed, stops the following.

Signed out, a caption at the foot says the city is kept in this browser and links Sign in to
keep it on every device, returning to the same view with a shared look-up's `?q=` kept. Signed
in, the city is the account's, read on the server, and a change is saved as it is made.

### Prayer times

At the head, where the day stands and what comes next, as the app's head and widget say it:
"It's noon." (or "The sun is up." between sunrise and noon), then "Afternoon in 2h 5m."
(`standing` in `lib/practices/index.ts`), then a thin bar from the one moment to the next
(`Meter`).

Then Today: the five prayers, each its time on the city's clock, with Schedule opening the next
30 days in a sheet (`schedule.tsx`). Sunrise is not a row: it is not a prayer, only the end of
the dawn prayer's time. The row whose time it is is live and says how long ago it began; the
next says how long until it; a prayer passed steps back. After the night prayer the dawn row
shows tomorrow's dawn; before dawn the night row is live, for last night's prayer. A footnote
gives when the times were read and the zone, with a `RefreshButton`.

Then the app's modules as cards, in the app's order:

- **Prayer direction**: the qibla's bearing and the way it points ("94° East", `qiblaFor` in
  `@ws/practices`), opening a sheet (`app/practices/qibla.tsx`) with the method as a segmented
  choice (Worldwide, the great circle, and North America) and on a phone a live compass. iOS
  Safari gives `webkitCompassHeading` only after asking, so there the compass starts from a tap;
  other phones read the absolute orientation (`lib/practices/use-compass.ts`). Until the reader
  picks a method the city's region decides (`qiblaMethod`), as in the app. No map.
- **Prayer times by email**, signed in only (`app/practices/notifications-card.tsx`, read by
  `lib/practices/notify.ts`): the prayers' emails (`email.prayer`, off until chosen), from and to
  the preference rows the dashboard's notification settings write. A footnote sends a reader to
  the app for notifications on the phone.
- **Fasting**: where the month stands, the way to the Fasting view.
- **Your city** (`app/practices/city-card.tsx`): the city with Change, and a footnote saying
  whether it came from the location or was set by hand.
- **Your community**, for a signed-in Submitter (`app/practices/community-card.tsx`, read by
  `lib/practices/community.ts`): its city and when it gathers, with Change opening the
  communities' chooser, ordered by nearness to the reader's city.
- **Afternoon prayer**: the method in use, opening the midpoint's sheet
  (`app/practices/midpoint.tsx`).
- **Any place**.

The app's map and its widget have no counterpart on the site.

### Any place

Any place (`any-place.tsx`) looks up any city without keeping it, in a sheet: a field that
suggests cities, and the place found by the words in the address
(`/practices/prayer-times?q=Cairo`, resolved on the server), so a look-up can be shared; closing
the sheet clears the address. The place is told as the app tells it (`PlaceDay`): the city with
its region and country (`placeName`), its clock now with the zone's everyday name and how it
stands to the reader's city (`placeClock`, `clockGap`), where its day stands, its prayer times
on its own clock, the prayer direction by the reader's method, and Use as your city. A place
found is remembered by the server for its words (`locateCity`, up to 500).

The app's `AnyPlaceSheet` tells a place the same way but opens no look-up from a link, so the
association leaves a practices address with `q` to the browser
(`packages/site/src/app-links.json`).

### How to pray

A card under the prayer times, signed in or not, opens the Contact Prayer in a sheet
(`app/practices/prayer-guide.tsx`, its words in `content/prayer-guide.ts`). The sheet opens on
its contents: every step as a row under its part (what it is; preparing: the times, the
ablution, the direction, the intention; the prayer itself position by position; how many units
each prayer has; notes), then the whole recording. A row opens the guide at that step; within
the steps Previous and Next move one at a time, and the sheet's All steps button returns to the
contents. Each step that Dr. Rashad Khalifa's recording Principles of Contact Prayer shows opens
a clip of it, played from the Library's file between two times. Above a step, progress is a
segment a part with the part's steps as dots; a verse cited in a step opens its verse sheet over
the guide, and the guide comes back on the same step. The address `#how-to-pray` opens the
contents. The words of The Key stand as the site's scripture passages: the transliteration, the
meaning in the voice, the verse beneath.

The app holds the same guide (`Features/Practices/PrayerGuideSheet.swift`, its words in
`PrayerGuideContent.swift`, kept in step with the site's by hand): the site's card among Practices'
modules (the guide's name, its line and the action that leads, Learn how to pray), and under
Choose a city where no city is kept, opening a sheet on the same contents as a grouped
list, a row a step with its picture. A step is pushed on the sheet's own stack: the bar names
its part and leads back to the contents, the step says where it stands ("Step 3 of 8"), and
Previous and Next stand at the foot. Clips play in the system's player and a verse opens its
sheet. The app draws no progress strip: the contents and the bar say where a step stands.

### Fasting

Fasting opens on where today stands: how many days until the month begins, or which fast it is
("Day 12 of 30") with when it begins at dawn or breaks at sunset. Then the month's facts with
their year (first fast, last fast, the Night of Destiny) and every day of the month as a table,
dawn and sunset on the city's clock and the fast's length, today chosen. The word is Fasting,
never Ramadan (`docs/Rules/voice.md`).

### The profile's glance

The Profile overview's Practices group shows the city as a fact with its edit glyph, then Time,
the city's clock with its zone's name, then Prayer and Fasting as one line each
(`practicesGlance`), each opening its view. The glance is read again each minute and on
returning to the tab. The list ends on Notifications: where they stand, with its pencil.

## Where it lives

| Path | Holds |
| --- | --- |
| `packages/practices` | The pure calculations and their reference tests: `prayerSchedule`, `prayerNow`, `fastingMonth`, `fastingMonthOf`, validation |
| `packages/db/supabase/functions/_shared/contract/practices.ts` | `PracticePlace`, the schedule and the fasting month as the wire carries them |
| `apps/web/app/practices` | The two pages, their frame (`frame.tsx`), `prayer-times.tsx`, `schedule.tsx`, `any-place.tsx`, `fasting-month.tsx` and the cards named above |
| `apps/web/components/practices/city-dialog.tsx` | The city dialog, which the pages and the dashboard share |
| `apps/web/lib/practices/index.ts` | Labels, the city's clock, a day's prayers (`prayerDay`), where today stands in the month (`fastingNow`), with tests |
| `apps/web/lib/practices/` | Server actions (`actions.ts`), the account's city (`city.ts`), the city hook (`use-city.ts`), the clock (`use-now.ts`), the lookup limit (`limit.ts`), the zone at a point (`zone.ts`) |
| `packages/practices/src/first-fasts.json` | The first and last fasts of the coming years for a set of cities, written by `packages/practices/scripts/first-fasts.ts` |
| `apps/web/app/dashboard/member/profile/practices-summary.tsx` | The Profile overview's group |
| `apps/web/app/api/practices/prayer-times/route.ts` | The public schedule endpoint |
| `packages/db/supabase/migrations/20261012080000_practice_places.sql`, `packages/db/scripts/sql/check-practices.sql` | The city's table and its check |
| `apps/android/app/src/main/kotlin/org/wikisubmission/android/features/practices/` | The Android app's Practices room: the city (`City.kt`, `Places.kt`, `CitySheet.kt`, `PlaceMap.kt`), the zone at a point from the bundled table (`Zones.kt`, written by `apps/android/scripts/zones.mjs` from the same `geo-tz`), the times, the fasting month and the qibla (`Prayers.kt`, checked by `PracticesTest.kt`), and its screens (`PracticesHome.kt`, `PrayerViews.kt`, `PracticeSheets.kt`, `QiblaScreen.kt`) |

`packages/practices/src/first-fasts.test.ts` asserts the fasts on the site's side and
`apps/ios/WikiSubmissionTests/FastingMonthTests.swift` on the app's, so the two calculations
cannot drift apart.

## How it works

The prayers are Adhan's Karachi method: 18 degrees for dawn and night, the shadow-length
afternoon, sunset for the sunset prayer. A reader may move the afternoon to the midpoint between
noon and sunset, off by default (`MIDPOINT_PREFERENCE`, `practice.midpoint`): an account keeps it
among its preferences (`set_preference`), a guest's notification device among its settings
(`set_notification_device`), and a phone and a browser keep their own
(`ws.practices.midpoint`). The calculation reads it as `midpoint` beside the place
(`prayerSchedule`), so the page, the schedule, the glance, the reminders and the emails all
follow it. Its sheet says what it changes in practice: on most days the midpoint comes up to half
an hour before the shadow-length time, and later only on short winter days far from the equator,
as the calculation itself gives for the equator, 30, 34 and 51 degrees across a year.

Civil days are aligned at solar noon, so Kiritimati and Samoa read right across the date line.
Past 48 degrees north or south, where a summer sun may never sink 18 degrees, dawn comes no
earlier than a seventh of the night before sunrise and night no later than a seventh after
sunset, so London's and Stockholm's June nights keep night, dawn and sunrise in order. The
version is `karachi-18-v2`; the iOS app's own calculation applies the same bound. Times are
whole minutes. An event that cannot be worked out at all, as in a polar day, is null and reads
Unavailable. A time zone is stored as given, not as the runtime resolves it.

The month of fasting is counted as Masjid Tucson counts it. The new moon nearest twelve
lunations a year from 2026's (17 February, 12:01 UTC) is found with `astronomy-engine`. A lunar
day begins at sunset: a new moon born before the city's sunset on its local day makes the next
day the first fast, and one born after it the day after that. The month's last fast is the day
of the next new moon if it is born before that day's sunset, the day after if not. The Night of
Destiny, the 27th night, begins at sunset on the 26th fast. Where the sun does not set that day,
the new moon counts as before it. The month shown is the one under way, or the next once its
last fast has passed. The tests hold 2026's published dates: Tucson fasted 18 February to 18
March, New York to 19 March, and Tokyo began on 19 February.

A city chosen in the dialog is a suggestion's place id or the words typed, geocoded on the
server (`geocode`, with a Maps key that never reaches the browser), its time zone found by
`geo-tz` from boundaries on disk. Words that match no city say so; a lookup the service failed
or refused says that instead. Lookups are limited per process: six a caller a minute and sixty
in all, suggestions thirty and three hundred; the provider's request quotas cap spend across
replicas. A caller is keyed as the ai service keys one
(`packages/db/supabase/functions/_shared/contract/caller.ts`).

The page draws only once the time is known in the browser, so the server and the first paint
never disagree; a guest's view also waits for the browser's copy of their city. The clock ticks
each second and the day is worked out again each minute.

The endpoint takes coordinates, a time zone, a date between 2000 and 2100 and one to 31 days as
JSON in the body (never in an address, which logs keep), capped at 2048 bytes, and answers UTC
instants with `no-store`.

## What it stores

`practice_places`: user_id, label, latitude, longitude, time_zone, updated_at. One city per
account, the owner's alone: a policy lets them read their own row, and `set_practice_place` and
`remove_practice_place` (security definer) are the only writes. Staff read no one's. Runtime
data, never copied by `pnpm db sync`.

A reader without an account keeps their city under `ws.practices.city` in localStorage. The first
signed-in visit moves it to an account that has none, and clears it either way, so a shared
computer keeps no trace. No location history is kept. The device's location is asked for only
from Use my location, as one coarse fix; following it keeps when it was last taken under
`ws.practices.follows` and when a look was last made under `ws.practices.followChecked`, in this
browser alone.

The prayer direction's method, once picked, is kept in the browser under `ws.qibla.method`, the
key the app keeps it by, and not on the account: `preferences` accepts only `notify.*`,
`email.*`, `practice.midpoint` and `history.paused`.

## What it touches

Auth and the Profile overview, the geocoder (`apps/web/lib/geocode.ts`), the site map's Practices
group, the privacy policy, the communities' chooser and the web deployment's watch paths.

## Decisions

- 2026-12-15: At the owner's request, the app's How to pray card is the site's: its name as a
  heading, its line and the leading action. It had been set as a module, a small capital head
  with a chevron and no button, so the two did not read as the same thing.
- 2026-12-12: Opening Practices looks where the phone or browser is whenever the last look was,
  as opening a screen checks the offline packs (`Packs.engaged`): someone who opened it in a new
  city could be shown the old one, where the app coming to the front had just taken the five
  minutes' look. The app's own look as it comes to the front stays at most every five minutes,
  counted from the last look that found the phone.
- 2026-12-11: The Android app has Practices, built as the iOS app's room on adhan-java with the
  same parameters, and held to the site's references and first fasts in `PracticesTest.kt`. How
  to pray, the prayers' notifications and the widget's tip are not on Android yet
  (`docs/Features/android-app.md`).
- 2026-12-08: How to pray opens on its contents, every step under its part, on the site and in
  the app, so a step is one press away and the whole prayer is seen first. The app's guide was
  redone as the system sets such a thing: a grouped list, a step pushed on the sheet's stack,
  no progress strip and no tile behind a picture. The site keeps its progress above a step,
  without the check that clipped a part's name on a phone. The foot's Back is Previous on both.
