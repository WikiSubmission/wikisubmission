import { assertEquals, assertExists } from "@std/assert";
import {
  AUDIENCE_PLATFORMS,
  AUDIENCE_ROLES,
  describeAudience,
  notifySettings,
  readAudience,
  templateProblem,
  templateText,
} from "../_shared/contract/index.ts";
import { Constants } from "../_shared/types.gen.ts";
import {
  clock,
  fastingMemo,
  fillCountdown,
  type PlanInput,
  plan,
  planUntil,
  testPayload,
  withinHorizon,
} from "./plan.ts";

const tucson = {
  label: "Tucson",
  latitude: 32.2226,
  longitude: -110.9747,
  timeZone: "America/Phoenix",
};
const newYork = {
  label: "New York",
  latitude: 40.7128,
  longitude: -74.006,
  timeZone: "America/New_York",
};
const defaults = notifySettings(() => undefined);
const input = (patch: Partial<PlanInput>): PlanInput => ({
  settings: defaults,
  place: tucson,
  hour12: true,
  locale: "en-US",
  now: new Date("2026-10-12T07:30:00Z"),
  days: [],
  ...patch,
});

Deno.test("today and tomorrow's prayers, each its lead before, said at the city's time", () => {
  const planned = plan(input({}));
  const keys = planned.map((p) => p.key);
  // 00:30 in Tucson: today's five and tomorrow's five; sunrise is off by default.
  assertEquals(planned.filter((p) => p.stream.startsWith("prayer.")).length, 10);
  assertEquals(keys.includes("prayer.noon:2026-10-12"), true);
  assertEquals(keys.includes("prayer.night:2026-10-13"), true);
  assertEquals(
    keys.some((k) => k.startsWith("sunrise:")),
    false,
  );
  const noon = planned.find((p) => p.key === "prayer.noon:2026-10-12");
  assertExists(noon);
  assertEquals(noon.payload.title, "Noon prayer coming up");
  // The countdown waits for the send; the time is filled as it is planned.
  assertEquals(noon.payload.body, "{countdown} left (12:11 PM)");
  assertEquals(fillCountdown(noon.payload, input({}).now).body, "11h 41m left (12:11 PM)");
  assertEquals(noon.payload.at, "2026-10-12T19:11:00.000Z");
  // Ten minutes before, and kept ten minutes past due.
  assertEquals(noon.due_at, "2026-10-12T19:01:00.000Z");
  assertEquals(Date.parse(noon.expires_at) - Date.parse(noon.due_at), 10 * 60_000);
  assertEquals(noon.payload.path, "/practices/prayer-times");
});

Deno.test("the midpoint, chosen, moves the afternoon reminder and no other", () => {
  const key = "prayer.afternoon:2026-10-12";
  const shadow = plan(input({}));
  const midpoint = plan(
    input({ settings: notifySettings((k) => (k === "practice.midpoint" ? true : undefined)) }),
  );
  const at = (planned: typeof shadow, k: string) => planned.find((p) => p.key === k)?.payload.at;
  assertExists(at(midpoint, key));
  assertEquals(at(midpoint, key) === at(shadow, key), false);
  assertEquals(at(midpoint, "prayer.noon:2026-10-12"), at(shadow, "prayer.noon:2026-10-12"));
  assertEquals(at(midpoint, "prayer.sunset:2026-10-12"), at(shadow, "prayer.sunset:2026-10-12"));
});

Deno.test("a sound chosen goes on every delivery; one the app lacks is the system's", () => {
  const sounded = plan(
    input({ settings: notifySettings((k) => (k === "notify.sound" ? "gentle-daf" : undefined)) }),
  );
  assertEquals(sounded.length > 0, true);
  assertEquals(
    sounded.every((p) => p.payload.sound === "gentle-daf"),
    true,
  );
  const unknown = notifySettings((k) => (k === "notify.sound" ? "foghorn" : undefined));
  assertEquals(unknown.sound, null);
  assertEquals(
    plan(input({ settings: unknown })).some((p) => "sound" in p.payload),
    false,
  );
});

