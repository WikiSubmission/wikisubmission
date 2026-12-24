import assert from "node:assert/strict";
import { test } from "node:test";
import { cardMark, previewHref, previewSeconds, previewSize } from "./preview.ts";

const clip = {
  id: "01a2a605-bf2c-7830-9e41-9f277641c78a",
  code: "k3f9xq2m",
  mime: "video/quicktime",
  bytes: 16_000_000,
  width: 854,
  height: 480,
};

test("a clip's preview is small, in even numbers, and stands as the clip does", () => {
  assert.deepEqual(previewSize(clip), { width: 854, height: 480 });
  assert.deepEqual(previewSize({ ...clip, width: 3840, height: 2160 }), {
    width: 854,
    height: 480,
  });
  assert.deepEqual(previewSize({ ...clip, width: 1080, height: 1920 }), {
    width: 480,
    height: 854,
  });
  assert.deepEqual(previewSize({ ...clip, width: 321, height: 241 }), { width: 322, height: 242 });
});

test("only a clip that has been measured and is not too large has one", () => {
  assert.match(previewHref(clip) ?? "", /^\/studio\/file\/k3f9xq2m\/preview\.mp4\?v=[0-9a-f]{16}$/);
  assert.equal(previewHref({ ...clip, mime: "image/png" }), null);
  assert.equal(previewHref({ ...clip, width: null }), null);
  assert.equal(previewHref({ ...clip, bytes: 4_000_000_000 }), null);
});

test("a sharper clip is shown for less of its length", () => {
  assert.ok(previewSeconds(clip) > previewSeconds({ width: 1920, height: 1080 }));
  assert.ok(
    previewSeconds({ width: 1920, height: 1080 }) > previewSeconds({ width: 3840, height: 2160 }),
  );
});

test("a card's mark changes when a still comes after the link was posted", () => {
  const before = { id: clip.id, updated_at: "2026-12-24T07:00:00+00:00" };
  const after = { ...before, updated_at: "2026-12-24T08:00:00+00:00" };
  assert.match(cardMark([before], null), /^[0-9a-f]{8}$/);
  assert.equal(cardMark([before], null), cardMark([{ ...before }], null));
  assert.notEqual(cardMark([before], null), cardMark([after], null));
  assert.notEqual(cardMark([before], null), cardMark([before], "https://example.org/a.png"));
});
