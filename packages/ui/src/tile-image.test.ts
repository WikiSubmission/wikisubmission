import assert from "node:assert/strict";
import { test } from "node:test";
import { tileImage } from "./tile-image.ts";

test("the tile uses the rendered width and retains the original at full resolution", () => {
  const src = "https://images.unsplash.com/photo-1?q=85&w=1500&fit=crop&ixid=abc";
  const picture = tileImage(src);
  assert.equal(picture.src, src);
  assert.equal(picture.crossOrigin, "anonymous");
  assert.match(picture.sizes ?? "", /^auto,/);
  const candidates = picture.srcSet?.split(", ") ?? [];
  assert.equal(candidates.at(-1), `${src} 1500w`);
  assert.deepEqual(
    candidates.map((candidate) => {
      const [url, width] = candidate.split(" ");
      const params = new URL(url ?? "").searchParams;
      assert.equal(params.get("q"), "85");
      assert.equal(params.get("fit"), "crop");
      assert.equal(params.get("ixid"), "abc");
      assert.equal(width, `${params.get("w")}w`);
      return width;
    }),
    ["400w", "640w", "864w", "1280w", "1500w"],
  );
});

test("other hosts, fixed crops, signed URLs and small pictures stay as supplied", () => {
  for (const src of [
    "/photo",
    "https://images.unsplash.com.example.org/p",
    ...["w=320", "w=800&h=400", "s=abc", "dpr=2", "rect=1,1,2,2"].map(
      (q) => `https://images.unsplash.com/photo-1?${q}`,
    ),
  ]) {
    assert.deepEqual(tileImage(src), { src });
  }
});
