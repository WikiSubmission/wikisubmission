// Small process buckets protect Auth and the service from bursts. Chat quotas and the service's
// daily allowances live in the database (allowances.ts), so a deploy cannot reset them.
import { callerAddress } from "../_shared/contract/caller.ts";

/**
 * A bucket per key holding `limit` tokens that refill evenly over `windowMs`. A call takes one
 * token; an empty bucket says how long until the next one.
 */
export class TokenBucket {
  private readonly buckets = new Map<string, { tokens: number; at: number }>();
  private takes = 0;

  constructor(
    readonly limit: number,
    readonly windowMs: number,
  ) {}

  /** Zero when the call may go ahead, else the milliseconds until a token is back. */
  take(key: string, now = Date.now()): number {
    // Idle keys are swept now and then rather than on a timer, so a quiet process holds nothing.
    if (++this.takes % 256 === 0) this.prune(now);
    const rate = this.limit / this.windowMs;
    const b = this.buckets.get(key) ?? { tokens: this.limit, at: now };
    b.tokens = Math.min(this.limit, b.tokens + (now - b.at) * rate);
    b.at = now;
    if (b.tokens >= 1) {
      b.tokens -= 1;
      this.buckets.set(key, b);
      return 0;
    }
    this.buckets.set(key, b);
    return Math.ceil((1 - b.tokens) / rate);
  }

  /** Drops every key whose bucket has refilled: it is the same as one never seen. */
  prune(now = Date.now()) {
    for (const [key, b] of this.buckets) {
      if (now - b.at >= this.windowMs) this.buckets.delete(key);
    }
  }

  reset() {
    this.buckets.clear();
  }
}

export { addressKey, fromCloudflare, fromTunnel } from "../_shared/contract/caller.ts";

/**
 * Who is asking (`callerAddress` in the shared caller module): the last hop of x-forwarded-for,
 * else the address the connection came from.
 */
export function clientKey(req: Request, remote?: { hostname?: string } | null): string {
  return callerAddress(req.headers, remote?.hostname);
}

/** Seconds to tell a caller to wait, never less than one. */
export const retryAfterSeconds = (ms: number) => Math.max(1, Math.ceil(ms / 1000));
