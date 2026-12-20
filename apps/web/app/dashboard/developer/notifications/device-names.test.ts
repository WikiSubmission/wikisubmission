import assert from "node:assert/strict";
import { test } from "node:test";
import { deviceLabels, withPlatform } from "./device-names.ts";

const at = (day: number) => `2026-12-${String(day).padStart(2, "0")}T00:00:00Z`;

test("two devices with one label are numbered in the order they were added", () => {
  const names = deviceLabels([
    { id: "b", kind: "fcm", label: "Android", created_at: at(15) },
    { id: "a", kind: "fcm", label: "Android", created_at: at(13) },
  ]);
  assert.equal(names.get("a"), "Android 1");
  assert.equal(names.get("b"), "Android 2");
});

test("a label of its own is kept whole, and an empty one falls back to the platform", () => {
  const names = deviceLabels([
    { id: "a", kind: "fcm", label: "Pixel 8", created_at: at(13) },
    { id: "b", kind: "apns", label: "iPhone", created_at: at(14) },
    { id: "c", kind: "web", label: " ", created_at: at(15) },
  ]);
  assert.deepEqual([...names.values()].sort(), ["Browser", "Pixel 8", "iPhone"]);
});

test("the platform is said once", () => {
  assert.equal(withPlatform("fcm", "Android 2"), "Android 2");
  assert.equal(withPlatform("apns", "iPhone"), "iPhone");
  assert.equal(withPlatform("fcm", "Pixel 8"), "Android, Pixel 8");
});
