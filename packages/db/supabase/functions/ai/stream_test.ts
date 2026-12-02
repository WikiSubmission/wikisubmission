// Reading a streamed reply back into the reply a request without streaming returns.
import { assertEquals } from "@std/assert";
import { echoable, quiet, ReplyBuilder, sseEvents } from "./stream.ts";

const bytes = (chunks: string[]) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (const chunk of chunks) c.enqueue(new TextEncoder().encode(chunk));
      c.close();
    },
  });

Deno.test("server-sent events are read whole however the bytes are split", async () => {
  const text = 'event: a\r\ndata: {"type":"a","n":1}\r\n\r\nevent: b\ndata: {"type":"b"}\n\n';
  const split = [text.slice(0, 9), text.slice(9, 30), text.slice(30)];
  const out = [];
  for await (const e of sseEvents(bytes(split))) out.push(e);
  assertEquals(out, [{ type: "a", n: 1 }, { type: "b" }]);
});

Deno.test("a reply is built from its events, a tool call's input parsed from its pieces", () => {
  const b = new ReplyBuilder();
  const events = [
    { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "hm" } },
    { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "s" } },
    { type: "content_block_stop", index: 0 },
    {
      type: "content_block_start",
      index: 1,
      content_block: { type: "tool_use", id: "t", name: "x", input: {} },
    },
    {
      type: "content_block_delta",
      index: 1,
      delta: { type: "input_json_delta", partial_json: '{"q":' },
    },
    {
      type: "content_block_delta",
      index: 1,
      delta: { type: "input_json_delta", partial_json: '"a"}' },
    },
    { type: "content_block_stop", index: 1 },
    { type: "message_delta", delta: { stop_reason: "tool_use" } },
  ];
  for (const e of events) b.add(e);
  assertEquals(b.content, [
    { type: "thinking", thinking: "hm", signature: "s" },
    { type: "tool_use", id: "t", name: "x", input: { q: "a" } },
  ]);
  assertEquals(b.stopReason, "tool_use");
});

Deno.test("after a fallback, only the declining model's text goes back with the reply", () => {
  const content = [
    { type: "thinking" },
    { type: "text" },
    { type: "tool_use" },
    { type: "fallback" },
    { type: "thinking" },
    { type: "tool_use" },
  ];
  assertEquals(
    echoable(content).map((b) => b.type),
    ["text", "fallback", "thinking", "tool_use"],
  );
  assertEquals(echoable([{ type: "text" }]), [{ type: "text" }]);
});

Deno.test("the clock on a reply's silences fires only once nothing is heard for its whole length", async () => {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const heard = quiet(60);
  for (let i = 0; i < 4; i++) {
    await wait(25);
    heard.touch();
  }
  assertEquals(heard.signal.aborted, false);
  heard.stop();
  const silent = quiet(20);
  await wait(60);
  assertEquals(silent.signal.aborted, true);
  silent.stop();
});
