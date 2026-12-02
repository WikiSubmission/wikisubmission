// How the server stops. Deno runs as the container's first process, so SIGTERM reaches it alone:
// without a handler a deploy cuts every answer in flight, and a saved chat stays locked until its
// answering_until passes. On SIGTERM the server takes no new request and finishes the ones it has,
// then the bookkeeping they left behind (`later`); beside it the writers claim nothing more and
// let the job in hand finish and settle. The application's stop grace period in Coolify (130
// seconds) is how long it has before it is killed, so the writers are
// waited on for less: a job still writing then is left running, and a later claim fails it.

import { warn } from "../_shared/log.ts";

/** Work an answer leaves once its reader has it: a settlement, a lease let go, a chat kept. */
const pending = new Set<Promise<unknown>>();

/**
 * Runs `work` after the answer rather than before it: the reader is not kept waiting on the
 * bookkeeping, and a deploy still waits for it (`drainOnTerm`). A failure is the work's own to
 * report; here it is only logged.
 */
export function later(work: Promise<unknown>): void {
  const kept = work
    .catch((error) => warn("ai: after the answer", String(error)))
    .finally(() => pending.delete(kept));
  pending.add(kept);
  // The Supabase functions runtime stops a worker once its response is sent, unless told to wait.
  (
    globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }
  ).EdgeRuntime?.waitUntil?.(kept);
}

/** Waits until the work left by answers so far is done. */
export async function idle(): Promise<void> {
  while (pending.size) await Promise.all(pending);
}

/** How long a stop waits on the writers' job in hand, inside the stop grace period. */
export const WRITERS_GRACE_MS = 110_000;

/**
 * Stops taking requests on SIGTERM, lets the ones in flight finish, and beside them stops the
 * background work (`stops`, the writers'), waiting on it at most `grace`; then exits.
 */
export function drainOnTerm(
  server: { shutdown(): Promise<void> },
  listen: (signal: "SIGTERM", handler: () => void) => void = (signal, handler) =>
    Deno.addSignalListener(signal, handler),
  exit: (code: number) => void = Deno.exit,
  {
    stops = [],
    grace = WRITERS_GRACE_MS,
  }: { stops?: Array<() => Promise<void>>; grace?: number } = {},
) {
  let draining = false;
  try {
    listen("SIGTERM", () => {
      if (draining) return;
      draining = true;
      console.log(JSON.stringify({ message: "ai: draining", level: "info" }));
      let timer: ReturnType<typeof setTimeout> | undefined;
      const background = Promise.race([
        Promise.allSettled(stops.map((stop) => stop())),
        new Promise<void>((resolve) => {
          timer = setTimeout(() => {
            warn("ai: stopped before the writers' job finished", `${grace / 1000} seconds`);
            resolve();
          }, grace);
        }),
      ]).finally(() => clearTimeout(timer));
      Promise.allSettled([server.shutdown().then(idle), background]).finally(() => exit(0));
    });
  } catch {
    // A runtime without signals (the Supabase functions runtime) stops the server itself.
  }
}
