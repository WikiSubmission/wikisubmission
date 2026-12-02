// The OpenAI chat model the shelves worker and the art director share, unless OPENAI_MODEL names
// another. A variable set but blank counts as unset, as a cleared Coolify variable is.

import { env } from "./env.ts";

const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";

export const openaiModel = () => env("OPENAI_MODEL", "optional") ?? DEFAULT_OPENAI_MODEL;
