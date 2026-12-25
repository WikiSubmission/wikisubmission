"use server";

// A recitation in Studio: its collection, and the suras in it, which follow their verses (`keep-up.ts`).
// The database asks for the grants again on every step.

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { NOT_SAVED_SHORT } from "../../../../../../content/errors";
import { asAppToken, authClient, requireViewer } from "../../../../../../lib/auth/server";
import { tabById, toolById } from "../../../../../../lib/dashboard/tools";
import { languageLabel, RECITER_ID } from "../../../../../../lib/quran/recitations";
import { BUCKET, origins, recitedTitle, rights as rightsSaid } from "../../../../../../lib/studio";
import { followVerses, refused } from "../keep-up";

type Why = string | null;

/** The most files Storage lets go of in one request. */
const BATCH = 100;

export interface Offer {
  origin: string;
  credit: string;
  rights: string;
  terms: string;
  label: boolean;
}

/** Starts the recitation's collection, which holds nothing until its suras are joined into it. */
export async function offerToStudio(id: string, offer: Offer): Promise<Why> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (!RECITER_ID.test(id) || !["captured", "generated"].includes(offer?.origin))
    return "Say whose voice it is first.";
  if (!Object.hasOwn(origins, offer.origin) || !Object.hasOwn(rightsSaid, offer.rights))
    return "Say what allows its use first.";
  if ([offer.credit, offer.terms].some((v) => typeof v !== "string" || v.length > 300))
    return "At most 300 characters.";
  const db = await authClient();
  const { data: r } = await db
    .from("quran_reciters")
    .select("name,language")
    .eq("id", id)
    .maybeSingle();
  if (!r) return "Gone since the page was drawn.";
  const { data: suras, error: unread } = await db.rpc("quran_reciter_suras", { p_reciter: id });
  if (unread) return refused(unread);
  if (!suras.some((s) => s.held > 0 && s.held === s.verses))
    return "It can be in Studio once a sura has every verse.";
  const { error } = await db.rpc("offer_quran_reciter", {
    p_reciter: id,
    p_title: recitedTitle(languageLabel(r.language), r.name),
    p_origin: offer.origin,
    p_credit: offer.credit,
    p_source: "The Quran on WikiSubmission",
    p_rights: offer.rights,
    p_terms: offer.terms,
    p_ai_label: offer.label === true,
  });
  return error ? refused(error) : null;
}

/**
 * Has a recitation's suras in Studio follow their verses, on the server and after this answers, so no
 * page is kept open for it. Asked for after any change to a verse and by the recitation's page where
 * something was left. `again` tries those that could not be made too.
 */
export async function keepUp(id: string, again = false): Promise<Why> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (!RECITER_ID.test(id)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { data, error } = await db
    .from("quran_reciter_albums")
    .select("album")
    .eq("reciter", id)
    .maybeSingle();
  if (error) return refused(error);
  if (!data) return null;
  const token = (await db.auth.getSession()).data.session?.access_token;
  if (!token) return "Sign in again.";
  after(() => asAppToken(token, () => followVerses(id, data.album, token, again)));
  return null;
}

/** Reads both sections again, once a run of suras has ended. */
export async function settleStudio(): Promise<void> {
  await requireViewer(toolById("quran-recitations").minimum);
  revalidatePath(tabById("quran").href, "layout");
  revalidatePath(tabById("studio").href, "layout");
}

/**
 * Takes a recitation out of Studio: its joined files and their records, then the collection where
 * nothing else was put in it. The recitation itself is untouched. Stopped partway, it is pressed again.
 */
export async function takeFromStudio(id: string): Promise<Why> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (!RECITER_ID.test(id)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const [into, held] = await Promise.all([
    db.from("quran_reciter_albums").select("album").eq("reciter", id).maybeSingle(),
    db.rpc("take_quran_reciter_down", { p_reciter: id }),
  ]);
  const error = into.error ?? held.error;
  if (error) return refused(error);
  if (!into.data) return null;
  const files = held.data ?? [];
  for (let i = 0; i < files.length; i += BATCH) {
    const { error: kept } = await db.storage.from(BUCKET).remove(files.slice(i, i + BATCH));
    if (kept) return "Not every file was removed. Try again.";
  }
  const { error: left } = await db.rpc("withdraw_quran_reciter", { p_reciter: id });
  if (left) return refused(left);
  await settleStudio();
  return null;
}
