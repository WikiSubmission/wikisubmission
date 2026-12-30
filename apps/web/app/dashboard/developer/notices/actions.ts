"use server";

import { isRole, isUuid, type Json } from "@ws/db";
import {
  MAX_NOTICE_ACTION,
  MAX_NOTICE_BODY,
  MAX_NOTICE_HREF,
  MAX_NOTICE_TITLE,
  NOTICE_HREF,
  NOTICE_PRIORITIES,
  readNoticeAudience,
} from "@ws/db/contract";
import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import { justMade } from "../../../../lib/dashboard/coded";
import { tabById, toolById } from "../../../../lib/dashboard/tools";
import { refreshNotices } from "../../../../lib/notices/server";
import type { NoticeDraft, NoticePerson } from "./fields";
import { noticeHref } from "./links";
import { noticeById } from "./reads";

/** The list and its sheets, and every page's strip, read what these change. */
const refresh = () => {
  revalidatePath(tabById("notices").href, "layout");
  refreshNotices();
};

const saves = () => {
  const tool = toolById("notices");
  return tool.changes ?? tool.minimum;
};

const FORBIDDEN = /[!\u2013\u2014]/;

/** A page of the people a notice may name, as the composer's table reads them. */
const PEOPLE_PAGE = 50;

/** People to choose from, found by name or email and narrowed to a role; null when the read failed. */
export async function noticePeople(
  query: unknown,
  role: unknown,
  offset: unknown,
): Promise<{ people: NoticePerson[]; total: number } | null> {
  await requireViewer(saves());
  const db = await authClient();
  // The announcements' table of people serves here too; a notice reads only who each one is.
  const { data, error } = await db.rpc("announcement_people", {
    p_query: typeof query === "string" ? query.trim().slice(0, 80) : "",
    ...(isRole(role) ? { p_role: role } : {}),
    p_offset: typeof offset === "number" && Number.isInteger(offset) && offset >= 0 ? offset : 0,
    p_limit: PEOPLE_PAGE,
  });
  if (error) {
    console.error("notice people:", error);
    return null;
  }
  const rows = data ?? [];
  return {
    people: rows.map((p) => ({ id: p.id, name: p.name, email: p.email, role: p.role })),
    total: Number(rows[0]?.total ?? 0),
  };
}

/** What is wrong with a notice as the composer wrote it, or its parts kept for the database. */
function readDraft(value: unknown) {
  if (!value || typeof value !== "object") return { problem: NOT_SAVED_SHORT } as const;
  const d = value as Partial<NoticeDraft>;
  const title = typeof d.title === "string" ? d.title.trim() : "";
  const body = typeof d.body === "string" ? d.body.trim().replace(/\r\n?/g, "\n") : "";
  if (!title || title.length > MAX_NOTICE_TITLE)
    return { problem: `A title is 1 to ${MAX_NOTICE_TITLE} characters.` } as const;
  if (!body) return { problem: "Write its message." } as const;
  if (body.length > MAX_NOTICE_BODY)
    return { problem: `A message is ${MAX_NOTICE_BODY} characters at most.` } as const;
  if (FORBIDDEN.test(title) || FORBIDDEN.test(body))
    return { problem: "No exclamation marks or dashes." } as const;
  if (typeof d.priority !== "string" || !(d.priority in NOTICE_PRIORITIES))
    return { problem: "No such priority." } as const;
  let action: { href: string; label: string } | null = null;
  if (d.action) {
    const href = typeof d.action.href === "string" ? d.action.href.trim() : "";
    const label = typeof d.action.label === "string" ? d.action.label.trim() : "";
    if (!NOTICE_HREF.test(href) || href.length > MAX_NOTICE_HREF)
      return { problem: "A link is a page on the site, as /quran, or an https address." } as const;
    if (!label || label.length > MAX_NOTICE_ACTION)
      return { problem: `A button is 1 to ${MAX_NOTICE_ACTION} characters.` } as const;
    if (FORBIDDEN.test(label)) return { problem: "No exclamation marks or dashes." } as const;
    action = { href, label };
  }
  const starts = typeof d.starts === "string" && d.starts ? d.starts : "";
  const ends = typeof d.ends === "string" && d.ends ? d.ends : "";
  if (starts && Number.isNaN(Date.parse(starts)))
    return { problem: "A start is a day and a time." } as const;
  if (ends && Number.isNaN(Date.parse(ends)))
    return { problem: "An end is a day and a time." } as const;
  if (ends && Date.parse(ends) <= (starts ? Date.parse(starts) : Date.now()))
    return { problem: "It ends after it starts." } as const;
  const audience = readNoticeAudience(d.audience);
  if ("problem" in audience) return audience;
  return {
    draft: {
      title,
      body,
      priority: d.priority,
      audience: audience.audience,
      action,
      dismissible: d.dismissible !== false,
      starts,
      ends,
      shown: d.shown === true,
    },
  } as const;
}

