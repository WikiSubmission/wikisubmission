"use server";

import { isRole, isUuid, type Json, type Role } from "@ws/db";
import {
  ACTION_HREF,
  MAX_ACTION_HREF,
  MAX_ACTION_LABEL,
  MAX_ANNOUNCEMENT_BODY,
  MAX_ANNOUNCEMENT_TITLE,
  MAX_EMAIL_BODY,
  MAX_EMAIL_SUBJECT,
  MAX_EMAIL_TITLE,
  NO_SUCH_NOTIFICATION,
  readAudience,
  TEMPLATE_PARTS,
  type TemplatePart,
  templateByStream,
  templateProblem,
} from "@ws/db/contract";
import { revalidatePath } from "next/cache";
import { NO_INBOX } from "../../../../content/announcements";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import { tabById, toolById } from "../../../../lib/dashboard/tools";

/** Every tool of the section reads what these change. */
const refresh = () => revalidatePath(tabById("notifications").href, "layout");

/** The least role that saves a tool's changes: its `changes`, which its page reads too. */
const saves = (
  id: "notification-devices" | "notification-content" | "notification-announcements",
) => {
  const tool = toolById(id);
  return tool.changes ?? tool.minimum;
};

/**
 * An admin sets a stream's words, part by part; a part left empty returns to the code's
 * default, and all empty remove the row. Every edit is logged in content_changes. The worker plans again with
 * it within a minute. Answers with what went wrong, or null once it saved.
 */
export async function saveTemplate(stream: unknown, words: unknown): Promise<string | null> {
  await requireViewer(saves("notification-content"));
  if (typeof stream !== "string" || !templateByStream(stream)) return NO_SUCH_NOTIFICATION;
  const given = (words ?? {}) as Partial<Record<TemplatePart, unknown>>;
  const parts: Partial<Record<TemplatePart, string>> = {};
  for (const part of Object.keys(TEMPLATE_PARTS) as TemplatePart[]) {
    const value = given[part];
    if (typeof value === "string") parts[part] = value.trim();
    const problem = parts[part] ? templateProblem(stream, part, parts[part]) : null;
    if (problem) return problem;
  }
  const db = await authClient();
  const { error } = await db.rpc("save_notification_template", {
    p_stream: stream,
    ...(parts.title ? { p_title: parts.title } : {}),
    ...(parts.body ? { p_body: parts.body } : {}),
    ...(parts.due ? { p_due: parts.due } : {}),
    ...(parts.due_title ? { p_due_title: parts.due_title } : {}),
    ...(parts.friday_greeting ? { p_friday_greeting: parts.friday_greeting } : {}),
  });
  if (error) {
    console.error("notification template:", error);
    return NOT_SAVED_SHORT;
  }
  refresh();
  return null;
}

/** An admin turns a device off, cancelling what waits for it, or on again. */
export async function setDevice(id: unknown, enabled: boolean): Promise<string | null> {
  await requireViewer(saves("notification-devices"));
  if (typeof id !== "string" || !isUuid(id)) return "No such device.";
  const db = await authClient();
  const { error } = await db.rpc("admin_set_notification_device", {
    p_device: id,
    p_enabled: enabled,
  });
  if (error) {
    console.error("notification device:", error);
    return NOT_SAVED_SHORT;
  }
  refresh();
  return null;
}

/** An admin forgets a device. It comes back if it registers again. */
export async function forgetDevice(id: unknown): Promise<string | null> {
  await requireViewer(saves("notification-devices"));
  if (typeof id !== "string" || !isUuid(id)) return "No such device.";
  const db = await authClient();
  const { error } = await db.rpc("admin_remove_notification_device", { p_device: id });
  if (error) {
    console.error("notification device:", error);
    return "Not removed.";
  }
  refresh();
  return null;
}

const VERSE_KEY = /^\d{1,3}:\d{1,3}$/;

/**
 * A developer replaces a day's words, or writes one the worker did not, before it goes out. The
 * database refuses a day that has gone out and a verse with no note. The worker plans every device
 * again within a minute. Answers with what went wrong, or null once it saved.
 */
