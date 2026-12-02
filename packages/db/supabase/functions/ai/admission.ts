import { AiError } from "./errors.ts";
import { retryAfterSeconds, TokenBucket } from "./limits.ts";

/**
 * A conversation costs the model most, so it is allowed least; a search or a cached read more.
 * An image costs more than either, and is a developer's tool, so it has an hourly bound of its own.
 * A session is checked with Auth, so sessions are bounded per address before that check.
 */
const ADDRESS_MINUTE = new TokenBucket(60, 60_000);
const ADDRESS_HOUR = new TokenBucket(300, 60 * 60_000);
const IMAGE_HOUR = new TokenBucket(30, 60 * 60_000);
const OTHER_MINUTE = new TokenBucket(30, 60_000);
const SESSIONS_MINUTE = new TokenBucket(30, 60_000);

/** For tests: every process bucket full. Durable usage is held by the database. */
export function resetLimits() {
  for (const b of [ADDRESS_MINUTE, ADDRESS_HOUR, IMAGE_HOUR, OTHER_MINUTE, SESSIONS_MINUTE])
    b.reset();
}

/** Coarse protection stays in front of Auth, across all the accounts at an address. */
export function admitAddress(address: string) {
  for (const b of [ADDRESS_MINUTE, ADDRESS_HOUR]) {
    const wait = b.take(address);
    if (wait)
      throw new AiError("limit", "the address asked too often", retryAfterSeconds(wait), "burst");
  }
}

export function admitCaller(task: string, key: string) {
  if (task === "chat") return; // Chat admission is atomic in the database after input validation.
  const wait = (task === "image" ? IMAGE_HOUR : OTHER_MINUTE).take(key);
  if (wait)
    throw new AiError("limit", "the caller asked too often", retryAfterSeconds(wait), "burst");
}

/** Session probes are limited before calling Auth. */
export function admitSession(address: string) {
  const wait = SESSIONS_MINUTE.take(address);
  if (wait) throw new AiError("limit", "too many sessions to check", retryAfterSeconds(wait));
}
