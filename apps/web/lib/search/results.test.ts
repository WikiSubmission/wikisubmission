import assert from "node:assert/strict";
import { test } from "node:test";
import { matchWindow, versePreview } from "./results.ts";

test("verse previews keep commentary separate from scripture", () => {
  assert.deepEqual(
    versePreview("Observe the ⟦prayers⟧. Footnote: *2:238 All five prayers are found here."),
    {
      text: "Observe the ⟦prayers⟧.",
      note: false,
      extra: ["*2:238 All five prayers are found here."],
    },
  );
});

test("a match found only in a note leads with the note and retains the verse", () => {
  assert.deepEqual(
    versePreview("Observe the prayers. Footnote: All ⟦five⟧ prayers are found here."),
    {
      text: "All ⟦five⟧ prayers are found here.",
      note: true,
      extra: ["Observe the prayers."],
    },
  );
});

test("a window that starts inside a note is the note, with no verse beside it", () => {
  assert.deepEqual(
    versePreview(
      "Footnote: ... the meat of pigs. Verse 146 ⟦informs⟧ us that such prohibitions ...",
    ),
    {
      text: "... the meat of pigs. Verse 146 ⟦informs⟧ us that such prohibitions ...",
      note: true,
      extra: [],
    },
  );
});

test("an excerpt with no footnote remains intact", () => {
  assert.deepEqual(versePreview("... answer my ⟦prayers⟧ ..."), {
    text: "... answer my ⟦prayers⟧ ...",
    note: false,
    extra: [],
  });
});

test("a window cut after the word Footnote, before its colon, leaves no remnant of it", () => {
  assert.deepEqual(versePreview("... a blissful abode for the ⟦righteous⟧. Footnote ..."), {
    text: "... a blissful abode for the ⟦righteous⟧. ...",
    note: false,
    extra: [],
  });
});

const words = (n: number, from = 1) =>
  Array.from({ length: n }, (_, i) => `w${from + i}`).join(" ");

test("a long passage is cut to a window that starts a few words before its match", () => {
  const text = `${words(40)} ⟦mercy⟧ ${words(40, 41)}`;
  assert.equal(matchWindow(text, 3, 8), "... w38 w39 w40 ⟦mercy⟧ w41 w42 w43 w44 ...");
});

test("a short passage keeps every word and the ellipses it came with", () => {
  assert.equal(matchWindow("... the ⟦mercy⟧ of God ...", 3, 8), "... the ⟦mercy⟧ of God ...");
});

test("a match the window cuts through stays marked and closed", () => {
  const text = `${words(10)} ⟦Most Gracious Most Merciful⟧ ${words(10, 11)}`;
  assert.equal(matchWindow(text, 0, 3), "... ⟦Most Gracious Most⟧ ...");
});

test("a window near the end is moved back so it is never short", () => {
  assert.equal(matchWindow(`${words(10)} ⟦end⟧`, 1, 4), "... w8 w9 w10 ⟦end⟧");
});

test("a window cut by the database drops the fragment it opens on and ends on a sentence", () => {
  const text = `... ${words(8)} end. The ${words(6, 9)} ⟦mercy⟧ ${words(4, 15)}. ${words(30, 19)} ...`;
  assert.equal(matchWindow(text, 6, 32), `... The ${words(6, 9)} ⟦mercy⟧ ${words(4, 15)}. ...`);
});
