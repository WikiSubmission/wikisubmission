import assert from "node:assert/strict";
import { test } from "node:test";
import {
  byRepeat,
  bySoonest,
  clock,
  countryName,
  fallsOn,
  gatheringGroups,
  gatheringName,
  instantAt,
  isoAt,
  listed,
  meetsAll,
  nextGathering,
  offsetAt,
  type Schedule,
  scheduleWords,
  times,
  untilWords,
} from "./time.ts";

test("a database time reads in twelve hours", () => {
  assert.equal(clock("13:00:00"), "1 PM");
  assert.equal(clock("00:30:00"), "12:30 AM");
  assert.equal(clock("12:00:00"), "12 PM");
  assert.equal(clock(null), "");
});

const prayer = (starts: string, ends: string | null = null) => ({
  name: "Friday prayer",
  kind: "friday_prayer",
  repeat: "weekly",
  weekday: 5,
  on_date: null,
  nth: null,
  from_date: null,
  starts_at: starts,
  ends_at: ends,
});

const today = "2026-11-12";

test("a schedule says when it falls, by its repeat", () => {
  const s = { repeat: "weekly", weekday: 5, on_date: null, nth: null, from_date: null };
  assert.equal(scheduleWords(s, today), "Every Friday");
  assert.equal(
    scheduleWords({ ...s, repeat: "once", weekday: 6, on_date: "2026-12-05" }, today),
    "Saturday, December 5",
  );
  assert.equal(
    scheduleWords({ ...s, repeat: "once", weekday: 6, on_date: "2027-01-09" }, today),
    "Saturday, January 9, 2027",
  );
  assert.equal(
    scheduleWords({ ...s, repeat: "fortnightly", weekday: 2, from_date: "2026-11-03" }, today),
    "Every other Tuesday",
  );
  assert.equal(
    scheduleWords({ ...s, repeat: "fortnightly", weekday: 2, from_date: "2026-11-17" }, today),
    "Every other Tuesday from November 17",
  );
  assert.equal(
    scheduleWords({ ...s, repeat: "monthly", weekday: 6, nth: 1 }, today),
    "First Saturday of the month",
  );
  assert.equal(
    scheduleWords({ ...s, repeat: "monthly", weekday: 0, nth: -1 }, today),
    "Last Sunday of the month",
  );
  assert.equal(
    scheduleWords({ ...s, from_date: "2027-01-01" }, today),
    "Every Friday from January 1, 2027",
  );
});

test("times are said on the community's clock, with an end where there is one", () => {
  assert.equal(times(prayer("13:00:00")), "1 PM");
  assert.equal(times(prayer("13:00:00", "15:00:00")), "1 PM to 3 PM");
});

test("a gathering is called by its name, else by its kind", () => {
  assert.equal(
    gatheringName({ name: "Study circle", kind: "gathering", weekday: 0 }, "x"),
    "Study circle",
  );
  assert.equal(
    gatheringName({ name: "", kind: "gathering", weekday: 0 }, "Gathering"),
    "Sunday gathering",
  );
  assert.equal(gatheringName({ name: "", kind: "event", weekday: 2 }, "Open house"), "Open house");
});

test("gatherings with one name that fall the same way are one group, in the order they come", () => {
  const noon = prayer("12:00:00");
  const one = prayer("13:00:00", "14:00:00");
  const sunday = { ...prayer("10:00:00"), name: "Study circle", weekday: 0, kind: "gathering" };
  const open = { ...prayer("18:00:00"), name: "Open house", repeat: "once", on_date: "2026-12-05" };
  const monthly = { ...prayer("18:00:00"), name: "Friday prayer", repeat: "monthly", nth: 1 };
  assert.deepEqual(gatheringGroups([noon, sunday, one, open, monthly]), [
    [noon, one],
    [sunday],
    [open],
    [monthly],
  ]);
  assert.equal(listed(["noon", "one", "three"]), "noon, one and three");
});

test("gatherings are set weekly first, then every other week, monthly, and single dates", () => {
  const order = ["once", "monthly", "weekly", "fortnightly", "weekly"].map((repeat, i) => ({
    repeat,
    i,
  }));
  assert.deepEqual(
    [...order].sort(byRepeat).map((g) => g.i),
    [2, 4, 3, 1, 0],
  );
});

test("a tile says the first repeating gathering, with every start where others fall alike", () => {
  assert.equal(
    meetsAll([prayer("12:00:00"), prayer("13:00:00")], today),
    "Every Friday, 12 PM and 1 PM",
  );
  assert.equal(meetsAll([prayer("13:00:00", "15:00:00")], today), "Every Friday, 1 PM to 3 PM");
  assert.equal(
    meetsAll([prayer("13:00:00"), { ...prayer("10:00:00"), weekday: 0 }], today),
    "Every Friday, 1 PM",
  );
  assert.equal(
    meetsAll([{ ...prayer("18:00:00"), repeat: "monthly", weekday: 6, nth: 1 }], today),
    "First Saturday of the month, 6 PM",
  );
  assert.equal(meetsAll([{ ...prayer("18:00:00"), repeat: "once", on_date: "2026-12-05" }]), "");
});

