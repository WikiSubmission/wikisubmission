import "server-only";

import { authClient } from "../../../../lib/auth/server";

/** How many decided requests the page reads, newest first. */
export const DECIDED_PAGE = 200;

/**
 * Every open request, then the latest decided ones, each with what it covers in words, who asked,
 * their note, and how it was decided and by whom (`contribution_request_list`). An open request
 * waits on someone, so none is cut; the decided are a record and stop at DECIDED_PAGE.
 */
export async function editRequests() {
  const db = await authClient();
  const { data, error } = await db.rpc("contribution_request_list", {
    p_everyone: true,
    p_limit: DECIDED_PAGE,
  });
  if (error) throw new Error(`requests: ${error.message}`);
  return data ?? [];
}

/**
 * Every open suggestion, then the latest decided, each with who sent it, what it is about as it
 * stood, what they said, and how it was decided (`suggestion_list`).
 */
export async function suggestions() {
  const db = await authClient();
  const { data, error } = await db.rpc("suggestion_list", { p_limit: DECIDED_PAGE });
  if (error) throw new Error(`suggestions: ${error.message}`);
  return data ?? [];
}

export type Suggestion = Awaited<ReturnType<typeof suggestions>>[number];

/** One suggestion, from the same list the table reads, or null where it is not among them. */
export async function suggestion(id: string): Promise<Suggestion | null> {
  return (await suggestions()).find((s) => s.id === id) ?? null;
}
