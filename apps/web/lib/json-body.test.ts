import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { readJson } from "./json-body.ts";

const post = (body: BodyInit | null, headers: Record<string, string> = {}) =>
  new Request("https://site.test/api", {
    method: "POST",
    body,
    headers,
    duplex: "half",
  } as RequestInit);

/** A body sent in pieces with no declared length, as a chunked upload arrives. */
const chunked = (...parts: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) controller.enqueue(new TextEncoder().encode(part));
      controller.close();
    },
  });

describe("readJson", () => {
  test("a body within its bound is parsed", async () => {
    assert.deepEqual(await readJson(post('{"a":1}'), 100), { value: { a: 1 } });
  });

  test("an empty or unparsable body is null, for the route's own check", async () => {
    assert.deepEqual(await readJson(post(null), 100), { value: null });
    assert.deepEqual(await readJson(post("{nope"), 100), { value: null });
  });

  test("a declared length over the bound is refused unread", async () => {
    const answer = await readJson(post("{}", { "content-length": "5000" }), 100);
    assert.equal("status" in answer && answer.status, 413);
  });

  test("a chunked body is counted as it arrives", async () => {
    const answer = await readJson(post(chunked('{"a":"', "x".repeat(200), '"}')), 100);
    assert.equal("status" in answer && answer.status, 413);
  });

  test("a body that never ends is cut off at the deadline", async () => {
    const stalled = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"a":'));
      },
    });
    const answer = await readJson(post(stalled), 100, 50);
    assert.equal("status" in answer && answer.status, 408);
  });
});