Deno.test("a stream turned off, a lead chosen, and a 24 hour clock are honored", () => {
  const settings = notifySettings((key) =>
    key === "notify.prayer.noon" ? false : key === "notify.prayer.lead" ? 0 : undefined,
  );
  const planned = plan(input({ settings, hour12: false, locale: "en-GB" }));
  assertEquals(
    planned.some((p) => p.stream === "prayer.noon"),
    false,
  );
  const night = planned.find((p) => p.key === "prayer.night:2026-10-12");
  assertExists(night);
  assertEquals(night.payload.body.endsWith("(19:16)"), true);
  assertEquals(clock(night.due_at, tucson.timeZone, "en-US", true), "7:16 PM");
  // On the hour a twelve-hour clock leaves its minutes out; a 24 hour clock keeps them.
  assertEquals(clock("2026-10-12T19:00:00Z", "UTC", "en-US", true), "7 PM");
  assertEquals(clock("2026-10-12T19:00:00Z", "UTC", "en-US", false), "19:00");
});

Deno.test("nothing is planned without a city, or once it has passed", () => {
  assertEquals(plan(input({ place: null })).length, 0);
  const late = plan(input({ now: new Date("2026-10-13T06:00:00Z") }));
  assertEquals(
    late.some((p) => p.key.endsWith(":2026-10-12")),
    false,
  );
});

Deno.test("the month of fasting: its eve, each fast's begin and break, and the Night of Destiny", () => {
  const eve = plan(input({ now: new Date("2026-02-17T12:00:00Z") }));
  const opening = eve.find((p) => p.stream === "fasting.month");
  assertExists(opening);
  assertEquals(opening.key, "fasting.month:2026-02-17");
  assertEquals(opening.payload.title, "Fasting begins at dawn");
  const first = eve.find((p) => p.key === "fasting.begin:2026-02-18");
  assertExists(first);
  assertEquals(first.payload.title, "Day 1 of 29: fast begins at dawn");
  const destiny = plan(input({ now: new Date("2026-03-15T12:00:00Z") })).find(
    (p) => p.stream === "fasting.destiny",
  );
  assertExists(destiny);
  assertEquals(destiny.key, "fasting.destiny:2026-03-15");
  assertEquals(
    plan(input({})).some((p) => p.stream.startsWith("fasting.")),
    false,
  );
});

Deno.test("a day that springs forward plans its prayers by the clock, not by 24 hours", () => {
  const planned = plan(input({ place: newYork, now: new Date("2026-03-07T12:00:00Z") }));
  const noon = (date: string) => planned.find((p) => p.key === `prayer.noon:${date}`);
  const before = noon("2026-03-07");
  const after = noon("2026-03-08");
  assertExists(before);
  assertExists(after);
  // Solar noon keeps its place in the sky; the clock moved an hour.
  assertEquals(before.payload.body.includes("(12:"), true);
  assertEquals(after.payload.body.includes("(1:"), true);
});

Deno.test("a day that falls back plans its prayers by the clock, not by 24 hours", () => {
  // New York leaves daylight saving at 2 AM on November 1, 2026: a 25 hour day.
  const planned = plan(input({ place: newYork, now: new Date("2026-10-31T12:00:00Z") }));
  const noon = (date: string) => planned.find((p) => p.key === `prayer.noon:${date}`);
  const before = noon("2026-10-31");
  const after = noon("2026-11-01");
  assertExists(before);
  assertExists(after);
  assertEquals(before.payload.body.includes("(12:"), true);
  assertEquals(after.payload.body.includes("(11:"), true);
  // Each of the day's five prayers is planned once, on its own date.
  const keys = planned.map((p) => p.key);
  assertEquals(new Set(keys).size, keys.length);
  assertEquals(keys.filter((k) => k.endsWith(":2026-11-01")).length, 5);
});

