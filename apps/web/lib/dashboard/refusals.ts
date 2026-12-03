import { NOT_SAVED_SHORT } from "../../content/errors.ts";

/**
 * A database refusal as a dashboard action says it: the words the database raises, and the
 * sentence a person reads. Each action keeps a table of its own, read in order, the first whose
 * words the error holds winning, and ends it with the refusals every write shares.
 */
export type Refusal = readonly [says: string, shown: string];

/** A write the viewer's role does not allow. */
export const NOT_YOURS: Refusal = ["not yours to change", "Not yours to change."];

/** A record removed since the page was drawn. */
export const GONE: Refusal = ["no such", "Gone since the page was drawn."];

/** A save over a record someone else saved after the page was drawn. */
export const NEWER_CHANGE = "Someone saved a newer change. Reload, then try again.";

/** The sentence a table holds for an error, the first row whose words it carries, or none. */
export const refusalOf = (
  error: { message: string },
  table: ReadonlyArray<Refusal>,
): string | undefined => table.find(([says]) => error.message.includes(says))?.[1];

/**
 * A save as an editor awaits it: what the action answered, or the plain failure where the call
 * itself threw (the network, a deploy between the page and the action).
 */
export const tried = <T>(save: Promise<T>): Promise<T | string> =>
  save.catch(() => NOT_SAVED_SHORT);
