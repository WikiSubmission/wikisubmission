import type { AiErrorKind, AiLimitReason } from "../_shared/contract/index.ts";

/** Why the AI function could not answer, so the handler can say it with the right status. */
export class AiError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message: string,
    /** For a `limit`: how many seconds the caller should wait before asking again. */
    readonly retryAfter?: number,
    readonly reason?: AiLimitReason,
    readonly resetsAt?: string,
  ) {
    super(message);
    this.name = "AiError";
  }
}
