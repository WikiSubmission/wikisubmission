import { MAX_BODY_BYTES } from "../_shared/contract/index.ts";
import { AiError } from "./errors.ts";

/** How long a body may take to arrive, so a sender trickling one cannot hold the request open. */
const BODY_MS = 10_000;

/**
 * A POST's JSON body, read within its bound in bytes as they arrive, or null when it is not JSON.
 * A declared length over the bound is refused unread; a body without one (chunked) is counted.
 * The bound is the service's own unless the task reads a larger body (`Task.body`).
 */
export async function readBody(req: Request, bound = MAX_BODY_BYTES): Promise<unknown> {
  const tooLarge = () => new AiError("input", "the request body is too large");
  if (Number(req.headers.get("content-length")) > bound) throw tooLarge();
  if (!req.body) return null;
  const reader = req.body.getReader();
  let late = false;
  const deadline = setTimeout(() => {
    late = true;
    reader.cancel().catch(() => {});
  }, BODY_MS);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > bound) {
        await reader.cancel();
        throw tooLarge();
      }
      chunks.push(value);
    }
  } finally {
    clearTimeout(deadline);
  }
  if (late) throw new AiError("input", "the request body did not arrive in time");
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}
