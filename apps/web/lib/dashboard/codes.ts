import "server-only";

import { createWsClient, namedBy } from "@ws/db";
import { notFound } from "next/navigation";
import { serverSupabaseEnv } from "../auth/env";
import { authClient } from "../auth/server";
import type { CodedTable } from "./addresses";

/**
 * The id of the record an address names by its code, or by the id itself: the proxy sends an id on
 * to the code before a page renders (`namedById`), since a redirect thrown after a read, once the
 * page has begun to stream, can leave the response open. What names nothing is not found.
 */
export async function addressed(table: CodedTable, asked: string): Promise<string> {
  const named = namedBy(asked);
  if (!named) notFound();
  // What the viewer's own rule holds back may still be a guest's to read, as a published contact is.
  for (const db of [await authClient(), createWsClient(serverSupabaseEnv())]) {
    const { data, error } = await db
      .from(table as "notices")
      .select("id")
      .eq(named.by, named.key)
      .maybeSingle();
    // A guest is refused some of these tables whole, which is the same as nothing there.
    if (error && error.code !== "42501") throw error;
    if (data) return data.id;
  }
  notFound();
}
