import type { Returns } from "@ws/db";
import { isAccountId } from "../../../../../../lib/dashboard/profiles.ts";

export type AiLimits = Returns<"ai_limit_settings">[number];
export interface ResetAccount {
  id: string;
  email: string;
  name: string;
}
export interface ResetAccountPage {
  accounts: ResetAccount[];
  more: boolean;
}
export const MAX_RESET_ACCOUNTS = 100;

export function resetTargets(raw: unknown): { ids: string[] | null } | string {
  if (raw === null) return { ids: null };
  if (
    !Array.isArray(raw) ||
    !raw.length ||
    raw.length > MAX_RESET_ACCOUNTS ||
    !raw.every((id) => typeof id === "string" && isAccountId(id))
  )
    return "Choose accounts to reset.";
  return { ids: [...new Set(raw)] };
}
/** A dollar in the stored unit of a spend. */
const MICRODOLLARS = 1_000_000;

export const LIMIT_GROUPS = [
  { id: "guest", title: "Guests" },
  { id: "member", title: "Members" },
  { id: "service", title: "Service" },
] as const;
export const LIMIT_FIELDS = [
  {
    key: "guest_messages",
    group: "guest",
    title: "Messages per day",
    help: "Daily messages per guest, counted by network address. Zero pauses guest chat.",
    max: 10000,
    min: 0,
  },
  {
    key: "guest_per_minute",
    group: "guest",
    title: "Burst per minute",
    help: "How many messages a guest can send in a quick burst. Refills over one minute.",
    max: 30,
    min: 1,
  },
  {
    key: "guest_overviews",
    group: "guest",
    title: "Overviews per day",
    help: "Search overviews a model writes per network address. One written ahead is free. Zero pauses written overviews.",
    max: 10000,
    min: 0,
  },
  {
    key: "member_messages",
    group: "member",
    title: "Messages per day",
    help: "Daily messages per account, shared across devices. Includes deeper answers.",
    max: 10000,
    min: 0,
  },
  {
    key: "member_deeper",
    group: "member",
    title: "Deeper answers per day",
    help: "Included in daily messages. Used when Fast is off.",
    max: 10000,
    min: 0,
  },
  {
    key: "member_per_minute",
    group: "member",
    title: "Burst per minute",
    help: "How many messages an account can send in a quick burst. Refills over one minute.",
    max: 30,
    min: 1,
  },
  {
    key: "service_answers",
    group: "service",
    title: "Answers per day",
    help: "Daily answers for all readers. Overviews get the same limit. Zero pauses answers and overviews.",
    max: 1000000,
    min: 0,
  },
  {
    key: "service_searches",
    group: "service",
    title: "Searches per day",
    help: "Daily library searches for all readers. No model writes them. Zero pauses search.",
    max: 10000000,
    min: 0,
  },
  {
    key: "service_microdollars",
    group: "service",
    title: "Answer spend per day",
    help: "Daily spend ceiling in dollars for chat answers, accounts and drawings, including retries. Zero pauses them.",
    max: 10000 * MICRODOLLARS,
    min: 0,
    dollars: true,
  },
  {
    key: "service_overview_microdollars",
    group: "service",
    title: "Overview spend per day",
    help: "Daily spend ceiling in dollars for search overviews, apart from answers so overviews cannot spend chat's. Zero pauses written overviews.",
    max: 10000 * MICRODOLLARS,
    min: 0,
    dollars: true,
  },
] as const satisfies ReadonlyArray<{
  key: keyof AiLimits;
  group: (typeof LIMIT_GROUPS)[number]["id"];
  title: string;
  help: string;
  /** In the stored unit: millionths of a dollar for a spend. */
  max: number;
  min: number;
  /** Stored in millionths of a dollar, shown and entered in dollars. */
  dollars?: true;
}>;

type LimitField = (typeof LIMIT_FIELDS)[number];

/** A limit as the dashboard shows it: a count, or a spend in dollars. */
export function shownLimit(field: LimitField, value: number): string {
  return "dollars" in field
    ? `$${(value / MICRODOLLARS).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : value.toLocaleString("en-US");
}

/** A limit as its field is edited: a count, or dollars without the sign. */
export function editedLimit(field: LimitField, value: number): string {
  return "dollars" in field ? String(value / MICRODOLLARS) : String(value);
}

export function limitValue(
  key: unknown,
  raw: unknown,
): { key: keyof AiLimits; value: number } | string {
  const field = LIMIT_FIELDS.find((f) => f.key === key);
  if (field && "dollars" in field) {
    const dollars = typeof raw === "string" ? raw.trim().replace(/^\$/, "") : "";
    if (!/^\d+(\.\d{1,2})?$/.test(dollars)) return "Enter dollars, such as 20 or 20.50.";
    const value = Math.round(Number(dollars) * MICRODOLLARS);
    if (value < field.min || value > field.max)
      return `Enter an amount from ${shownLimit(field, field.min)} to ${shownLimit(field, field.max)}.`;
    return { key: field.key, value };
  }
  if (!field || typeof raw !== "string" || !/^\d+$/.test(raw)) return "Enter a whole number.";
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < field.min || value > field.max)
    return `Enter a number from ${field.min.toLocaleString("en-US")} to ${field.max.toLocaleString("en-US")}.`;
  return { key: field.key, value };
}
