import assert from "node:assert/strict";
import { test } from "node:test";
import { byteRange, PREVIEW_LONGEST, type Previewed, previewHref } from "./preview.ts";

const track: Previewed = {
  slug: "open-road",
  title: "Open Road",
  artists: [{ name: "Jini" }],
  artwork: null,
  genre: null,
  released: "2026-12-23",
  src: "https://example.org/a.mp3",
  duration: 189,
};

test("a preview has an address of its own, changed by whatever it shows or plays", () => {
  const href = previewHref(track);
  assert.match(href ?? "", /^\/music\/track\/open-road\/preview\.mp4\?v=[0-9a-f]{16}$/);
  assert.equal(previewHref({ ...track }), href);
  for (const change of [
    { title: "Open Roads" },
    { artists: [{ name: "Leen" }] },
    { artwork: "https://example.org/a.png" },
    { genre: { name: "Shoegaze" } },
    { released: null },
    { src: "https://example.org/b.mp3" },
  ])
    assert.notEqual(previewHref({ ...track, ...change }), href, Object.keys(change)[0]);
});

test("a track too long for what Messages takes has none", () => {
  assert.ok(previewHref({ ...track, duration: PREVIEW_LONGEST }));
  assert.equal(previewHref({ ...track, duration: PREVIEW_LONGEST + 1 }), null);
  assert.equal(previewHref({ ...track, duration: 0 }), null);
});

test("a range is read as its first and last byte", () => {
  assert.deepEqual(byteRange("bytes=0-1", 100), { start: 0, end: 1 });
  assert.deepEqual(byteRange("bytes=90-", 100), { start: 90, end: 99 });
  assert.deepEqual(byteRange("bytes=90-500", 100), { start: 90, end: 99 });
  assert.deepEqual(byteRange("bytes=-10", 100), { start: 90, end: 99 });
  assert.deepEqual(byteRange("bytes=-500", 100), { start: 0, end: 99 });
  for (const range of ["bytes=100-", "bytes=5-2", "bytes=-0", "bytes=0-1,4-5", "chars=0-1", ""])
    assert.equal(byteRange(range, 100), null, range);
});
