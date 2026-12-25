import assert from "node:assert/strict";
import { test } from "node:test";
import { settleMounted } from "./picture-settle.ts";

/** An image as far as settling reads one, counting how often its address is set. */
function picture(complete: boolean, naturalWidth: number, dataset: Record<string, string> = {}) {
  let asked = 0;
  const img = {
    complete,
    naturalWidth,
    dataset,
    get src() {
      return "https://example.org/a.jpg";
    },
    set src(_: string) {
      asked += 1;
    },
  };
  let shown = 0;
  settleMounted(img as unknown as HTMLImageElement, () => {
    shown += 1;
  });
  return { asked, shown, dataset };
}

test("a picture already in is shown as it mounts", () => {
  assert.deepEqual(picture(true, 640), { asked: 0, shown: 1, dataset: {} });
});

test("complete with no pixels is asked for again, never marked failed", () => {
  assert.deepEqual(picture(true, 0), { asked: 1, shown: 0, dataset: {} });
});

test("a picture on its way, or already settled, is left alone", () => {
  assert.deepEqual(picture(false, 0), { asked: 0, shown: 0, dataset: {} });
  const failed = { loaded: "", failed: "" };
  assert.deepEqual(picture(true, 0, { ...failed }), { asked: 0, shown: 0, dataset: failed });
});
