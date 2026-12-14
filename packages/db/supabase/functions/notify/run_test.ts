import { assertEquals } from "@std/assert";
import { type LoopState, noteLoop } from "./run.ts";

Deno.test("each loop keeps its own start, success and failure, a failure's first error with it", () => {
  const loops: Record<string, LoopState> = {};
  noteLoop(loops, "plan", new Date("2026-12-14T10:00:00Z"));
  noteLoop(loops, "plan", new Date("2026-12-14T10:00:02Z"), { errors: [] });
  noteLoop(loops, "deliver", new Date("2026-12-14T10:00:03Z"));
  noteLoop(loops, "deliver", new Date("2026-12-14T10:00:04Z"), {
    errors: ["apns: 503", "fcm: 500"],
  });
  assertEquals(loops.plan, {
    started_at: "2026-12-14T10:00:00.000Z",
    succeeded_at: "2026-12-14T10:00:02.000Z",
    failed_at: null,
    error: null,
  });
  assertEquals(loops.deliver?.failed_at, "2026-12-14T10:00:04.000Z");
  assertEquals(loops.deliver?.succeeded_at, null);
  assertEquals(loops.deliver?.error, "apns: 503");
});
