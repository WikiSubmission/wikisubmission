import { toolById } from "../../../../lib/dashboard/tools";

/** An edition's sheet over the list. */
export const editionHref = (id: string) => `${toolById("whats-new").href}/${id}`;