test("a zone's offset follows its changes of clocks", () => {
  assert.equal(offsetAt(new Date("2026-07-03T12:00:00Z"), "America/Denver"), -360);
  assert.equal(offsetAt(new Date("2026-12-03T12:00:00Z"), "America/Denver"), -420);
  assert.equal(offsetAt(new Date("2026-07-03T12:00:00Z"), "Asia/Kolkata"), 330);
  assert.equal(offsetAt(new Date("2026-07-03T12:00:00Z"), "UTC"), 0);
});

test("a wall clock in a zone reads as its instant, across a change of clocks", () => {
  const iso = (date: string, time: string, zone: string) =>
    instantAt(date, time, zone).toISOString();
  assert.equal(iso("2026-10-30", "13:00:00", "America/Phoenix"), "2026-10-30T20:00:00.000Z");
  assert.equal(iso("2026-10-30", "13:00:00", "America/Denver"), "2026-10-30T19:00:00.000Z");
  assert.equal(iso("2026-11-06", "13:00:00", "America/Denver"), "2026-11-06T20:00:00.000Z");
  assert.equal(iso("2026-10-30", "13:00:00", "Asia/Dubai"), "2026-10-30T09:00:00.000Z");
  // 2:30 AM never comes on March 8, 2026 in Denver; it reads as 3:30 AM.
  assert.equal(iso("2026-03-08", "02:30:00", "America/Denver"), "2026-03-08T09:30:00.000Z");
  // 1:30 AM comes twice on November 1, 2026; the first, on summer time.
  assert.equal(iso("2026-11-01", "01:30:00", "America/Denver"), "2026-11-01T07:30:00.000Z");
});

test("an instant reads on a zone's clock with its offset, for structured data", () => {
  assert.equal(
    isoAt(new Date("2026-10-30T20:00:00Z"), "America/Phoenix"),
    "2026-10-30T13:00:00-07:00",
  );
  assert.equal(
    isoAt(new Date("2026-10-30T07:30:00Z"), "Asia/Kolkata"),
    "2026-10-30T13:00:00+05:30",
  );
  assert.equal(isoAt(new Date("2026-10-30T13:00:00Z"), "UTC"), "2026-10-30T13:00:00+00:00");
});

const friday = { ...prayer("13:00:00", "15:00:00") };

test("the next gathering is today's while it is under way, else the next to start", () => {
  const zone = "America/Phoenix";
  const next = (now: string, g = friday, z = zone) => {
    const n = nextGathering(g, z, new Date(now));
    assert.ok(n);
    return n;
  };
  // Saturday, October 24, 2026, 10:00 AM in Phoenix.
  assert.equal(next("2026-10-24T17:00:00Z").date, "2026-10-30");
  assert.equal(next("2026-10-24T17:00:00Z").starts.toISOString(), "2026-10-30T20:00:00.000Z");
  assert.equal(next("2026-10-24T17:00:00Z").ends?.toISOString(), "2026-10-30T22:00:00.000Z");
  // Friday at noon, at 2:00 PM while it meets, and at 4:00 PM once it has ended.
  assert.equal(next("2026-10-30T19:00:00Z").date, "2026-10-30");
  assert.equal(next("2026-10-30T21:00:00Z").date, "2026-10-30");
  assert.equal(next("2026-10-30T23:00:00Z").date, "2026-11-06");
  // Without an end, it is past once it has started.
  const open = { ...friday, ends_at: null };
  assert.equal(next("2026-10-30T21:00:00Z", open).date, "2026-11-06");
  assert.equal(next("2026-10-30T21:00:00Z", open).ends, null);
  // The day is the community's: Thursday evening in Phoenix is already Friday in Dubai.
  assert.equal(next("2026-10-30T01:00:00Z", friday, "Asia/Dubai").date, "2026-10-30");
});

test("a repeat falls on its own days", () => {
  const weekly: Schedule = {
    repeat: "weekly",
    weekday: 2,
    on_date: null,
    nth: null,
    from_date: null,
  };
  const fortnightly = { ...weekly, repeat: "fortnightly", from_date: "2026-11-03" };
  assert.equal(fallsOn(weekly, "2026-11-10"), true);
  assert.equal(fallsOn(weekly, "2026-11-11"), false);
  assert.equal(fallsOn(fortnightly, "2026-11-03"), true);
  assert.equal(fallsOn(fortnightly, "2026-11-10"), false);
  assert.equal(fallsOn(fortnightly, "2026-11-17"), true);
  assert.equal(fallsOn(fortnightly, "2026-10-20"), false);
  // The first Saturday of December 2026 is the 5th; the last Sunday of November the 29th.
  const first = { ...weekly, repeat: "monthly", weekday: 6, nth: 1 };
  assert.equal(fallsOn(first, "2026-12-05"), true);
  assert.equal(fallsOn(first, "2026-12-12"), false);
  const last = { ...weekly, repeat: "monthly", weekday: 0, nth: -1 };
  assert.equal(fallsOn(last, "2026-11-29"), true);
  assert.equal(fallsOn(last, "2026-11-22"), false);
  assert.equal(fallsOn({ ...weekly, repeat: "once", on_date: "2026-12-05" }, "2026-12-05"), true);
});

