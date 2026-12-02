import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AVATAR_LETTERS,
  AVATAR_TONES,
  avatarName,
  avatarSrc,
  avatarStyle,
  clampCrop,
  cropRect,
  initialCrop,
  lettersOf,
  MADE_TYPE,
  moveCrop,
  PHOTO_TYPE,
  shareZoom,
  sheenLine,
  twoLetters,
  ZOOM_MAX,
  zoomCrop,
  zoomShare,
} from "./index.ts";

const backend = "https://api.example.org";

test("the chosen picture shows over the provider's, which shows over none", () => {
  assert.equal(
    avatarSrc({ avatar_path: "u/a.png", avatar_url: "https://lh3.example/x" }, backend),
    "https://api.example.org/storage/v1/object/public/avatars/u/a.png",
  );
  assert.equal(
    avatarSrc({ avatar_path: null, avatar_url: "https://lh3.example/x" }, backend),
    "https://lh3.example/x",
  );
  assert.equal(avatarSrc({ avatar_path: null, avatar_url: null }, backend), null);
  assert.equal(avatarSrc({ avatar_url: "" }, backend), null);
});

test("a style is the two keys the editor offers", () => {
  const style = { tone: "teal", letters: "two" };
  assert.deepEqual(avatarStyle(style), style);
  assert.deepEqual(avatarStyle({ letters: "one", tone: "plum" }), { tone: "plum", letters: "one" });
  for (const bad of [
    null,
    undefined,
    "teal",
    ["teal", "one"],
    { tone: "teal" },
    { ...style, size: 2 },
    { ...style, tone: "red" },
    { ...style, letters: "none" },
    { ...style, tone: ["teal"] },
    { tone: "teal", pattern: "rings", letters: "one" },
    { tone: "teal", mark: "moon" },
  ])
    assert.equal(avatarStyle(bad), null, JSON.stringify(bad));
});

test("the editor offers the six tile tones and one or two letters", () => {
  assert.deepEqual([...AVATAR_TONES].sort(), ["amber", "indigo", "plum", "rose", "sage", "teal"]);
  assert.deepEqual(AVATAR_LETTERS, ["one", "two"]);
});

test("the letters are the first letter, or the first and last words' first letters", () => {
  assert.equal(lettersOf("Rashad Khalifa", "two"), "RK");
  assert.equal(lettersOf("Mary Ann Smith", "two"), "MS");
  assert.equal(lettersOf("  amina   yusuf ", "two"), "AY");
  assert.equal(lettersOf("Mary Ann Smith", "one"), "M");
  assert.equal(lettersOf("Amina", "two"), "A");
  assert.equal(lettersOf("", "two"), "");
  assert.equal(lettersOf("élise ötzi", "two"), "ÉÖ");
  assert.equal(twoLetters("Amina"), false);
  assert.equal(twoLetters("Amina Yusuf"), true);
});

test("a picture is named anew in the person's own folder, as set_avatar takes it", () => {
  const user = "00000000-0000-4000-8000-000000000091";
  const pattern = new RegExp(`^${user}/[A-Za-z0-9_-]{1,64}\\.(png|jpg|webp)$`);
  const photo = avatarName(user, PHOTO_TYPE);
  const made = avatarName(user, MADE_TYPE);
  assert.match(photo, pattern);
  assert.match(made, pattern);
  assert.ok(photo.endsWith(".jpg"));
  assert.ok(made.endsWith(".png"));
  assert.notEqual(avatarName(user, MADE_TYPE), made);
});

test("a photo opens on its middle square", () => {
  assert.deepEqual(cropRect(4032, 3024, initialCrop(4032, 3024)), { x: 504, y: 0, side: 3024 });
  assert.deepEqual(cropRect(1080, 1920, initialCrop(1080, 1920)), { x: 0, y: 420, side: 1080 });
  assert.deepEqual(cropRect(512, 512, initialCrop(512, 512)), { x: 0, y: 0, side: 512 });
});

