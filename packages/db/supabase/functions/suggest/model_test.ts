import { assertEquals, assertRejects } from "@std/assert";
import { SuggestError } from "./errors.ts";
import { complete, MAX_OUTPUT_TOKENS, propose } from "./model.ts";

Deno.test("malformed proposal fields are rejected before shelf validation", async () => {
  Deno.env.set("OPENAI_API_KEY", "test");
  for (const proposals of [
    [null],
    [{ slot: "today" }],
    [
      {
        section: "today",
        slot: "today",
        kind: "verse",
        title: 7,
        note: "",
        chapter: 2,
        verse: 3,
        appendix: null,
      },
    ],
  ]) {
    const send = (() =>
      Promise.resolve(
        Response.json({
          choices: [{ message: { content: JSON.stringify({ proposals }) } }],
        }),
      )) as typeof fetch;
    await assertRejects(
      () => propose(send, [], {}, AbortSignal.timeout(1_000), 0),
      SuggestError,
      "malformed proposal",
    );
  }
});

Deno.test("a turn's output is bounded, and an answer cut at the bound is refused", async () => {
  Deno.env.set("OPENAI_API_KEY", "test");
  let sent: Record<string, unknown> = {};
  const send = ((_url: string, init: RequestInit) => {
    sent = JSON.parse(String(init.body));
    return Promise.resolve(
      Response.json({
        choices: [{ message: { content: '{"proposals": [' }, finish_reason: "length" }],
      }),
    );
  }) as unknown as typeof fetch;
  await assertRejects(
    () => complete(send, [], "x", {}, AbortSignal.timeout(1_000), 0),
    SuggestError,
    "ran past",
  );
  assertEquals(sent.max_completion_tokens, MAX_OUTPUT_TOKENS);
});
