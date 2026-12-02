// The system's janitor: once an hour it removes what is old, the notification tables' own rows and
// two things that are not notifications at all, guest AI shares past their month and avatars no
// profile uses. It runs in the notify worker because that is the one process always on; a stopped
// worker stops this too, which notification_worker's heartbeat makes visible.

import type { Db } from "../_shared/db.ts";

/**
 * What is old goes: deliveries after 30 days, devices unseen for 180, passes after 14, and emails
 * and the messages they carried after 180, so an email's unsubscribe link works for half a year.
 */
export async function prune(db: Db, now: Date) {
  const ago = (days: number) => new Date(now.getTime() - days * 86400_000).toISOString();
  const failed: string[] = [];
  for (const [table, column, days] of [
    ["notification_deliveries", "created_at", 30],
    ["notification_devices", "seen_at", 180],
    ["notification_runs", "started_at", 14],
    ["notification_emails", "created_at", 180],
    // A message goes with its emails, whose unsubscribe link it outlives by nothing.
    ["notification_messages", "created_at", 180],
  ] as const) {
    const { error } = await db.from(table).delete().lt(column, ago(days));
    if (error) failed.push(`${table}: ${error.message}`);
  }
  const expiredShares = await db
    .from("ai_conversations")
    .delete()
    .is("user_id", null)
    .lt("created_at", ago(30));
  if (expiredShares.error) failed.push(`guest shares: ${expiredShares.error.message}`);
  const retired = await db.rpc("retire_unused_avatars");
  if (retired.error) failed.push(`avatars: ${retired.error.message}`);
  else {
    const queued = await db
      .from("avatar_removals")
      .select("path")
      .is("removed_at", null)
      .order("path")
      .limit(100);
    if (queued.error) failed.push(`avatars: ${queued.error.message}`);
    else if (queued.data?.length) {
      const paths = queued.data.map((row) => row.path);
      const removed = await db.storage.from("avatars").remove(paths);
      if (removed.error) failed.push(`avatars: ${removed.error.message}`);
      else {
        const recorded = await db
          .from("avatar_removals")
          .update({ removed_at: now.toISOString() })
          .in("path", paths);
        if (recorded.error) failed.push(`avatars: ${recorded.error.message}`);
      }
    }
  }
  if (failed.length) throw new Error(`prune: ${failed.join("; ")}`);
}
