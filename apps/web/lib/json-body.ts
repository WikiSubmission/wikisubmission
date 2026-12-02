/** How long a body may take to arrive, so a sender trickling one cannot hold a route open. */
const BODY_MS = 10_000;

/** A body read, or why it was not: the status and the words a route answers with. */
export type JsonBody = { value: unknown } | { error: string; status: 400 | 408 | 413 };

/**
 * A request's JSON body, read within `maxBytes` as the bytes arrive and within `ms`, as the ai
 * service's `readBody` does. A declared length over the bound is refused unread; a body without
 * one (chunked) is counted. An empty or unparsable body is `{ value: null }`, which each route's
 * own check refuses in its own words.
 */
export async function readJson(
  request: Request,
  maxBytes: number,
  ms = BODY_MS,
): Promise<JsonBody> {
  const tooLarge = { error: "The request is too large.", status: 413 } as const;
  if (Number(request.headers.get("content-length")) > maxBytes) return tooLarge;
  if (!request.body) return { value: null };
  const reader = request.body.getReader();
  let late = false;
  const deadline = setTimeout(() => {
    late = true;
    reader.cancel().catch(() => {});
  }, ms);
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        return tooLarge;
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } catch {
    if (!late) return { error: "The request did not arrive whole.", status: 400 };
  } finally {
    clearTimeout(deadline);
  }
  if (late) return { error: "The request took too long to arrive.", status: 408 };
  try {
    return { value: JSON.parse(text) };
  } catch {
    return { value: null };
  }
}
