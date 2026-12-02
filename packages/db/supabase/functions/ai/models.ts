// The Claude models the ai service and `pnpm db ai:write` ask, and their list prices, in one
// place. A variable set but blank counts as unset, as a cleared Coolify variable is.

import { env } from "../_shared/env.ts";

/** Overviews: the quick and inexpensive model, which carries nearly all the traffic. */
export const fastModel = () => env("AI_FAST_MODEL", "optional") ?? "claude-haiku-5-5";
/** A chat with Fast on (the default), and the accounts. */
export const chatModel = () => env("AI_MODEL", "optional") ?? "claude-haiku-5-5";
/** A signed-in reader's chat with Fast off: reads more before it answers. */
export const deepModel = () => env("AI_DEEP_MODEL", "optional") ?? "claude-sonnet-5-5";
/**
 * The Graphics tool's SVG drawing: Opus, the most capable, at high effort, since a drawing written
 * by hand is only as good as the care taken over it, and Sonnet's first plates were outlines.
 */
export const drawModel = () => env("AI_DRAW_MODEL", "optional") ?? "claude-opus-5-5";

/** What `pnpm db ai:write` writes with: work done once and read by everyone. */
export const WRITER = "claude-opus-5-5";

/**
 * Dollars per million input and output tokens, at the list price (Anthropic's pricing, checked
 * 2026-10-19). Haiku 5.5 is a tenth of Haiku 4.5's $1 and $5, which this table had held.
 */
const PRICE: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};

/** A model's price, a dated id read as its alias; an unknown model is priced as the dearest. */
export const priceOf = (model: string): [number, number] =>
  PRICE[model.replace(/-\d{8}$/, "")] ?? [4, 20];
