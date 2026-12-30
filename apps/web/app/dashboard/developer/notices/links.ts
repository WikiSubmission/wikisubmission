import type { Coded } from "../../../../lib/dashboard/coded.ts";
import { toolById } from "../../../../lib/dashboard/tools.ts";

/** A notice's sheet over the list. */
export const noticeHref = (n: Coded) => `${toolById("notices").href}/${n.code}`;

/** A new notice, written in the sheet over the list. */
export const newNoticeHref = () => `${toolById("notices").href}/new`;

/** A notice rewritten, in its sheet. */
export const editNoticeHref = (n: Coded) => `${noticeHref(n)}/edit`;
