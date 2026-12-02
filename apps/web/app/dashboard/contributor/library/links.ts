import { toolById } from "../../../../lib/dashboard/tools";

export const workHref = (id: string) => `${toolById("library-works").href}/${id}`;
export const addHref = `${toolById("library-works").href}/new`;
export const textHref = (work: string, page?: number) =>
  `${workHref(work)}/text${page && page > 1 ? `?page=${page}` : ""}`;
export const partHref = (work: string, position: number) => `${workHref(work)}/text/${position}`;
export const shelfHref = (id: string) => `${toolById("library-shelves").href}/${id}`;
export const topicHref = (id: string) => `${toolById("library-shelves").href}/topics/${id}`;
export const authorHref = (id: string) => `${toolById("library-shelves").href}/authors/${id}`;
export const positionHref = (id: string) => `${toolById("library-positions").href}/${id}`;
