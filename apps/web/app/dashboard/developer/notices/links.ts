import { toolById } from "../../../../lib/dashboard/tools";

/** A notice's sheet over the list. */
export const noticeHref = (id: string) => `${toolById("notices").href}/${id}`;

/** A new notice, written in the sheet over the list. */
export const newNoticeHref = () => `${toolById("notices").href}/new`;

/** A notice rewritten, in its sheet. */
export const editNoticeHref = (id: string) => `${noticeHref(id)}/edit`;