Deno.test("in a polar day the day's words come at noon", () => {
  const tromso = {
    label: "Tromso",
    latitude: 69.6492,
    longitude: 18.9553,
    timeZone: "Europe/Oslo",
  };
  const settings = notifySettings((key) => (key.startsWith("notify.day.") ? true : undefined));
  const days = ["2026-06-21", "2026-06-22"].map((date) => ({
    date,
    theme: "Light",
    verseKey: "24:35",
    verseText: "God is the light of the heavens and the earth.",
  }));
  const planned = plan(
    input({ place: tromso, settings, days, now: new Date("2026-06-21T00:00:00Z") }),
  );
  const verse = planned.find((p) => p.key === "day.verse:2026-06-21");
  assertExists(verse);
  // Solar noon in Tromso, 12:47 on its clock.
  assertEquals(verse.due_at, "2026-06-21T10:47:00.000Z");
});

Deno.test("a pass works out each place's month of fasting once a day", () => {
  const memo = fastingMemo();
  const now = new Date("2026-03-01T12:00:00Z");
  const month = memo(tucson, now);
  assertExists(month);
  // The same object, not worked out again, later the same day in Tucson.
  assertEquals(memo(tucson, new Date("2026-03-01T20:00:00Z")) === month, true);
  assertEquals(memo(newYork, now) === month, false);
  assertEquals(memo(tucson, new Date("2026-03-02T12:00:00Z")) === month, false);
  // A plan made with it is the plan made without.
  const settings = notifySettings(() => undefined);
  assertEquals(plan(input({ settings, now, fasting: memo })), plan(input({ settings, now })));
});

Deno.test("the day's verse comes after dawn when it is written, and opens the day", () => {
  const settings = notifySettings((key) => (key.startsWith("notify.day.") ? true : undefined));
  const days = [
    {
      date: "2026-10-12",
      theme: "Patience",
      verseKey: "2:153",
      verseText: "O you who believe.",
    },
  ];
  const planned = plan(input({ settings, days, now: new Date("2026-10-12T07:30:00Z") }));
  const verse = planned.find((p) => p.stream === "day.verse");
  assertExists(verse);
  assertEquals(verse.payload.title, "Patience");
  assertEquals(verse.payload.body, "[2:153] O you who believe.");
  assertEquals(verse.payload.path, "/quran/daily");
  // The verse is the day's one reminder: nothing else of the day's words is planned.
  assertEquals(
    planned.filter((p) => p.stream.startsWith("day.")).map((p) => p.stream),
    ["day.verse"],
  );
});

Deno.test("a test reads as the stream's next delivery, even one not turned on or far off", () => {
  const off = notifySettings((key) => (key === "notify.sunrise" ? false : undefined));
  const sunrise = testPayload("sunrise", input({ settings: off }));
  assertExists(sunrise);
  assertEquals(sunrise.test, true);
  assertEquals(sunrise.title, "Sunrise coming up");
  const destiny = testPayload("fasting.destiny", input({}));
  assertExists(destiny);
  assertEquals(destiny.title, "Night of Destiny begins at sunset");
  assertEquals(testPayload("prayer.noon", input({ place: null })), null);
});

Deno.test("the plan reaches past the end of tomorrow on the city's clock", () => {
  const now = new Date("2026-10-12T07:30:00Z");
  const until = planUntil(tucson, now);
  const last = plan(input({ now })).at(-1);
  assertExists(last);
  assertEquals(Date.parse(last.due_at) <= until.getTime(), true);
});

Deno.test("the master switch stops everything, and a group's switch keeps the choices inside it", () => {
  const off = notifySettings((key) => (key === "notify.all" ? false : undefined));
  assertEquals(plan(input({ settings: off })).length, 0);
  const prayersOff = notifySettings((key) =>
    key === "notify.prayer" ? false : key === "notify.prayer.noon" ? false : undefined,
  );
  assertEquals(prayersOff.streams["prayer.dawn"], false);
  assertEquals(
    plan(input({ settings: prayersOff })).some((p) => p.stream.startsWith("prayer.")),
    false,
  );
  // Back on, noon stays as it was chosen inside the group.
  const prayersOn = notifySettings((key) => (key === "notify.prayer.noon" ? false : undefined));
  assertEquals(prayersOn.streams["prayer.dawn"], true);
  assertEquals(prayersOn.streams["prayer.noon"], false);
  assertEquals(prayersOn.streams["day.verse"], true);
});

