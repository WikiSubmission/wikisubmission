// The Node runtime's Sentry, loaded by instrumentation.ts (lib/monitoring.ts).
import * as Sentry from "@sentry/nextjs";
import { SENTRY_DSN, sentryOptions } from "./lib/monitoring";

if (SENTRY_DSN) Sentry.init(sentryOptions());
