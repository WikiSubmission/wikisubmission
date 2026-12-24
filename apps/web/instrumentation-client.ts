// The browser's Sentry, read by Next before the app's own code runs (lib/monitoring.ts).
import * as Sentry from "@sentry/nextjs";
import { SENTRY_DSN, sentryOptions } from "./lib/monitoring";
import { rememberNavigation } from "./lib/stale-build";

// The Next SDK installs navigation and performance observers even at a sample rate of zero.
// Keep error reporting and its scrubbing without starting traces we never send.
if (SENTRY_DSN)
  Sentry.init({
    ...sentryOptions(),
    integrations: (defaults) =>
      defaults.filter((integration) => integration.name !== "BrowserTracing"),
  });

export function onRouterTransitionStart(href: string) {
  rememberNavigation(href);
}