Deno.test("a test of a kind sends whichever of it comes next, led by how long until it", () => {
  // 00:30 in Tucson: the next prayer is dawn, not sunrise, and its time is its own, not the lead's.
  const planned = testPayload("prayer", input({}));
  assertExists(planned);
  const prayer = fillCountdown(planned, input({}).now);
  assertEquals(prayer.title, "Dawn prayer coming up");
  assertEquals(prayer.body, "4h 34m left (5:04 AM)");
  assertEquals(prayer.test, true);
  // The month of fasting is months away: found from its eve, and said in days.
  const fasting = testPayload("fasting", input({}));
  assertExists(fasting);
  const fast = fillCountdown(fasting, input({}).now);
  assertEquals(/^\d+ days left \(\d+:\d\d [AP]M\)$/.test(fast.body), true);
});

Deno.test("a countdown is written as it is sent, and the If due once it is due", () => {
  const now = new Date("2026-10-12T19:01:00Z");
  const payload = {
    stream: "prayer.noon",
    key: "k",
    path: null,
    title: "Noon",
    body: "{countdown} left (12:11 PM)",
  };
  assertEquals(
    fillCountdown({ ...payload, at: "2026-10-12T19:11:00Z" }, now).body,
    "10m left (12:11 PM)",
  );
  // Once due, the If due is the body, and it is not sent along.
  const due = fillCountdown({ ...payload, at: "2026-10-12T19:01:10Z", due: "Now (12:11 PM)" }, now);
  assertEquals(due.body, "Now (12:11 PM)");
  assertEquals("due" in due, false);
  // Without an event, nothing is filled.
  assertEquals(fillCountdown(payload, now).body, "{countdown} left (12:11 PM)");
});

const phoenixNoon = (now: string, patch: Partial<PlanInput> = {}) => {
  const lead = notifySettings((k) => (k === "notify.prayer.lead" ? 0 : undefined));
  const planned = plan(input({ now: new Date(now), settings: lead, ...patch }));
  return (key: string) => {
    const found = planned.find((p) => p.key === key);
    assertExists(found);
    // Sent at the event itself, which is when a lead of none sends it.
    return fillCountdown(found.payload, new Date(found.due_at));
  };
};

Deno.test("at the prayer's own time it begins; ahead of it, it is coming up", () => {
  const now = "2026-10-12T07:30:00Z";
  const sent = phoenixNoon(now)("prayer.noon:2026-10-12");
  assertEquals(sent.title, "Noon prayer begins");
  assertEquals(sent.body, "Now (12:11 PM)");
  assertEquals("dueTitle" in sent, false);
  const ahead = plan(input({})).find((p) => p.key === "prayer.noon:2026-10-12");
  assertExists(ahead);
  const early = fillCountdown(ahead.payload, new Date(ahead.due_at));
  assertEquals(early.title, "Noon prayer coming up");
  assertEquals(early.body, "10m left (12:11 PM)");
  assertEquals("dueTitle" in early, false);
});

Deno.test("Friday's noon prayer is greeted, no other day and no other prayer", () => {
  // Thursday in Tucson: today and tomorrow, Friday the 16th, are planned.
  const sent = phoenixNoon("2026-10-15T07:30:00Z");
  assertEquals(sent("prayer.noon:2026-10-16").title, "Happy Friday! Noon prayer begins");
  assertEquals(sent("prayer.noon:2026-10-15").title, "Noon prayer begins");
  assertEquals(sent("prayer.afternoon:2026-10-16").title, "Afternoon prayer begins");
  assertEquals(sent("prayer.dawn:2026-10-16").title, "Dawn prayer begins");
  const ahead = plan(input({ now: new Date("2026-10-16T07:30:00Z") }));
  assertEquals(
    ahead.find((p) => p.key === "prayer.noon:2026-10-16")?.payload.title,
    "Happy Friday! Noon prayer coming up",
  );
});

