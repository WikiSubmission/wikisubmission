"use server";

// A recitation in Studio: its collection, and each sura's verses joined into one file there. The
// database asks for both grants again on every step, and keeps what each file was joined from.

import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../../../content/errors";
import { serverSupabaseEnv } from "../../../../../../lib/auth/env";
import { authClient, requireViewer } from "../../../../../../lib/auth/server";
import { NEWER_CHANGE } from "../../../../../../lib/dashboard/refusals";
import { tabById, toolById } from "../../../../../../lib/dashboard/tools";
import { joinMp3, type Mp3Sound, mp3Sound } from "../../../../../../lib/quran/mp3";
import {
  languageLabel,
  RECITER_ID,
  recitationUrl,
  shortName,
} from "../../../../../../lib/quran/recitations";
import { BUCKET, origins, rights as rightsSaid } from "../../../../../../lib/studio";

type Why = string | null;

/** Verses read from Storage at once. */
const AT_ONCE = 8;
/** How long one verse may take to come, and a joined sura to be kept. */
const VERSE_MS = 30_000;
const KEEP_MS = 180_000;
/** The most files Storage lets go of in one request. */
const BATCH = 100;

function refused(error: { code?: string; message: string }): string {
  if (error.code === "42501") return "Not yours to change.";
  if (error.code === "23505")
    return "Studio has a collection of that name, or this is there already.";
  if (error.code === "23514") return "Say whose voice it is and what allows its use first.";
  if (error.code === "P0002") return "Gone since the page was drawn.";
  if (error.code === "40001") return NEWER_CHANGE;
  console.error("recitation in studio:", error);
  return NOT_SAVED_SHORT;
}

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
    .select("name,short_name")
    .eq("id", id)
    .maybeSingle();
  if (!r) return "Gone since the page was drawn.";
  const { error } = await db.rpc("offer_quran_reciter", {
    p_reciter: id,
    p_title: `The Quran recited by ${r.name}`,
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
 * Joins one sura's verses into its file in Studio, or makes that file again at the same address.
 * What the verses are is read before they are, so one replaced meanwhile shows as changed since.
 */
export async function joinSura(id: string, chapter: number): Promise<Why> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (!RECITER_ID.test(id) || !Number.isInteger(chapter)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const [reciter, suras, verses, session] = await Promise.all([
    db.from("quran_reciters").select("name,short_name,language").eq("id", id).maybeSingle(),
    db.rpc("quran_reciter_suras", { p_reciter: id }).eq("chapter_number", chapter).maybeSingle(),
    db
      .from("quran_verses")
      .select("verse_number")
      .eq("chapter_number", chapter)
      .order("verse_number"),
    db.auth.getSession(),
  ]);
  const error = reciter.error ?? suras.error ?? verses.error;
  if (error) return refused(error);
  const token = session.data.session?.access_token;
  if (!reciter.data || !suras.data || !verses.data || !token)
    return "Gone since the page was drawn.";
  if (suras.data.held < suras.data.verses) return `Sura ${chapter} is missing verses.`;

  const { url, key } = serverSupabaseEnv();
  const numbers = verses.data.map((v) => v.verse_number);
  const sounds: Mp3Sound[] = [];
  let why: Why = null;
  const queue = numbers.map((verse, i) => ({ verse, i }));
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let next = queue.shift(); next && !why; next = queue.shift()) {
        const at = `${chapter}:${next.verse}`;
        try {
          const answer = await fetch(recitationUrl(url, id, chapter, next.verse), {
            cache: "no-store",
            signal: AbortSignal.timeout(VERSE_MS),
          });
          if (!answer.ok) throw new Error(`Storage ${answer.status}`);
          // Each is read as it comes, so a long sura never holds up the rest of the site.
          const sound = mp3Sound(new Uint8Array(await answer.arrayBuffer()));
          if (sound) sounds[next.i] = sound;
          else why ??= `${at} is not an MP3. Replace its file.`;
        } catch (failed) {
          console.error(`recitation ${id} ${at}:`, failed);
          why ??= `${at} did not come. Try again.`;
        }
      }
    }),
  );
  if (why) return why;
  const joined = joinMp3(sounds, {
    TIT2: `Chapter ${chapter}, ${suras.data.title}`,
    TPE1: shortName(reciter.data),
    TALB: `The Quran in ${languageLabel(reciter.data.language)}`,
    TRCK: `${chapter}/114`,
  });
  if ("unlike" in joined)
    return `${chapter}:${numbers[joined.unlike]} was recorded at another quality than the verses before it. Replace its file.`;

  const { data: file, error: closed } = await db.rpc("start_quran_reciter_sura", {
    p_reciter: id,
    p_chapter: chapter,
    p_bytes: joined.bytes,
    p_language: languageLabel(reciter.data.language),
  });
  if (closed) return refused(closed);
  // One made before stands down first, since Storage takes a file only where there is none.
  const { error: held } = await db.storage.from(BUCKET).remove([file]);
  const kept = held
    ? null
    : await fetch(`${url}/storage/v1/object/${BUCKET}/${file}`, {
        method: "POST",
        headers: {
          apikey: key,
          authorization: `Bearer ${token}`,
          "content-type": "audio/mpeg",
          "cache-control": "max-age=0",
        },
        body: new Blob(joined.parts),
        signal: AbortSignal.timeout(KEEP_MS),
      }).catch((failed: unknown) => {
        console.error(`recitation ${id} sura ${chapter}:`, failed);
        return null;
      });
  if (!kept?.ok) {
    console.error(
      `recitation ${id} sura ${chapter}:`,
      held ?? (await kept?.text().catch(() => "")),
    );
    return `Sura ${chapter} was not kept. Try again.`;
  }
  const { error: unfinished } = await db.rpc("finish_quran_reciter_sura", {
    p_reciter: id,
    p_chapter: chapter,
    p_made_of: suras.data.held_of,
  });
  return unfinished ? refused(unfinished) : null;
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
