import { assertEquals, assertRejects } from "@std/assert";
import { retrying, within } from "./db.ts";

/** A fetch that answers from a script, one step per call, and counts the calls. */
function scripted(steps: Array<() => Response | Promise<Response>>) {
  let calls = 0;
  const fetcher = ((_input: RequestInfo | URL, _init?: RequestInit) => {
    const step = steps[Math.min(calls, steps.length - 1)];
    calls++;
    return Promise.resolve().then(step);
  }) as typeof fetch;
  return { fetcher, calls: () => calls };
}

const fail = () => {
  throw new TypeError("fetch failed");
};

/** A response whose body breaks off while it is read. */
const broken = () =>
  new Response(
    new ReadableStream({
      pull(c) {
        c.error(new TypeError("error reading a body from connection"));
      },
    }),
  );

Deno.test("a read the network drops is tried again", async () => {
  const s = scripted([fail, () => new Response("[1]")]);
  const res = await retrying(s.fetcher, [0, 0])("https://db.test/rest/v1/ai_sources");
  assertEquals(await res.text(), "[1]");
  assertEquals(s.calls(), 2);
});

Deno.test("a proxy's 502 and a body that breaks off are tried again", async () => {
  const s = scripted([() => new Response("", { status: 502 }), broken, () => new Response("ok")]);
  const res = await retrying(s.fetcher, [0, 0])("https://db.test/rest/v1/x");
  assertEquals(res.status, 200);
  assertEquals(await res.text(), "ok");
  assertEquals(s.calls(), 3);
});

Deno.test("after the last attempt the answer or the error stands", async () => {
  const bad = scripted([() => new Response("", { status: 504 })]);
  assertEquals((await retrying(bad.fetcher, [0, 0])("https://db.test/x")).status, 504);
  assertEquals(bad.calls(), 3);
  const down = scripted([fail]);
  await assertRejects(() => retrying(down.fetcher, [0, 0])("https://db.test/x"), TypeError);
  assertEquals(down.calls(), 3);
});

Deno.test("a write is sent once, whatever happens to it", async () => {
  const s = scripted([fail, () => new Response("{}")]);
  await assertRejects(
    () => retrying(s.fetcher, [0, 0])("https://db.test/x", { method: "POST", body: "{}" }),
    TypeError,
  );
  assertEquals(s.calls(), 1);
});

Deno.test("an answer that is not transient comes back at once", async () => {
  const s = scripted([() => new Response("nope", { status: 404 })]);
  const res = await retrying(s.fetcher, [0, 0])("https://db.test/x");
  assertEquals(res.status, 404);
  assertEquals(await res.text(), "nope");
  assertEquals(s.calls(), 1);
});

Deno.test("an empty successful response keeps its null body", async () => {
  const s = scripted([() => new Response(null, { status: 204 })]);
  const res = await retrying(s.fetcher, [0, 0])("https://db.test/x");
  assertEquals(res.status, 204);
  assertEquals(res.body, null);
  assertEquals(s.calls(), 1);
});

Deno.test("a Request's aborted signal prevents a retry", async () => {
  const stop = new AbortController();
  const s = scripted([
    () => {
      stop.abort(new Error("reader left"));
      throw new TypeError("fetch failed");
    },
  ]);
  const req = new Request("https://db.test/x", { signal: stop.signal });
  await assertRejects(() => retrying(s.fetcher, [0, 0])(req), TypeError);
  assertEquals(s.calls(), 1);
});

Deno.test("a caller can abort during the retry wait", async () => {
  const stop = new AbortController();
  const s = scripted([
    () => {
      setTimeout(() => stop.abort(new Error("reader left")), 0);
      return new Response("busy", { status: 503 });
    },
  ]);
  await assertRejects(
    () => retrying(s.fetcher, [60_000])("https://db.test/x", { signal: stop.signal }),
    Error,
    "reader left",
  );
  assertEquals(s.calls(), 1);
});

Deno.test("a call that hangs ends at its deadline, retries and all", async () => {
  const hung = ((_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
    })) as typeof fetch;
  const started = Date.now();
  await assertRejects(() => within(retrying(hung, [1, 1]), 50)("http://db.test/rest/v1/x"));
  assertEquals(Date.now() - started < 2_000, true);
});
