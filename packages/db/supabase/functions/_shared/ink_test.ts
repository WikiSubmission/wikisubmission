import { assertEquals } from "@std/assert";
import { decode, encode } from "fast-png";
import { cleanInkPng, inkToAlpha } from "./ink.ts";

const CREAM = [235, 225, 215] as const;
const run = (...pixels: number[][]) => {
  const data = new Uint8Array(pixels.flat());
  inkToAlpha(data, CREAM);
  return Array.from({ length: pixels.length }, (_, i) => [...data.slice(i * 4, i * 4 + 4)]);
};

Deno.test("paper, cream or brighter, becomes nothing", () => {
  const [cream, brighter, tooth] = run(
    [235, 225, 215, 255],
    [255, 250, 245, 255],
    [228, 218, 208, 255],
  );
  assertEquals([cream?.[3], brighter?.[3], tooth?.[3]], [0, 0, 0]);
});

Deno.test("ink stays opaque and neutral black, a gray line is part ink, a colored ink turns neutral", () => {
  const [black, light, mid, dark, violet] = run(
    [10, 10, 12, 255],
    [200, 200, 200, 255],
    [128, 128, 128, 255],
    [60, 60, 60, 255],
    [70, 40, 120, 255],
  );
  assertEquals(black?.slice(0, 3), [0, 0, 0]);
  assertEquals((black?.[3] ?? 0) >= 240, true);
  assertEquals((light?.[3] ?? 0) < (mid?.[3] ?? 0) && (mid?.[3] ?? 0) < (dark?.[3] ?? 0), true);
  assertEquals(violet?.slice(0, 3), [0, 0, 0]);
  assertEquals((violet?.[3] ?? 0) > 150, true);
});

Deno.test("empty ground stays empty, a faint pixel keeps its own opacity", () => {
  const [empty, half] = run([0, 0, 0, 0], [0, 0, 0, 128]);
  assertEquals([empty?.[3], half?.[3]], [0, 128]);
});

Deno.test("the paper is found from the picture when not given", () => {
  const data = new Uint8Array(100 * 4);
  for (let p = 0; p < 100; p++)
    data.set(p === 40 ? [20, 20, 20, 255] : [236, 226, 214, 255], p * 4);
  inkToAlpha(data);
  assertEquals(data[3], 0);
  assertEquals((data[40 * 4 + 3] ?? 0) > 230, true);
});

Deno.test("a PNG of ink on cream comes back as ink alone, whatever it was written as", () => {
  const w = 8;
  const h = 8;
  const rgb = new Uint8Array(w * h * 3);
  for (let p = 0; p < w * h; p++) rgb.set(p === 10 ? [10, 10, 10] : [236, 226, 214], p * 3);
  const out = decode(
    cleanInkPng(encode({ width: w, height: h, data: rgb, channels: 3, depth: 8 })),
  );
  // Gray and alpha: two channels, the gray all black, the alpha the ink.
  assertEquals([out.width, out.height, out.channels], [w, h, 2]);
  assertEquals(out.data[1], 0);
  assertEquals(out.data[0], 0);
  assertEquals((out.data[10 * 2 + 1] as number) > 230, true);
  assertEquals(out.data[10 * 2], 0);
});