export async function saveDay(
  date: unknown,
  theme: unknown,
  verse: unknown,
  heading: unknown,
  reminder: unknown,
): Promise<string | null> {
  await requireViewer(toolById("notification-content").minimum);
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return "No such day.";
  const t = typeof theme === "string" ? theme.trim() : "";
  const v = typeof verse === "string" ? verse.trim() : "";
  const h = typeof heading === "string" ? heading.trim() : "";
  const r = typeof reminder === "string" ? reminder.trim() : "";
  if (h && (h.length < 3 || h.length > 50)) return "A reminder's title is 3 to 50 characters.";
  if (t.length < 3 || t.length > 40) return "A theme is 3 to 40 characters.";
  if (!VERSE_KEY.test(v)) return "A verse is written as 2:153.";
  if (r.length < 40 || r.length > 320) return "A reminder is 40 to 320 characters.";
  const db = await authClient();
  const { error } = await db.rpc("save_quran_day", {
    p_day: date,
    p_theme: t,
    p_verse: v,
    p_heading: h,
    p_reminder: r,
  });
  if (error) {
    if (error.message.includes("no note")) return `${v} has no note yet. Choose another verse.`;
    if (error.message.includes("gone out")) return "This day has gone out.";
    if (error.code === "23503") return `${v} is not a verse.`;
    console.error("quran day:", error);
    return NOT_SAVED_SHORT;
  }
  refresh();
  return null;
}

/** What the composer sends: the words, their call to action, whether by email, and the audience. */
/** A call to action as the composer sends it: a link, and the words of its button. */
type Action = { label: string; href: string } | null;

/** An announcement as the composer writes it: its audience, and each channel it goes by. */
export interface Composition {
  audience: unknown;
  /** The notification: its title, its message, and where a tap leads. */
  push: { title: string; body: string; action: Action } | null;
  /** The email: its subject, a heading inside it, its letter, and its button. */
  email: { subject: string; heading: string; body: string; action: Action } | null;
  /** The composer's own id for this publish, the same on every send of it. */
  request: string;
}

const FORBIDDEN = /[!\u2013\u2014]/;

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** A call to action as sent, kept, or why it cannot be. */
function readAction(raw: unknown): { href: string; label: string } | string {
  const a = (raw ?? {}) as { href?: unknown; label?: unknown };
  const href = text(a.href);
  const label = text(a.label);
  if (label && !href) return "A button needs a link.";
  if (href && (!ACTION_HREF.test(href) || href.length > MAX_ACTION_HREF))
    return "A link is a page on the site, as /apps, or an https address.";
  if (label.length > MAX_ACTION_LABEL) return `A button is ${MAX_ACTION_LABEL} characters at most.`;
  return { href, label };
}

/**
 * An admin publishes an announcement to its audience by its channels, each in its own words: the
 * notification within a minute to every device it reaches with Announcements on, and the email to
 * every member it reaches with the Announcements email on; neither can be unsent once it has gone.
 * A publish sent again under the same `request` (a second press, a retry after an answer that was
 * lost) is answered as published and sends nothing more; the database holds that.
 * Answers with what went wrong, or null once it was published.
 */
export async function publishAnnouncement(input: Composition): Promise<string | null> {
  await requireViewer(saves("notification-announcements"));
  const push = input?.push ?? null;
  const email = input?.email ?? null;
  if (!push && !email) return "Add a push notification, an email, or both.";
  if (!isUuid(input.request)) return "Not published.";
  const audience = readAudience(input.audience);
  if ("problem" in audience) return audience.problem;
  const words: string[] = [];

  let notification: { title: string; body: string; href: string; label: string } | null = null;
  if (push) {
    const title = text(push.title);
    const body = text(push.body);
    if (!title || title.length > MAX_ANNOUNCEMENT_TITLE)
      return `A notification's title is 1 to ${MAX_ANNOUNCEMENT_TITLE} characters.`;
    if (!body || body.length > MAX_ANNOUNCEMENT_BODY)
      return `A notification's message is 1 to ${MAX_ANNOUNCEMENT_BODY} characters.`;
    const action = readAction(push.action);
    if (typeof action === "string") return action;
    notification = { title, body, ...action };
    words.push(title, body, action.label);
  }

  let letter: {
    subject: string;
    heading: string;
    body: string;
    href: string;
    label: string;
  } | null = null;
  if (email) {
    if (audience.audience.who === "guests") return NO_INBOX.guests;
    if (audience.audience.versions) return NO_INBOX.versions;
    const subject = text(email.subject);
    const heading = text(email.heading);
    const body = text(email.body);
    if (!subject || subject.length > MAX_EMAIL_SUBJECT)
      return `An email's subject is 1 to ${MAX_EMAIL_SUBJECT} characters.`;
    if (heading.length > MAX_EMAIL_TITLE)
      return `An email's heading is ${MAX_EMAIL_TITLE} characters at most.`;
    if (!body || body.length > MAX_EMAIL_BODY)
      return `An email's message is 1 to ${MAX_EMAIL_BODY} characters.`;
    const action = readAction(email.action);
    if (typeof action === "string") return action;
    letter = { subject, heading, body, ...action };
    words.push(subject, heading, body, action.label);
  }
  if (FORBIDDEN.test(words.join(" "))) return "No exclamation marks or dashes.";

  const db = await authClient();
  const { error } = await db.rpc("publish_notification_announcement", {
    // The list names an announcement by its notification, or by its email where it has none.
    p_title: notification?.title ?? (letter?.subject ?? "").slice(0, MAX_ANNOUNCEMENT_TITLE).trim(),
    p_body: notification?.body ?? (letter?.body ?? "").slice(0, MAX_ANNOUNCEMENT_BODY).trim(),
    ...(notification?.href ? { p_action_href: notification.href } : {}),
    ...(notification?.href && notification.label ? { p_action_label: notification.label } : {}),
    p_by_push: Boolean(notification),
    p_by_email: Boolean(letter),
    ...(letter
      ? {
          p_email_subject: letter.subject,
          ...(letter.heading ? { p_email_title: letter.heading } : {}),
          p_email_body: letter.body,
          ...(letter.href ? { p_email_action_href: letter.href } : {}),
          ...(letter.href && letter.label ? { p_email_action_label: letter.label } : {}),
        }
      : {}),
    p_audience: audience.audience as Json,
    p_request: input.request,
  });
  if (error) {
    console.error("announcement:", error);
    return "Not published.";
  }
  refresh();
  return null;
}

