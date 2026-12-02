// A streamed Messages API reply: its server-sent events read one at a time, and gathered back into
// the reply a request without streaming would have returned, so the rest of a chat treats the two
// alike. Every round of a chat, a figure and a theme streams, watched or not, so a long one is
// bounded by its silences; only an overview asks for the whole reply.

export type StreamEvent = { type: string; [key: string]: unknown };

/** The events of a server-sent event stream, each data field parsed as JSON. */
export async function* sseEvents(body: ReadableStream<Uint8Array>): AsyncIterable<StreamEvent> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buffer += value.replace(/\r\n/g, "\n");
    for (let at = buffer.indexOf("\n\n"); at >= 0; at = buffer.indexOf("\n\n")) {
      const data = buffer
        .slice(0, at)
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      buffer = buffer.slice(at + 2);
      if (data) yield JSON.parse(data) as StreamEvent;
    }
    if (done) return;
  }
}

type Block = Record<string, unknown> & { type: string };

/**
 * A reply put back together from its events: each content block as it started, its deltas
 * appended (text, thinking, the signature, a tool call's input as JSON), and the stop reason from
 * the closing delta. An `error` event throws.
 */
export class ReplyBuilder {
  readonly content: Block[] = [];
  stopReason: string | null = null;
  stopDetails: { category?: string | null; explanation?: string | null } | null = null;
  private readonly inputs = new Map<number, string>();

  add(event: StreamEvent) {
    const index = Number(event.index);
    if (event.type === "content_block_start") {
      const block = structuredClone(event.content_block) as Block;
      this.content[index] = block;
      if (block.type === "tool_use" || block.type === "server_tool_use") this.inputs.set(index, "");
    } else if (event.type === "content_block_delta") {
      const block = this.content[index];
      const delta = event.delta as Record<string, string>;
      if (!block || !delta) return;
      if (delta.type === "text_delta") block.text = `${block.text ?? ""}${delta.text}`;
      else if (delta.type === "thinking_delta")
        block.thinking = `${block.thinking ?? ""}${delta.thinking}`;
      else if (delta.type === "signature_delta")
        block.signature = `${block.signature ?? ""}${delta.signature}`;
      else if (delta.type === "input_json_delta")
        this.inputs.set(index, `${this.inputs.get(index) ?? ""}${delta.partial_json}`);
    } else if (event.type === "content_block_stop") {
      const json = this.inputs.get(index);
      const block = this.content[index];
      // An input sent in pieces replaces the empty one the block started with; one sent whole stays.
      if (json && block) block.input = JSON.parse(json);
      else if (json !== undefined && block) block.input ??= {};
    } else if (event.type === "message_delta") {
      const delta = (event.delta ?? {}) as {
        stop_reason?: string | null;
        stop_details?: ReplyBuilder["stopDetails"];
      };
      if (delta.stop_reason !== undefined) this.stopReason = delta.stop_reason;
      if (delta.stop_details !== undefined) this.stopDetails = delta.stop_details;
    } else if (event.type === "error") {
      const error = event.error as { type?: string; message?: string } | undefined;
      throw new Error(`stream error: ${error?.type ?? "unknown"}: ${error?.message ?? ""}`);
    }
  }
}

/**
 * A reply's content as it may be sent back in the next round. After a fallback partway through
 * an answer, the blocks the declining model wrote before the last `fallback` marker are its own:
 * its text stays (the fallback model continued from it), its thinking and tool calls go.
 */
export function echoable<T extends { type: string }>(content: T[]): T[] {
  const boundary = content.findLastIndex((b) => b.type === "fallback");
  if (boundary < 0) return content;
  return content.filter((b, i) => i >= boundary || b.type === "text");
}

/**
 * An abort that fires once `ms` pass without a call to `touch`: the clock on a request's
 * silences, touched as each event of its reply arrives.
 */
export function quiet(ms: number) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const touch = () => {
    clearTimeout(timer);
    timer = setTimeout(
      () => controller.abort(new Error(`no word from Claude in ${ms / 1000} seconds`)),
      ms,
    );
  };
  touch();
  return { signal: controller.signal, touch, stop: () => clearTimeout(timer) };
}
