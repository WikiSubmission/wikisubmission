// The Edge runtime's Sentry, loaded by instrumentation.ts (lib/monitoring.ts). Nothing here runs
// on the Edge runtime today; the file keeps a route that moves there reporting.
import * as Sentry from "@sentry/nextjs";
import { SENTRY_DSN, sentryOptions } from "./lib/monitoring";

if (SENTRY_DSN) Sentry.init(sentryOptions());
