import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { timed } from "./db-fetch.ts";

/** A database that answers each attempt in turn: a status, a thrown error, or never. */
const upstream = (...answers: Array<number | Error | "hang">) => {
  let asked = 0;
  const send = ((_input: string | URL | Request, init?: RequestInit) => {
    asked++;
    const next = answers.shift();
    if (next === undefined) throw new Error("asked once too often");
    if (next instanceof Error) return Promise.reject(next);
    if (next === "hang")
      return new Promise((_, reject) =>
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)),
      );
    return Promise.resolve(new Response("[]", { status: next }));
  }) as typeof fetch;
  return { send, asked: () => asked };
};

describe("timed", () => {
  test("an answer comes back as it is", async () => {
    const db = upstream(200);
    assert.equal((await timed(db.send)("https://db.test/rest/v1/x")).status, 200);
    assert.equal(db.asked(), 1);
  });

  test("a read that drops, or that a proxy turns away, is tried once more", async () => {
    const dropped = upstream(new TypeError("fetch failed"), 200);
    assert.equal((await timed(dropped.send)("https://db.test/rest/v1/x")).status, 200);
    const turned = upstream(502, 200);
    assert.equal((await timed(turned.send)("https://db.test/rest/v1/x")).status, 200);
    assert.equal(dropped.asked() + turned.asked(), 4);
  });

  test("a read that hangs is cut off and tried once more", async () => {
    const db = upstream("hang", 200);
    assert.equal((await timed(db.send, 20)("https://db.test/rest/v1/x")).status, 200);
    assert.equal(db.asked(), 2);
  });

  test("a second failure is the caller's", async () => {
    const db = upstream(new TypeError("fetch failed"), new TypeError("fetch failed again"));
    await assert.rejects(timed(db.send)("https://db.test/rest/v1/x"), /again/);
  });

  test("a write is never sent twice", async () => {
    const db = upstream(new TypeError("fetch failed"));
    await assert.rejects(timed(db.send)("https://db.test/rest/v1/x", { method: "POST" }));
    assert.equal(db.asked(), 1);
  });

  test("a read its caller stopped is not tried again", async () => {
    const stop = new AbortController();
    const db = upstream("hang");
    const read = timed(db.send)("https://db.test/rest/v1/x", { signal: stop.signal });
    stop.abort();
    await assert.rejects(read);
    assert.equal(db.asked(), 1);
  });
});

test("a Request's signal stays attached when a timeout is added", async () => {
  const stop = new AbortController();
  const db = upstream("hang");
  const req = new Request("https://db.test/x", { signal: stop.signal });
  const read = timed(db.send)(req);
  stop.abort(new Error("reader left"));
  await assert.rejects(read, /reader left/);
  assert.equal(db.asked(), 1);
});
