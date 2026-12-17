import "server-only";

import { cache } from "react";
import { authClient } from "../../../../lib/auth/server";
import { everyRow } from "../../../../lib/rows";

/** How many decided requests the page reads, newest first. */
export const DECIDED_PAGE = 200;

/**
 * Every open request and the latest decided ones, each with what it covers in words, who asked,
 * their note, and how it was decided and by whom (`contribution_request_list`). An open request
 * waits on someone, so none is cut; the decided are a record and stop at DECIDED_PAGE. The API
 * answers one call with a page of rows at most, so the list is read a page at a time, in key
 * order so no row falls between two pages; the page sorts what it shows.
 */
export async function editRequests() {
  const db = await authClient();
  return everyRow(
    (from, to) =>
      db
        .rpc("contribution_request_list", { p_everyone: true, p_limit: DECIDED_PAGE })
        .order("id")
        .range(from, to),
    "requests",
  );
}

/**
 * Every open suggestion and the latest decided, each with who sent it, what it is about as it
 * stood, what they said, and how it was decided (`suggestion_list`), read a page at a time as the
 * requests are.
 */
export async function suggestions() {
  const db = await authClient();
  return everyRow(
    (from, to) => db.rpc("suggestion_list", { p_limit: DECIDED_PAGE }).order("id").range(from, to),
    "suggestions",
  );
}

export type Suggestion = Awaited<ReturnType<typeof suggestions>>[number];

/** One suggestion, from the same list the table reads, or null where it is not among them. */
export async function suggestion(id: string): Promise<Suggestion | null> {
  return (await suggestions()).find((s) => s.id === id) ?? null;
}

/**
 * How many requests and how many suggestions wait on a decision, counted by the database, since a
 * count of the rows read would stop at the API's page.
 */
export const waiting = cache(async function waiting() {
  const db = await authClient();
  const [requests, open] = await Promise.all([
    db
      .from("contribution_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    db.from("suggestions").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  const error = requests.error ?? open.error;
  if (error) throw new Error(`waiting: ${error.message}`);
  return { requests: requests.count ?? 0, suggestions: open.count ?? 0 };
});
