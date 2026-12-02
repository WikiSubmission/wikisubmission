import { toolById } from "../../../../lib/dashboard/tools";

/** A member's sheet, over the directory. */
export const memberHref = (id: string) => `${toolById("members").href}/${id}`;
