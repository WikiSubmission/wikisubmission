import "server-only";

import { MIDPOINT_PREFERENCE } from "@ws/db/contract";
import { authClient, type Viewer } from "../auth/server";
import { placeFromRow, type ReaderCity } from ".";

/**
 * The city a signed-in person keeps with their account, with the afternoon at the midpoint where
 * they chose it, or null when they keep none.
 */
export async function accountCity(viewer: Viewer): Promise<ReaderCity | null> {
  const db = await authClient();
  const [{ data }, { data: choice }] = await Promise.all([
    db.from("practice_places").select("*").eq("user_id", viewer.id).maybeSingle(),
    db
      .from("preferences")
      .select("value")
      .eq("user_id", viewer.id)
      .eq("key", MIDPOINT_PREFERENCE)
      .maybeSingle(),
  ]);
  return data ? { ...placeFromRow(data), midpoint: choice?.value === true } : null;
}