test("the next gathering follows every repeat, and a passed date has none", () => {
  const zone = "America/Phoenix";
  // Thursday, November 12, 2026, 10:00 AM in Phoenix.
  const now = new Date("2026-11-12T17:00:00Z");
  const base = { ...prayer("18:00:00"), name: "x" };
  const date = (g: Parameters<typeof nextGathering>[0]) => nextGathering(g, zone, now)?.date;
  assert.equal(
    date({ ...base, repeat: "fortnightly", weekday: 2, from_date: "2026-11-03" }),
    "2026-11-17",
  );
  assert.equal(
    date({ ...base, repeat: "fortnightly", weekday: 2, from_date: "2026-12-01" }),
    "2026-12-01",
  );
  assert.equal(date({ ...base, repeat: "monthly", weekday: 6, nth: 1 }), "2026-12-05");
  assert.equal(date({ ...base, repeat: "monthly", weekday: 0, nth: -1 }), "2026-11-29");
  assert.equal(date({ ...base, repeat: "monthly", weekday: 4, nth: 2 }), "2026-11-12");
  assert.equal(date({ ...base, repeat: "once", weekday: 6, on_date: "2026-12-05" }), "2026-12-05");
  assert.equal(date({ ...base, repeat: "once", weekday: 1, on_date: "2026-11-09" }), undefined);
  // The second Thursday at 9:00 AM has passed this morning; the next is December 10.
  assert.equal(
    date({ ...base, repeat: "monthly", weekday: 4, nth: 2, starts_at: "09:00:00" }),
    "2026-12-10",
  );
});

test("a country code reads as its name", () => {
  assert.equal(countryName("US"), "United States");
  assert.equal(countryName("ae"), "United Arab Emirates");
  assert.equal(countryName(""), "");
});

test("the chip over a gathering says how long until it meets", () => {
  const now = new Date("2026-11-12T12:00:00Z");
  const at = (ms: number) => ({ starts: new Date(now.getTime() + ms) });
  const minute = 60_000;
  assert.equal(untilWords(at(-minute), now, true), "Now");
  assert.equal(untilWords(at(20_000), now, false), "In 1 minute");
  assert.equal(untilWords(at(25 * minute), now, false), "In 25 minutes");
  assert.equal(untilWords(at(59.6 * minute), now, true), "Next in 1 hour");
  assert.equal(untilWords(at(5 * 60 * minute), now, true), "Next in 5 hours");
  assert.equal(untilWords(at(23.7 * 60 * minute), now, true), "Next in 1 day");
  assert.equal(untilWords(at(43 * 60 * minute), now, true), "Next in 2 days");
  assert.equal(untilWords(at(20 * 24 * 60 * minute), now, false), "In 3 weeks");
  assert.equal(untilWords(at(90 * 24 * 60 * minute), now, false), "In 3 months");
});

test("gatherings are set soonest first, whatever order they came in", () => {
  const zone = "America/Phoenix";
  // Wednesday, November 11, 2026, 10:00 AM in Phoenix.
  const now = new Date("2026-11-11T17:00:00Z");
  const sunday = { ...prayer("10:00:00"), name: "Sunday study", weekday: 0 };
  const thursday = { ...prayer("18:00:00"), name: "Thursday class", weekday: 4 };
  const past = { ...prayer("10:00:00"), name: "Retreat", repeat: "once", on_date: "2026-11-01" };
  // A single date over this morning is gone, though its day is not.
  const brunch = {
    ...prayer("08:00:00", "09:00:00"),
    name: "Brunch",
    repeat: "once",
    on_date: "2026-11-11",
    weekday: 3,
  };
  const set = bySoonest([sunday, past, brunch, friday, thursday], zone, now);
  assert.deepEqual(
    set.map((s) => s.group[0]?.name),
    ["Thursday class", "Friday prayer", "Sunday study"],
  );
  assert.equal(set[0]?.next?.date, "2026-11-12");
  // With no clock to count by, the order they came in.
  assert.deepEqual(
    bySoonest([sunday, friday], null, now).map((s) => s.group[0]?.name),
    ["Sunday study", "Friday prayer"],
  );
});
