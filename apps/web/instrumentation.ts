// Next's instrumentation hook: starts the server's Sentry for the runtime that is loading, and
// hands it every error a Server Component, route handler or the proxy throws (lib/monitoring.ts).
import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("./sentry.server.config");
  if (process.env.NEXT_RUNTIME === "edge") await import("./sentry.edge.config");
}

export const onRequestError = Sentry.captureRequestError;
