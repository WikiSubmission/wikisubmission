import type { Coded } from "../../../../lib/dashboard/coded.ts";
import { toolById } from "../../../../lib/dashboard/tools.ts";

/** An edition's sheet over the list. */
export const editionHref = (e: Coded) => `${toolById("whats-new").href}/${e.code}`;
