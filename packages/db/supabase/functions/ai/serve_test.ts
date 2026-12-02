import { assertEquals } from "@std/assert";
import { drainOnTerm, later } from "./serve.ts";

Deno.test("SIGTERM lets the answers in flight finish before the process exits", async () => {
  const events: string[] = [];
  let term: (() => void) | undefined;
  let finish: () => void = () => {};
  const server = {
    shutdown: () => {
      events.push("shutdown");
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    },
  };
  drainOnTerm(
    server,
    (_signal, handler) => {
      term = handler;
    },
    (code) => events.push(`exit ${code}`),
  );
  term?.();
  term?.();
  assertEquals(events, ["shutdown"]);
  finish();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEquals(events, ["shutdown", "exit 0"]);
});

Deno.test("a real server stops taking requests and finishes the one it holds", async () => {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const server = Deno.serve({ port: 0, hostname: "127.0.0.1", onListen: () => {} }, async () => {
    await held;
    return new Response("done");
  });
  let term: (() => void) | undefined;
  let exited = false;
  drainOnTerm(
    server,
    (_signal, handler) => {
      term = handler;
    },
    () => {
      exited = true;
    },
  );
  const answer = fetch(`http://127.0.0.1:${server.addr.port}/`).then((r) => r.text());
  await new Promise((resolve) => setTimeout(resolve, 50));
  term?.();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assertEquals(exited, false);
  release();
  assertEquals(await answer, "done");
  await server.finished;
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEquals(exited, true);
});

Deno.test("SIGTERM waits for the work answers left for after them before the process exits", async () => {
  const events: string[] = [];
  let term: (() => void) | undefined;
  let settle: () => void = () => {};
  later(
    new Promise<void>((resolve) => {
      settle = resolve;
    }).then(() => {
      events.push("settled");
    }),
  );
  drainOnTerm(
    { shutdown: () => Promise.resolve() },
    (_signal, handler) => {
      term = handler;
    },
    (code) => events.push(`exit ${code}`),
  );
  term?.();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assertEquals(events, []);
  settle();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assertEquals(events, ["settled", "exit 0"]);
});

Deno.test("SIGTERM stops the writers beside the answers and waits for their job in hand", async () => {
  const events: string[] = [];
  let term: (() => void) | undefined;
  let settle: () => void = () => {};
  drainOnTerm(
    { shutdown: () => Promise.resolve() },
    (_signal, handler) => {
      term = handler;
    },
    (code) => events.push(`exit ${code}`),
    {
      stops: [
        () => {
          events.push("stop");
          return new Promise<void>((resolve) => {
            settle = () => {
              events.push("settled");
              resolve();
            };
          });
        },
      ],
    },
  );
  term?.();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assertEquals(events, ["stop"]);
  settle();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assertEquals(events, ["stop", "settled", "exit 0"]);
});

Deno.test("a writers' job still running past the grace does not hold the exit", async () => {
  const events: string[] = [];
  let term: (() => void) | undefined;
  drainOnTerm(
    { shutdown: () => Promise.resolve() },
    (_signal, handler) => {
      term = handler;
    },
    (code) => events.push(`exit ${code}`),
    { stops: [() => new Promise<void>(() => {})], grace: 20 },
  );
  term?.();
  await new Promise((resolve) => setTimeout(resolve, 5));
  assertEquals(events, []);
  await new Promise((resolve) => setTimeout(resolve, 40));
  assertEquals(events, ["exit 0"]);
});