test("a crop is held inside the photo, between the smallest zoom and four times it", () => {
  // Too far out fills the circle; too far in stops at four.
  assert.equal(clampCrop(1000, 800, { zoom: 0.5, cx: 500, cy: 400 }).zoom, 1);
  assert.equal(clampCrop(1000, 800, { zoom: 9, cx: 500, cy: 400 }).zoom, ZOOM_MAX);
  assert.equal(clampCrop(1000, 800, { zoom: Number.NaN, cx: 500, cy: 400 }).zoom, 1);
  // At zoom 1 a landscape photo moves sideways only.
  assert.deepEqual(clampCrop(1000, 800, { zoom: 1, cx: 0, cy: 0 }), { zoom: 1, cx: 400, cy: 400 });
  assert.deepEqual(clampCrop(1000, 800, { zoom: 1, cx: 2000, cy: 2000 }), {
    zoom: 1,
    cx: 600,
    cy: 400,
  });
  // At zoom 2 the square is 400 and its center keeps 200 from every edge.
  assert.deepEqual(clampCrop(1000, 800, { zoom: 2, cx: -50, cy: 900 }), {
    zoom: 2,
    cx: 200,
    cy: 600,
  });
  // Every rect stays on the photo.
  for (const crop of [
    { zoom: 1, cx: -1e6, cy: 1e6 },
    { zoom: 3.3, cx: 999, cy: 1 },
    { zoom: 4, cx: 500, cy: 400 },
  ]) {
    const r = cropRect(1000, 800, crop);
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.side <= 1000 + 1e-9 && r.y + r.side <= 800 + 1e-9);
  }
});

test("the output rect is the square the frame shows", () => {
  assert.deepEqual(cropRect(1000, 800, { zoom: 2, cx: 600, cy: 300 }), {
    x: 400,
    y: 100,
    side: 400,
  });
  assert.deepEqual(cropRect(1000, 800, { zoom: 4, cx: 900, cy: 700 }), {
    x: 800,
    y: 600,
    side: 200,
  });
});

test("a drag moves the photo with the pointer, at the frame's scale", () => {
  // A 200 frame over a 400 square: a frame pixel is two of the photo's.
  const start = { zoom: 2, cx: 500, cy: 400 };
  assert.deepEqual(moveCrop(1000, 800, start, 10, -5, 200), { zoom: 2, cx: 480, cy: 410 });
  // Past the edge it stops there.
  assert.deepEqual(moveCrop(1000, 800, start, -1000, 0, 200), { zoom: 2, cx: 800, cy: 400 });
});

test("a zoom keeps the center where it can, and the slider maps 1 to 4 onto 0 to 1", () => {
  assert.deepEqual(zoomCrop(1000, 800, { zoom: 1, cx: 500, cy: 400 }, 2), {
    zoom: 2,
    cx: 500,
    cy: 400,
  });
  // Drawing out near an edge pulls the center in, so no empty edge shows.
  assert.deepEqual(zoomCrop(1000, 800, { zoom: 4, cx: 900, cy: 700 }, 1), {
    zoom: 1,
    cx: 600,
    cy: 400,
  });
  assert.equal(zoomShare(1), 0);
  assert.equal(zoomShare(ZOOM_MAX), 1);
  assert.equal(shareZoom(0.5), 2.5);
  assert.equal(shareZoom(zoomShare(3)), 3);
});

test("the sheen runs as CSS draws 160 degrees: down and a little to the trailing side", () => {
  const { x0, y0, x1, y1 } = sheenLine(512);
  // Through the center.
  assert.ok(Math.abs((x0 + x1) / 2 - 256) < 1e-9);
  assert.ok(Math.abs((y0 + y1) / 2 - 256) < 1e-9);
  // Starting above and to the leading side.
  assert.ok(y0 < y1 && x0 < x1);
  // As long as CSS's gradient line: |w sin a| + |h cos a|.
  const length = Math.hypot(x1 - x0, y1 - y0);
  const a = (160 * Math.PI) / 180;
  assert.ok(Math.abs(length - 512 * (Math.abs(Math.sin(a)) + Math.abs(Math.cos(a)))) < 1e-9);
  // Straight down at 180.
  const down = sheenLine(100, 180);
  assert.ok(
    Math.abs(down.x0 - 50) < 1e-9 && Math.abs(down.y0) < 1e-9 && Math.abs(down.y1 - 100) < 1e-9,
  );
});
