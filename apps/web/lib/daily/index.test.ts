import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dayOfRow,
  followToday,
  monthCells,
  passageLabel,
  readOnOf,
  shiftMonth,
  stripDays,
  studyFlow,
  studyOf,
  visibleRange,
} from "./index.ts";

test("a month is laid out Monday first, in full weeks", () => {
  const cells = monthCells("2026-11");
  // November 1, 2026 is a Sunday: six blanks lead.
  assert.deepEqual(cells.slice(0, 7), [null, null, null, null, null, null, "2026-11-01"]);
  assert.equal(cells.length % 7, 0);
  assert.equal(cells.filter(Boolean).length, 30);
  assert.equal(cells.at(-1), null);
});

test("months step across years", () => {
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
});

test("the strip is the five days before, the day and the next", () => {
  assert.deepEqual(stripDays("2026-11-23", "2026-11-23"), [
    "2026-11-18",
    "2026-11-19",
    "2026-11-20",
    "2026-11-21",
    "2026-11-22",
    "2026-11-23",
    "2026-11-24",
  ]);
  assert.equal(stripDays("2026-11-02", "2026-11-23")[5], "2026-11-02");
  // A later day chosen keeps today in the strip.
  assert.equal(stripDays("2026-11-24", "2026-11-23")[5], "2026-11-23");
});

test("a passage says its range once", () => {
  assert.equal(passageLabel("12:4", "12:20"), "12:4 to 20");
  assert.equal(passageLabel("12:100", "13:2"), "12:100 to 13:2");
  assert.equal(passageLabel("1:1", "1:1"), "1:1");
  assert.equal(passageLabel(null, null), null);
});

test("a day has cards when its first front is read", () => {
  const row = {
    date: "2026-11-23",
    theme: "Joseph and his brothers",
    kind: "passage",
    cover_chapter: 12,
    passage_from: "12:4",
    passage_to: "12:20",
    lead: "What did Joseph see in his dream?",
  };
  assert.equal(dayOfRow(row).cards, true);
  assert.equal(dayOfRow({ ...row, lead: null }).cards, false);
  assert.equal(dayOfRow({ ...row, lead: "" }).cards, false);
  assert.equal(dayOfRow(row).kind, "passage");
  assert.equal(dayOfRow({ ...row, kind: "other" }).kind, "topic");
});

test("the calendar reads the days it shows, and no others", () => {
  // An old day's address on a phone reads its strip, not every day to today.
  assert.deepEqual(visibleRange("2025-01", "2025-01-10", "2026-11-24", true), {
    from: "2025-01-05",
    to: "2025-01-11",
  });
  // The month on a desk is its first to its last day.
  assert.deepEqual(visibleRange("2025-01", "2025-01-10", "2026-11-24", false), {
    from: "2025-01-01",
    to: "2025-01-31",
  });
  // Today's strip ends on tomorrow, which it shows locked.
  assert.equal(visibleRange("2026-11", "2026-11-24", "2026-11-24", true).to, "2026-11-25");
});

test("at midnight today's reader moves on, and a reader on an earlier day stays", () => {
  assert.equal(followToday("2026-11-24", "2026-11-24", "2026-11-25"), "2026-11-25");
  assert.equal(followToday("2026-11-20", "2026-11-24", "2026-11-25"), "2026-11-20");
});

test("a study keeps what holds its shape", () => {
  assert.equal(studyOf(null), null);
  assert.equal(studyOf({ lede: "x" }), null);
  assert.equal(studyOf({ paragraphs: [] }), null);
  const s = studyOf({
    paragraphs: ["One.", "", "Two.", 3],
    quotes: [
      { key: "12:4", text: "A verse.", after: 0 },
      { key: "12:18", text: "Another." },
      { key: "12:15", text: "Past the end.", after: 4 },
      { key: 4, text: "No key." },
    ],
  });
  assert.deepEqual(s, {
    context: null,
    paragraphs: ["One.", "Two."],
    quotes: [
      { key: "12:4", text: "A verse.", after: 0 },
      { key: "12:18", text: "Another.", after: null },
      { key: "12:15", text: "Past the end.", after: null },
    ],
    further: [],
  });
});

