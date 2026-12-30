import type { Coded } from "../../../../lib/dashboard/coded.ts";
import { toolById } from "../../../../lib/dashboard/tools.ts";

/** A suggestion's sheet, over Permission requests. */
export const suggestionHref = (s: Coded) => `${toolById("requests").href}/suggestions/${s.code}`;
