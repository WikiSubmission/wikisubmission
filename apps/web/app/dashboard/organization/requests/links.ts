import { toolById } from "../../../../lib/dashboard/tools";

/** A suggestion's sheet, over Permission requests. */
export const suggestionHref = (id: string) =>
  `${toolById("requests").href}/suggestions/${encodeURIComponent(id)}`;
