import { assertEquals } from "@std/assert";
import { batchesOut } from "./common.ts";

/** A writer's folder in memory, with its batches and those collected, as a sweep leaves them. */
function folderWith(batches: string[], collected: string[]) {
  const dir = new URL("file:///writer/");
  const kept = new Map<string, string>([
    [new URL("batches.json", dir).href, JSON.stringify(batches)],
    [new URL("collected.json", dir).href, JSON.stringify(collected)],
  ]);
  const files = {
    read: (file: URL) => Promise.resolve(kept.get(file.href) ?? ""),
    write: (file: URL, text: string) => {
      kept.set(file.href, text);
      return Promise.resolve();
    },
  };
  const at = (name: string) => kept.get(new URL(name, dir).href);
  return { dir, files, at };
}

Deno.test("a finished sweep makes way for the work added since", async () => {
  const f = folderWith(["a", "b"], ["a", "b"]);
  assertEquals(await batchesOut(f.dir, ["a", "b"], 1, f.files), []);
  assertEquals(f.at("batches.json"), "[]");
  assertEquals(f.at("collected.json"), "[]");
});

Deno.test("a sweep still out is waited on, and one with nothing pending is left as it is", async () => {
  const open = folderWith(["a", "b"], ["a"]);
  assertEquals(await batchesOut(open.dir, ["a", "b"], 1, open.files), ["a", "b"]);
  const idle = folderWith(["a"], ["a"]);
  assertEquals(await batchesOut(idle.dir, ["a"], 0, idle.files), ["a"]);
  assertEquals(idle.at("batches.json"), '["a"]');
});