test("a study keeps its context and the readings that are one sura's verses in order", () => {
  const s = studyOf({
    context: "  Where the passage sits.  ",
    paragraphs: ["One.", "Two."],
    quotes: [],
    further: [
      { from: "12:99", to: "12:101", why: "The dream comes true." },
      { from: "12:101", to: "13:2", why: "Across two suras." },
      { from: "12:20", to: "12:4", why: "Backward." },
      { from: "2:1", to: "2:41", why: "Forty-one verses." },
      { from: "12:4", to: "12:9" },
      { from: "2:1", to: "2:40", why: "Forty, the most." },
      { from: "6:84", to: "6:87", why: "Joseph among the prophets." },
      { from: "40:34", to: "40:34", why: "A fourth, past the three." },
    ],
  });
  assert.equal(s?.context, "Where the passage sits.");
  assert.deepEqual(
    s?.further.map((r) => `${r.from} ${r.to}`),
    ["12:99 12:101", "2:1 2:40", "6:84 6:87"],
  );
  assert.equal(studyOf({ context: 4, paragraphs: ["One."] })?.context, null);
});

const joseph = {
  date: "2026-11-23",
  title: "Joseph and his brothers",
  kind: "passage" as const,
  cover: 12,
  from: "12:4",
  to: "12:20",
  cards: true,
};

test("read on leads with the day's own passage, then the study's readings", () => {
  const s = studyOf({
    paragraphs: ["One.", "Two."],
    further: [
      { from: "12:99", to: "12:101", why: "The dream comes true." },
      { from: "12:15", to: "12:30", why: "Overlaps the day's own." },
      { from: "6:84", to: "6:87", why: "Joseph among the prophets." },
      { from: "6:86", to: "6:90", why: "Overlaps the one before." },
    ],
  });
  assert.deepEqual(readOnOf(joseph, s), [
    { chapter: 12, from: "12:4", to: "12:20", why: null },
    { chapter: 12, from: "12:99", to: "12:101", why: "The dream comes true." },
    { chapter: 6, from: "6:84", to: "6:87", why: "Joseph among the prophets." },
  ]);
  // An old day, or one with no study: the day's own alone.
  assert.deepEqual(readOnOf(joseph, null), [{ chapter: 12, from: "12:4", to: "12:20", why: null }]);
  // A topic day written without a passage: its cover sura, whole.
  assert.deepEqual(readOnOf({ ...joseph, kind: "topic", from: null, to: null, cover: 7 }, null), [
    { chapter: 7, from: null, to: null, why: null },
  ]);
  // A passage across suras is its first sura's, and covers the rest of that sura.
  const across = readOnOf(
    { ...joseph, cover: 105, from: "105:1", to: "109:6" },
    studyOf({ paragraphs: ["One."], further: [{ from: "105:3", to: "105:5", why: "Within." }] }),
  );
  assert.deepEqual(across, [{ chapter: 105, from: "105:1", to: "109:6", why: null }]);
  // A day with neither passage nor cover has no card.
  assert.deepEqual(readOnOf({ ...joseph, from: null, to: null, cover: null }, null), []);
});

test("a study reads each paragraph with its quotes after it, the rest at the end", () => {
  const s = studyOf({
    paragraphs: ["One.", "Two."],
    quotes: [
      { key: "12:18", text: "Last." },
      { key: "12:4", text: "First.", after: 0 },
    ],
  });
  assert.ok(s);
  assert.deepEqual(
    studyFlow(s).map((p) => [p.paragraph, p.quotes.map((q) => q.key)]),
    [
      ["One.", ["12:4"]],
      ["Two.", ["12:18"]],
    ],
  );
});