/**
 * How many devices and inboxes an audience reaches, before each person's own switches, for the
 * composer as the audience changes. Null when it cannot say.
 */
export async function announcementReach(
  audience: unknown,
): Promise<{ devices: number; emails: number } | null> {
  await requireViewer(toolById("notification-announcements").minimum);
  const read = readAudience(audience);
  if ("problem" in read) return null;
  const db = await authClient();
  const { data, error } = await db.rpc("announcement_reach", { p_audience: read.audience as Json });
  if (error || !data?.[0]) return null;
  return { devices: data[0].devices, emails: data[0].emails };
}

/**
 * The versions of the app that iPhones taking announcements run now, newest first, each with how
 * many, so the composer's versions are written against them. Empty when it cannot say.
 */
export async function announcementIosVersions(): Promise<{ version: string; devices: number }[]> {
  await requireViewer(toolById("notification-announcements").minimum);
  const db = await authClient();
  const { data, error } = await db.rpc("announcement_app_versions");
  if (error) {
    console.error("announcement app versions:", error);
    return [];
  }
  return (data ?? []).map((v) => ({ version: v.version, devices: v.devices }));
}

/**
 * A person the composer's table offers: who they are, and what an announcement can reach of them,
 * their iPhones, Android phones and browsers that take announcements, whether they turned announcements off, and
 * whether the announcement email is on.
 */
export interface AnnouncementPerson {
  id: string;
  name: string;
  email: string | null;
  role: Role;
  ios: number;
  android: number;
  web: number;
  muted: boolean;
  emailed: boolean;
}

/** How many people the composer's table reads at a time. */
const PEOPLE_PAGE = 50;

/**
 * A page of the people an announcement may name, found by name or email and narrowed to a role,
 * by name; with how many match in all. Null when the read fails, so the table says so rather than
 * showing no one.
 */
export async function announcementPeople(
  query: unknown,
  role: unknown,
  offset: unknown,
): Promise<{ people: AnnouncementPerson[]; total: number } | null> {
  await requireViewer(toolById("notification-announcements").minimum);
  const db = await authClient();
  const { data, error } = await db.rpc("announcement_people", {
    p_query: typeof query === "string" ? query.trim().slice(0, 80) : "",
    ...(isRole(role) ? { p_role: role } : {}),
    p_offset: typeof offset === "number" && Number.isInteger(offset) && offset >= 0 ? offset : 0,
    p_limit: PEOPLE_PAGE,
  });
  if (error) {
    console.error("announcement people:", error);
    return null;
  }
  const rows = data ?? [];
  return {
    people: rows.map((p) => ({
      id: p.id,
      name: p.name,
      email: p.email,
      role: p.role,
      ios: p.ios,
      android: p.android,
      web: p.web,
      muted: p.muted,
      emailed: p.emailed,
    })),
    total: Number(rows[0]?.total ?? 0),
  };
}

/** An admin withdraws an announcement: what has not gone is cancelled. Null once it was. */
export async function withdrawAnnouncement(id: unknown): Promise<string | null> {
  await requireViewer(saves("notification-announcements"));
  if (typeof id !== "string" || !isUuid(id)) return "No such announcement.";
  const db = await authClient();
  const { error } = await db.rpc("withdraw_notification_announcement", { p_announcement: id });
  if (error) {
    console.error("announcement withdrawal:", error);
    return "Not withdrawn.";
  }
  refresh();
  return null;
}