/**
 * A notice written in the composer, new (no id) or rewritten under its own id, so a reader who
 * closed or saw it keeps it closed or seen; then shown or hidden as the composer says. Answers
 * where the notice is, or what went wrong.
 */
export async function saveNotice(
  id: unknown,
  value: unknown,
): Promise<{ href: string } | { error: string }> {
  await requireViewer(saves());
  const read = readDraft(value);
  if ("problem" in read) return { error: read.problem ?? NOT_SAVED_SHORT };
  const d = read.draft;
  let current = null;
  if (id !== null) {
    if (typeof id !== "string") return { error: "No such alert." };
    current = await noticeById(id);
    if (!current) return { error: "No such alert." };
  }
  const db = await authClient();
  const { data, error } = await db.rpc("save_notice", {
    ...(current ? { p_notice: current.id } : {}),
    p_title: d.title,
    p_body: d.body,
    p_priority: d.priority,
    p_audience: d.audience as Json,
    ...(d.action ? { p_action_label: d.action.label, p_action_href: d.action.href } : {}),
    p_dismissible: d.dismissible,
    ...(d.starts ? { p_starts_at: new Date(d.starts).toISOString() } : {}),
    ...(d.ends ? { p_ends_at: new Date(d.ends).toISOString() } : {}),
  });
  if (error || !data) {
    console.error("notice:", error);
    return { error: NOT_SAVED_SHORT };
  }
  if (!current || current.published !== d.shown) {
    const shown = await db.rpc("set_notice_published", { p_notice: data, p_published: d.shown });
    if (shown.error) {
      console.error("notice shown:", shown.error);
      refresh();
      return { error: d.shown ? "Saved, but not shown." : "Saved, but still shown." };
    }
  }
  refresh();
  return { href: noticeHref(justMade(data)) };
}

/** Shows or hides a notice: shown, it starts now unless it is set to start later. */
export async function setNoticeShown(id: unknown, shown: boolean): Promise<string | null> {
  await requireViewer(saves());
  if (typeof id !== "string") return "No such alert.";
  const n = await noticeById(id);
  if (!n) return "No such alert.";
  if (shown && !n.body.trim()) return "Write its message before it is shown.";
  if (shown && n.ends_at && Date.parse(n.ends_at) <= Date.now())
    return "It has ended. Change when it ends first.";
  const db = await authClient();
  const { error } = await db.rpc("set_notice_published", { p_notice: n.id, p_published: shown });
  if (error) {
    console.error("notice shown:", error);
    return NOT_SAVED_SHORT;
  }
  refresh();
  return null;
}

/** Removes a notice: it is gone from every platform on its next read. Null once it is. */
export async function removeNotice(id: unknown): Promise<string | null> {
  await requireViewer(saves());
  if (typeof id !== "string" || !isUuid(id)) return "No such alert.";
  const db = await authClient();
  const { error } = await db.rpc("remove_notice", { p_notice: id });
  if (error) {
    console.error("notice removal:", error);
    return "Not removed.";
  }
  refresh();
  return null;
}
