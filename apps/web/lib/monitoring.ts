import type { ErrorEvent } from "@sentry/nextjs";

/**
 * Sentry, at the least: errors only, from the browser and the server, with no traces, no session
 * replay and no personal data. One DSN, `NEXT_PUBLIC_SENTRY_DSN`, baked in at build like the other
 * public values; unset, as in development and the check workflow's build, nothing is sent and
 * nothing is initialized. Each runtime's init file (`instrumentation-client.ts`,
 * `sentry.server.config.ts`, `sentry.edge.config.ts`) reads these so they cannot drift.
 */
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || "";

export function sentryOptions() {
  return {
    dsn: SENTRY_DSN,
    enabled: SENTRY_DSN !== "",
    environment: process.env.NODE_ENV === "production" ? "production" : "development",
    tracesSampleRate: 0,
    sendDefaultPii: false,
    beforeSend(event: ErrorEvent) {
      // Search terms and payment or account bodies do not belong in error reports.
      delete event.user;
      if (event.request) {
        const { url, method } = event.request;
        const path = url?.split(/[?#]/, 1)[0];
        // Absent fields are left out rather than set to undefined, as Sentry's types ask.
        event.request = { ...(path ? { url: path } : {}), ...(method ? { method } : {}) };
      }
      if (event.breadcrumbs)
        event.breadcrumbs = event.breadcrumbs
          .filter((crumb) => crumb.category !== "console")
          .map((crumb) => {
            if (!crumb.data) return crumb;
            const data = { ...crumb.data };
            for (const key of ["url", "from", "to"]) {
              if (typeof data[key] === "string") data[key] = data[key].split(/[?#]/, 1)[0];
            }
            for (const key of ["body", "data", "headers", "query", "query_string"])
              delete data[key];
            return { ...crumb, data };
          });
      return event;
    },
  };
}
