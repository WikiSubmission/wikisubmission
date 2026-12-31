import type { Coded } from "../../../../lib/dashboard/coded.ts";
import { toolById } from "../../../../lib/dashboard/tools.ts";

export const workHref = (w: Coded) => `${toolById("library-works").href}/${w.code}`;
/** The works of one shelf, where a work is added to it: a series by its section, or a section alone. */
export const worksHref = (section: string, series?: string) =>
  `${toolById("library-works").href}?${new URLSearchParams({ section, ...(series ? { shelf: series } : {}) })}`;
export const textHref = (work: Coded, page?: number) =>
  `${workHref(work)}/text${page && page > 1 ? `?page=${page}` : ""}`;
export const partHref = (work: Coded, position: number) => `${workHref(work)}/text/${position}`;
export const shelfHref = (s: Coded) => `${toolById("library-shelves").href}/${s.code}`;
export const topicHref = (t: Coded) => `${toolById("library-shelves").href}/topics/${t.code}`;
export const authorHref = (a: Coded) => `${toolById("library-shelves").href}/authors/${a.code}`;
export const positionHref = (p: Coded) => `${toolById("library-positions").href}/${p.code}`;
