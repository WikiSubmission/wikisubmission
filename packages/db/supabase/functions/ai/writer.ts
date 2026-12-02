// A chat's answer handed to a watching reader as it is written (wikisubmission.ts streams the
// model's events through it); what it sends is cleaned as the finished answer is (citations.ts).
import type { AnswerPart } from "../_shared/contract/index.ts";
import { NOTE_CHARS, settled, shownText } from "./citations.ts";
import type { StreamEvent } from "./stream.ts";

/**
 * Hands a chat's answer to a watching reader as it is written. Only a round's text goes out, held
 * until it is long enough to be the answer rather than a note before a search; if a search follows
 * after all, the reader is told to clear it. What goes out is cleaned as the finished answer will
 * be, and the finished answer, sent at the end, is the one that stands.
 */
export class Writer {
  private raw = "";
  private sent = "";
  constructor(
    private readonly emit: (part: AnswerPart) => void,
    /** How text reads as it is written: footnoted, where the passages are known. */
    private readonly shape: (raw: string) => string = shownText,
  ) {}

  event(event: StreamEvent) {
    if (event.type === "message_start") this.drop();
    else if (event.type === "content_block_start") {
      const type = (event.content_block as { type?: string } | undefined)?.type;
      if (type === "tool_use" || type === "server_tool_use") this.drop();
    } else if (event.type === "content_block_delta") {
      const delta = event.delta as { type?: string; text?: string } | undefined;
      if (delta?.type !== "text_delta" || !delta.text) return;
      this.raw += delta.text;
      if (this.raw.length >= NOTE_CHARS) this.send(this.shape(settled(this.raw)));
    }
  }

  private send(shown: string) {
    if (!shown.startsWith(this.sent)) this.clear();
    const more = shown.slice(this.sent.length);
    if (!more) return;
    this.emit({ type: "text", text: more });
    this.sent = shown;
  }

  private clear() {
    if (this.sent) this.emit({ type: "reset" });
    this.sent = "";
  }

  /** A new round, or a search after text: what this round wrote was not the answer. */
  private drop() {
    this.clear();
    this.raw = "";
  }
}