Deno.test("Friday is the city's, when the server's clock says another day", () => {
  const kiritimati = {
    label: "Kiritimati",
    latitude: 1.87,
    longitude: -157.4,
    timeZone: "Pacific/Kiritimati",
  };
  // Thursday 22:30 UTC is already Friday noon there (UTC+14).
  const east = phoenixNoon("2026-10-15T11:00:00Z", { place: kiritimati });
  assertEquals(east("prayer.noon:2026-10-16").title, "Happy Friday! Noon prayer begins");
  // Just past Friday midnight in UTC, a Tucson device is still on Thursday.
  const west = phoenixNoon("2026-10-16T00:30:00Z");
  assertEquals(west("prayer.noon:2026-10-16").title, "Happy Friday! Noon prayer begins");
  assertEquals(
    plan(input({ now: new Date("2026-10-16T00:30:00Z") })).some(
      (p) => p.key === "prayer.noon:2026-10-15",
    ),
    false,
  );
});

Deno.test("an admin's title if due and Friday greeting replace the defaults", () => {
  const templates = {
    "prayer.noon": { due_title: "Noon is here", friday_greeting: "Blessed Friday." },
  };
  const sent = phoenixNoon("2026-10-15T07:30:00Z", { templates });
  assertEquals(sent("prayer.noon:2026-10-16").title, "Blessed Friday. Noon is here");
  assertEquals(sent("prayer.noon:2026-10-15").title, "Noon is here");
  assertEquals(templateProblem("prayer.noon", "friday_greeting", "Happy Friday!"), null);
  assertEquals(
    templateProblem("prayer.dawn", "friday_greeting", "Hello"),
    "This notification has no such part.",
  );
  assertEquals(
    templateProblem("prayer.noon", "due_title", "{countdown}"),
    "{countdown} is not a field here. This one may name {time}.",
  );
});

Deno.test("an admin's title and body replace the defaults, and an empty one leaves the default", () => {
  const templates = {
    "prayer.noon": { title: "Noon soon", body: "At {time}, {countdown}" },
    "prayer.night": { title: "  ", body: null },
  };
  const planned = plan(input({ templates }));
  const noon = planned.find((p) => p.key === "prayer.noon:2026-10-12");
  assertExists(noon);
  assertEquals(noon.payload.title, "Noon soon");
  assertEquals(noon.payload.body, "At 12:11 PM, {countdown}");
  assertEquals(
    planned.find((p) => p.key === "prayer.night:2026-10-12")?.payload.title,
    "Night prayer coming up",
  );
});

Deno.test("a title or body names only its stream's fields, and fills them", () => {
  assertEquals(templateProblem("fasting.begin", "title", "Fast {day} of {days}"), null);
  assertEquals(templateProblem("prayer.dawn", "body", "{countdown}, {time}"), null);
  assertEquals(
    templateProblem("prayer.dawn", "title", "Dawn on day {day}"),
    "{day} is not a field here. This one may name {countdown}, {time}.",
  );
  assertEquals(templateProblem("day.verse", "body", "{theme}: {verse}"), null);
  assertEquals(templateProblem("day.reminder", "body", "{verse}"), "No such notification.");
  assertEquals(
    templateText("fasting.begin", "title", {}, { day: 3, days: 30 }),
    "Day 3 of 30: fast begins at dawn",
  );
});

