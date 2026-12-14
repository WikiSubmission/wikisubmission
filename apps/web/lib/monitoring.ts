import type { ErrorEvent } from "@sentry/nextjs";

/**
 * Sentry, at the least: errors only, from the browser and the server, with no traces, no session
 * replay and no personal data. One DSN, `NEXT_PUBLIC_SENTRY_DSN`, baked in at build like the other
 * public values; unset, as in development and the check workflow's build, nothing is sent and
 * nothing is initialized. Each runtime's init file (`instrumentation-client.ts`,
 * `sentry.server.config.ts`, `sentry.edge.config.ts`) reads these so they cannot drift.
 */
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || "";

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const EMAIL = /[^\s@/?#"'<>()]+@[^\s@/?#"'<>()]+\.[a-z]{2,}/gi;
/** A key, a token or a signed value: a long unbroken run of letters, digits, dashes and underscores. */
const TOKEN = /\b[A-Za-z0-9_-]{32,}\b/g;

/**
 * Text that leaves the site in an error report, with what names a person or a private thing taken
 * out: an id (a shared chat's link, an account), an email address, a token.
 */
export function scrub(text: string): string {
  return text.replace(EMAIL, "<email>").replace(UUID, "<id>").replace(TOKEN, "<token>");
}

/**
 * An address as an error report keeps it: the path alone, no query or fragment, its identifiers
 * taken out, and a shared chat's link, whatever it names, as the route it is.
 */
export function reportedPath(url: string): string {
  let path = url.split(/[?#]/, 1)[0] ?? "";
  try {
    if (/^[a-z]+:\/\//i.test(path)) path = new URL(path).pathname;
  } catch {}
  return scrub(path).replace(/\/chat\/[^/]+/, "/chat/:share");
}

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
        const path = url ? reportedPath(url) : undefined;
        // Absent fields are left out rather than set to undefined, as Sentry's types ask.
        event.request = { ...(path ? { url: path } : {}), ...(method ? { method } : {}) };
      }
      if (event.breadcrumbs)
        event.breadcrumbs = event.breadcrumbs
          .filter((crumb) => crumb.category !== "console")
          .map((crumb) => {
            if (crumb.message) crumb = { ...crumb, message: scrub(crumb.message) };
            if (!crumb.data) return crumb;
            const data = { ...crumb.data };
            for (const key of ["url", "from", "to"]) {
              if (typeof data[key] === "string") data[key] = reportedPath(data[key]);
            }
            for (const key of ["body", "data", "headers", "query", "query_string"])
              delete data[key];
            return { ...crumb, data };
          });
      // What the error says can quote an id, an address or a token it was handed.
      if (event.message) event.message = scrub(event.message);
      if (event.transaction) event.transaction = reportedPath(event.transaction);
      for (const value of event.exception?.values ?? []) {
        if (value.value) value.value = scrub(value.value);
      }
      delete event.extra;
      return event;
    },
  };
}
