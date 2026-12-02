import assert from "node:assert/strict";
import { test } from "node:test";
import {
  byWhen,
  continuing,
  finished,
  GUEST_VISITS,
  grow,
  isReadingRef,
  keepSearch,
  keepVisit,
  MERGE_MS,
  noteVisit,
  parseGuestHistory,
  type SearchEntry,
  sameSearch,
  spent,
  type Visit,
  verseRange,
} from "./index.ts";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const visit = (n: number, last: string, extra: Partial<Visit> = {}): Visit => ({
  id: id(n),
  kind: "chapter",
  ref: "2",
  started_at: last,
  last_at: last,
  seconds: 30,
  progress: null,
  reached: null,
  began: null,
  listened: false,
  ...extra,
});

test("a look grows the visit within the window, else begins one with no time", () => {
  const now = Date.parse("2026-11-04T12:00:00Z");
  const was = visit(1, "2026-11-04T11:50:00Z", { kind: "verse", ref: "2:255", seconds: 40 });
  const grown = noteVisit([was], { kind: "verse", ref: "2:255" }, now, id(9));
  assert.equal(grown.id, id(1));
  assert.equal(grown.seconds, 40);
  assert.equal(grown.last_at, "2026-11-04T12:00:00.000Z");
  const fresh = noteVisit([was], { kind: "verse", ref: "2:255" }, now + MERGE_MS, id(9));
  assert.equal(fresh.id, id(9));
  assert.equal(fresh.seconds, 0);
  const other = noteVisit([was], { kind: "verse", ref: "2:256" }, now, id(9));
  assert.equal(other.id, id(9));
});

test("a reference holds to the table's rule, the introduction its own", () => {
  assert.equal(isReadingRef("introduction", "introduction"), true);
  assert.equal(isReadingRef("introduction", "1"), false);
  assert.equal(isReadingRef("chapter", "114"), true);
  assert.equal(isReadingRef("chapter", "115"), false);
  assert.equal(isReadingRef("verse", "2:255"), true);
});

test("a return within the window grows the latest visit of it, past it begins anew", () => {
  const now = Date.parse("2026-11-04T12:00:00Z");
  const recent = visit(1, new Date(now - MERGE_MS + 1000).toISOString());
  const older = visit(2, new Date(now - 2 * MERGE_MS).toISOString());
  const other = visit(3, new Date(now - 1000).toISOString(), { ref: "3" });
  assert.equal(continuing([older, recent, other], { kind: "chapter", ref: "2" }, now)?.id, id(1));
  assert.equal(continuing([older], { kind: "chapter", ref: "2" }, now), undefined);
});

test("a visit only grows, its reach following the furthest progress", () => {
  const was = visit(1, "2026-11-04T12:00:00Z", { seconds: 300, progress: 0.4, reached: "114" });
  const late = visit(1, "2026-11-04T11:00:00Z", {
    seconds: 40,
    progress: 0.1,
    reached: "29",
    listened: true,
  });
  const grown = grow(was, late);
  assert.equal(grown.seconds, 300);
  assert.equal(grown.progress, 0.4);
  assert.equal(grown.reached, "114");
  assert.equal(grown.last_at, "2026-11-04T12:00:00Z");
  assert.equal(grown.listened, true);
  const further = grow(was, visit(1, "2026-11-04T12:05:00Z", { progress: 0.6, reached: "170" }));
  assert.equal(further.reached, "170");
  assert.equal(further.last_at, "2026-11-04T12:05:00Z");
  assert.deepEqual(
    keepVisit([visit(2, "2026-11-04T13:00:00Z"), was], late).map((v) => v.id),
    [id(2), id(1)],
  );
});

test("the same words again within two minutes are the same search", () => {
  const now = Date.parse("2026-11-04T12:00:00Z");
  const s: SearchEntry = {
    id: id(1),
    query: "Mercy",
    scope: "",
    searched_at: new Date(now - 60_000).toISOString(),
    opened: null,
  };
  assert.equal(sameSearch([s], " mercy ", "", now)?.id, id(1));
  assert.equal(sameSearch([s], "mercy", "quran", now), undefined);
  assert.equal(sameSearch([s], "mercy", "", now + 120_000), undefined);
  assert.equal(
    keepSearch([s], { ...s, opened: "/quran/7?verse=156" })[0]?.opened,
    "/quran/7?verse=156",
  );
  assert.equal(keepSearch([{ ...s, opened: "/a" }], s)[0]?.opened, "/a");
});