Deno.test("an announcement reaches a device with Announcements on, with or without a city, while fresh", () => {
  const now = new Date("2026-10-12T07:30:00Z");
  const news = {
    id: "a1",
    title: "The app is out",
    body: "Find it on the App Store.",
    action_href: "/apps",
    action_label: "Get the app",
    audience: {},
    published_at: "2026-10-12T07:29:00Z",
  };
  const stale = { ...news, id: "a0", published_at: "2026-10-11T07:29:00Z" };
  const guest = plan(input({ place: null, now, announcements: [news, stale] }));
  assertEquals(
    guest.map((p) => p.key),
    ["announcements:a1"],
  );
  assertEquals(guest[0].due_at, "2026-10-12T07:29:00.000Z");
  assertEquals(guest[0].payload.title, "The app is out");
  assertEquals(guest[0].payload.path, "/apps");
  assertEquals(guest[0].payload.action, "Get the app");
  const placed = plan(input({ now, announcements: [news] }));
  assertEquals(placed.filter((p) => p.stream === "announcements").length, 1);
  // Updates off: nothing, wherever the device is.
  const off = notifySettings((key) => (key === "notify.announcements" ? false : undefined));
  assertEquals(plan(input({ place: null, now, settings: off, announcements: [news] })), []);
});

Deno.test("a message reaches its owner's devices alone, with its stream on, while fresh", () => {
  const now = new Date("2026-10-12T07:30:00Z");
  const note = {
    id: "m1",
    user_id: "u1",
    stream: "account",
    title: "You can edit Tucson",
    body: "Welcome",
    path: "/communities/tucson",
    created_at: "2026-10-12T07:29:00Z",
  };
  const stale = { ...note, id: "m0", created_at: "2026-10-10T07:29:00Z" };
  const theirs = { user: "u1", member: true, role: "member", kind: "apns" as const };
  const mine = plan(input({ place: null, now, messages: [note, stale], reader: theirs }));
  assertEquals(
    mine.map((p) => [p.key, p.payload.title, p.payload.path]),
    [["account:m1", "You can edit Tucson", "/communities/tucson"]],
  );
  // Someone else's device, and a guest's, take none of it.
  const other = { ...theirs, user: "u2" };
  assertEquals(plan(input({ place: null, now, messages: [note], reader: other })), []);
  const guest = { user: null, member: false, role: null, kind: "web" as const };
  assertEquals(plan(input({ place: null, now, messages: [note], reader: guest })), []);
  // A device that became theirs after the message was written (signing in again) takes none.
  const later = { ...theirs, since: "2026-10-12T07:29:30Z" };
  assertEquals(plan(input({ place: null, now, messages: [note], reader: later })), []);
  const earlier = { ...theirs, since: "2026-10-12T07:00:00Z" };
  assertEquals(plan(input({ place: null, now, messages: [note], reader: earlier })).length, 1);
  // Contributions off: nothing.
  const off = notifySettings((key) => (key === "notify.account" ? false : undefined));
  assertEquals(
    plan(input({ place: null, now, settings: off, messages: [note], reader: theirs })),
    [],
  );
});

Deno.test("an announcement's audience narrows who takes it", () => {
  const now = new Date("2026-10-12T07:30:00Z");
  const base = {
    id: "a2",
    title: "T",
    body: "B",
    action_href: null,
    action_label: null,
    published_at: "2026-10-12T07:29:00Z",
  };
  const take = (audience: object, patch: Partial<PlanInput>) =>
    plan(input({ now, announcements: [{ ...base, audience }], ...patch })).some(
      (p) => p.key === "announcements:a2",
    );
  const member = { member: true, role: "developer", kind: "web" as const };
  const guest = { member: false, role: null, kind: "apns" as const };
  assertEquals(take({ who: "members" }, { reader: member }), true);
  assertEquals(take({ who: "members" }, { reader: guest }), false);
  assertEquals(take({ who: "guests" }, { reader: guest }), true);
  assertEquals(take({ who: "members", role: "admin" }, { reader: member }), false);
  assertEquals(take({ who: "members", role: "contributor" }, { reader: member }), true);
  assertEquals(take({ platforms: ["ios"] }, { reader: guest }), true);
  assertEquals(take({ platforms: ["ios"] }, { reader: member }), false);
  // Tucson is in the Americas; a device with no city is in no region.
  assertEquals(take({ regions: ["americas"] }, { reader: member }), true);
  assertEquals(take({ regions: ["europe"] }, { reader: member }), false);
  assertEquals(take({ regions: ["americas"] }, { reader: member, place: null }), false);
  // Versions narrow the iPhone app alone, by what the device reported; "before 4.6" is up to 4.5.
  const before = { platforms: ["ios"], versions: { max: "4.5" } };
  const at = (version: string | null) => ({ reader: { ...guest, version } });
  assertEquals(take(before, at("4.5 (2998)")), true);
  assertEquals(take(before, at("4.5.3")), true);
  assertEquals(take(before, at("4.1")), true);
  assertEquals(take(before, at("4.6 (3001)")), false);
  assertEquals(take(before, at(null)), false);
  assertEquals(take({ versions: { min: "4.2", max: "4.4" } }, at("4.3")), true);
  assertEquals(take({ versions: { min: "4.2", max: "4.4" } }, at("4.1")), false);
  assertEquals(take({ versions: { max: "4.5" } }, { reader: member }), true);
});

