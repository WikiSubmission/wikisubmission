// The browser's Sentry, read by Next before the app's own code runs (lib/monitoring.ts).
import * as Sentry from "@sentry/nextjs";
import { SENTRY_DSN, sentryOptions } from "./lib/monitoring";
import { rememberNavigation } from "./lib/stale-build";

if (SENTRY_DSN) Sentry.init(sentryOptions());

export function onRouterTransitionStart(href: string, navigationType: string) {
  rememberNavigation(href);
  Sentry.captureRouterTransitionStart(href, navigationType);
}