test("a list falls in groups by when, the latest first", () => {
  const now = new Date(2026, 10, 4, 15).getTime();
  const day = 86_400_000;
  const items = [
    new Date(2026, 10, 4, 9),
    new Date(2026, 10, 3, 22),
    new Date(now - 3 * day),
    new Date(now - 20 * day),
    new Date(2026, 6, 1),
    new Date(2025, 11, 25),
  ].map((d) => d.toISOString());
  assert.deepEqual(
    byWhen(items, (x) => x, now).map((g) => [g.title, g.items.length]),
    [
      ["Today", 1],
      ["Yesterday", 1],
      ["Previous 7 Days", 1],
      ["Previous 30 Days", 1],
      ["July", 1],
      ["December 2025", 1],
    ],
  );
});

test("time spent reads in words", () => {
  assert.equal(spent(25), null);
  assert.equal(spent(720), "12 min");
  assert.equal(spent(3900), "1 hr 5 min");
  assert.equal(spent(7200), "2 hr");
});

test("a guest's history reads back without what the table would refuse, capped", () => {
  const raw = JSON.stringify({
    visits: [
      visit(1, "2026-11-01T00:00:00Z"),
      visit(1, "2026-11-02T00:00:00Z"),
      { ...visit(2, "2026-11-03T00:00:00Z"), kind: "track" },
      { ...visit(3, "2026-11-03T00:00:00Z"), ref: "115" },
      { ...visit(4, "2026-11-03T00:00:00Z"), id: "not-a-uuid" },
      { ...visit(5, "not a date") },
      { ...visit(6, "2026-11-04T00:00:00Z"), progress: 3, seconds: 999_999 },
      null,
    ],
    searches: [
      { id: id(7), query: " mercy ", scope: "quran", searched_at: "2026-11-01T00:00:00Z" },
      { id: id(8), query: "a", scope: "", searched_at: "2026-11-01T00:00:00Z" },
      {
        id: id(9),
        query: "law",
        scope: "Bad Scope",
        searched_at: "2026-11-02T00:00:00Z",
        opened: "https://x",
      },
    ],
  });
  const h = parseGuestHistory(raw);
  assert.deepEqual(
    h.visits.map((v) => v.id),
    [id(6), id(1)],
  );
  assert.equal(h.visits[0]?.progress, 1);
  assert.equal(h.visits[0]?.seconds, 86_400);
  assert.deepEqual(
    h.searches.map((s) => [s.query, s.scope, s.opened]),
    [
      ["law", "", null],
      ["mercy", "quran", null],
    ],
  );
  assert.deepEqual(parseGuestHistory("nonsense"), { visits: [], searches: [] });
  const many = JSON.stringify({
    visits: Array.from({ length: GUEST_VISITS + 5 }, (_, i) =>
      visit(i + 100, new Date(Date.UTC(2026, 0, 1) + i * 60_000).toISOString()),
    ),
  });
  assert.equal(parseGuestHistory(many).visits.length, GUEST_VISITS);
});

test("a sura's visit reads as the verses from where it began to how far it reached", () => {
  assert.equal(verseRange(2, "12", "40"), "2:12-40");
  assert.equal(verseRange(2, "12", "12"), "2:12");
  assert.equal(verseRange(2, null, "40"), "2:40");
  assert.equal(verseRange(2, null, null), undefined);
  // Grown in any order, it began at the lowest verse seen.
  const a = visit(1, "2026-11-04T12:00:00Z", { began: "30", reached: "40", progress: 0.14 });
  const b = visit(1, "2026-11-04T12:01:00Z", { began: "12", reached: "35", progress: 0.12 });
  const grown = grow(a, b);
  assert.equal(verseRange(2, grown.began, grown.reached), "2:12-40");
});

test("a sura reads as finished only where it was read from its opening to its end", () => {
  const at = "2026-11-04T12:00:00Z";
  assert.equal(finished(visit(1, at, { began: "1", reached: "286", progress: 1 }), 286), true);
  assert.equal(finished(visit(2, at, { began: "14", reached: "286", progress: 1 }), 286), true);
  assert.equal(finished(visit(3, at, { began: "280", reached: "286", progress: 1 }), 286), false);
  assert.equal(finished(visit(4, at, { began: null, reached: "286", progress: 1 }), 286), false);
  assert.equal(finished(visit(5, at, { began: "1", reached: "200", progress: 0.7 }), 286), false);
  // A short sura's opening is its first verse.
  assert.equal(
    finished(visit(6, at, { ref: "1", began: "2", reached: "7", progress: 1 }), 7),
    false,
  );
  assert.equal(finished(visit(7, at, { kind: "appendix", ref: "1", progress: 0.97 })), true);
});