Deno.test("an announcement to people by name reaches them alone, the filters narrowing them", () => {
  const now = new Date("2026-10-12T07:30:00Z");
  const base = {
    id: "a3",
    title: "T",
    body: "B",
    action_href: null,
    action_label: null,
    published_at: "2026-10-12T07:29:00Z",
  };
  const take = (audience: object, patch: Partial<PlanInput>) =>
    plan(input({ now, announcements: [{ ...base, audience }], ...patch })).some(
      (p) => p.key === "announcements:a3",
    );
  const chosen = "00000000-0000-4000-8000-0000000000a1";
  const other = "00000000-0000-4000-8000-0000000000a2";
  const theirs = { user: chosen, member: true, role: "member", kind: "apns" as const };
  const someoneElse = { user: other, member: true, role: "admin", kind: "apns" as const };
  const guest = { user: null, member: false, role: null, kind: "apns" as const };
  assertEquals(take({ people: [chosen] }, { reader: theirs }), true);
  assertEquals(take({ people: [chosen] }, { reader: someoneElse }), false);
  assertEquals(take({ people: [chosen] }, { reader: guest }), false);
  // A filter still narrows the people chosen: theirs is an iPhone, and a member only.
  assertEquals(take({ people: [chosen], platforms: ["web"] }, { reader: theirs }), false);
  assertEquals(
    take({ people: [chosen], who: "members", role: "admin" }, { reader: theirs }),
    false,
  );
});

Deno.test("an audience by name is read as account ids, never with guests", () => {
  const id = "00000000-0000-4000-8000-0000000000a1";
  assertEquals(readAudience({ people: [id, id] }), { audience: { people: [id] } });
  assertEquals(readAudience({ people: ["not an id"] }), { problem: "No such person." });
  assertEquals(readAudience({ people: [id], who: "guests" }), {
    problem: "People chosen by name are members, never guests.",
  });
  assertEquals(describeAudience({ people: [id] }), "1 person by name");
  assertEquals(describeAudience({ people: [id] }, ["Sarim"]), "Sarim");
  assertEquals(describeAudience({ people: [id, id] }, ["Sarim", "Amal"]), "Sarim and Amal");
  assertEquals(
    describeAudience({ people: [id, id, id, id], platforms: ["ios"] }, ["A", "B", "C", "D"]),
    `A, B and 2 more, ${AUDIENCE_PLATFORMS.ios}`,
  );
});

Deno.test("the audience's roles are the database's, in rank order", () => {
  assertEquals([...AUDIENCE_ROLES], [...Constants.public.Enums.app_role]);
});

Deno.test("only the next hour of a plan is written down", () => {
  const now = new Date("2026-10-12T12:00:00Z");
  const at = (minutes: number) => ({
    stream: "prayer.noon",
    key: `k${minutes}`,
    due_at: new Date(now.getTime() + minutes * 60_000).toISOString(),
    expires_at: now.toISOString(),
    payload: { stream: "prayer.noon", key: `k${minutes}`, title: "", body: "", path: "/" },
  });
  const kept = withinHorizon([at(-1), at(30), at(59), at(60), at(600)], now);
  assertEquals(
    kept.map((p) => p.key),
    ["k-1", "k30", "k59"],
  );
});
