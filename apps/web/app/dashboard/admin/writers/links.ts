import { toolById } from "../../../../lib/dashboard/tools";

/** One of a writer's targets in the sheet over the writers: for the Daily reading, a day. */
export const targetHref = (writer: string, target: string) =>
  `${toolById("writers").href}/${writer}/${encodeURIComponent(target)}`;
