import { toolById } from "../../../../lib/dashboard/tools";
import type { DeliveryStatus } from "./reads";

/** A device's sheet, over Devices. */
export const deviceHref = (id: string) =>
  `${toolById("notification-devices").href}/${encodeURIComponent(id)}`;

/**
 * The orders Activity's log takes: when a notification was due or how many devices it went to,
 * each newest or most first, or the reverse with `-asc`.
 */
export const ACTIVITY_SORTS = ["due", "due-asc", "devices", "devices-asc"] as const;
export type ActivitySort = (typeof ACTIVITY_SORTS)[number];

/** Activity, all or one status, in an order; the newest due first is the default and is left out. */
export const activityHref = (status?: DeliveryStatus, sort?: ActivitySort) => {
  const query = new URLSearchParams();
  if (status) query.set("status", status);
  if (sort && sort !== "due") query.set("sort", sort);
  const search = query.toString();
  const href = toolById("notification-activity").href;
  return search ? `${href}?${search}` : href;
};

/** A new announcement, written in the sheet over Announcements. */
export const newAnnouncementHref = () => `${toolById("notification-announcements").href}/new`;
