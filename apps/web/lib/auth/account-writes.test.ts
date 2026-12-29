import assert from "node:assert/strict";
import { test } from "node:test";
import { AccountWrites } from "./account-writes.ts";

test("an edit waiting behind a save cannot follow a different session", async () => {
  let viewer = "first";
  const writes = new AccountWrites<string>(async (id) => (id === viewer ? id : null));
  let release!: () => void;
  const slow = new Promise<{ error: null }>((resolve) => {
    release = () => resolve({ error: null });
  });
  const calls: string[] = [];
  const first = writes.send(viewer, "verse", "", "saved", (token) => {
    calls.push(token);
    return slow;
  });
  const edit = writes.send(viewer, "verse", "saved", "private", async (token) => {
    calls.push(token);
    return { error: null };
  });
  viewer = "second";
  const other = await writes.send(viewer, "verse", "", "other", async (token) => {
    calls.push(token);
    return { error: null };
  });
  assert.equal(other.ok, true);
  release();
  assert.equal((await first).latest, false);
  assert.deepEqual(await edit, { ok: false, latest: true, accepted: "saved" });
  assert.deepEqual(calls, ["first", "second"]);
});

test("consecutive failures restore the last confirmed favorite", async () => {
  const writes = new AccountWrites<boolean>(async () => "token");
  const failed = writes.send("a", "song", false, true, async () => {
    throw Error("offline");
  });
  const remove = writes.send("a", "song", true, false, async () => ({ error: "offline" }));
  assert.equal((await failed).latest, false);
  assert.deepEqual(await remove, { ok: false, latest: true, accepted: false });
});
