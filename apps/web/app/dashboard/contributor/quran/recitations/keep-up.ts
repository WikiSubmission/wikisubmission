import "server-only";

import { NOT_SAVED_SHORT } from "../../../../../content/errors";
import { serverSupabaseEnv } from "../../../../../lib/auth/env";
import { authClient } from "../../../../../lib/auth/server";
import { NEWER_CHANGE } from "../../../../../lib/dashboard/refusals";
import { joinMp3, type Mp3Sound, mp3Sound, unlikeMost } from "../../../../../lib/quran/mp3";
import { convertMp3 } from "../../../../../lib/quran/mp3-convert";
import { languageLabel, recitationUrl, shortName } from "../../../../../lib/quran/recitations";
import { BUCKET } from "../../../../../lib/studio";

/*
 * A recitation's suras in Studio, each one file joined from its verses, kept as its verses are. What
 * each was joined from is in the database, so what is behind is always known: a run that a restart
 * ends is taken up by the next change to a verse, or by the next visit to the recitation's page.
 */

/** Why a sura could not be made. */
export interface Trouble {
  /** The verse whose file has to be replaced; null where trying again may do. */
  verse: number | null;
  why: string;
}

/** Verses read from Storage at once. */
const AT_ONCE = 8;
/** How long one verse may take to come, and a joined sura to be kept. */
const VERSE_MS = 30_000;
const KEEP_MS = 180_000;
/** How long verses are left to settle, so several corrected one after another are one new file. */
const SETTLE_MS = 8_000;
/** Suras that fail in a row, their files not to blame, before the rest are left. */
const ENOUGH = 3;

/** What the page shows of a run: the sura being made, and those that could not be, with why. */
export interface Following {
  on: boolean;
  now: number | null;
  failed: Array<Trouble & { sura: number; of: string }>;
}
interface Run {
  on: boolean;
  now: number | null;
  /** By sura: why, and what its verses were, since other verses may do better. */
  failed: Map<number, Trouble & { of: string }>;
}
/** Kept on the process, since a page and an action are bundled apart and would each have their own. */
const held = globalThis as typeof globalThis & { __recitationsFollowed?: Map<string, Run> };
held.__recitationsFollowed ??= new Map();
const runs = held.__recitationsFollowed;

export function following(id: string): Following {
  const run = runs.get(id);
  return {
    on: run?.on ?? false,
    now: run?.now ?? null,
    failed: [...(run?.failed ?? [])].map(([sura, trouble]) => ({ sura, ...trouble })),
  };
}

export function refused(error: { code?: string; message: string }): string {
  if (error.code === "42501") return "Not yours to change.";
  if (error.code === "23505")
    return "Studio has a collection of that name, or this is there already.";
  if (error.code === "23514") return "Say whose voice it is and what allows its use first.";
  if (error.code === "P0002") return "Gone since the page was drawn.";
  if (error.code === "40001") return NEWER_CHANGE;
  console.error("recitation in studio:", error);
  return NOT_SAVED_SHORT;
}

/**
 * Makes every sura whose verses have changed again, and joins those now whole for the first time where
 * the person keeps the collection, one at a time until none is left. One run a recitation: a change
 * that comes during it is found when it looks again.
 */
export async function followVerses(id: string, album: string, token: string, again: boolean) {
  const run = runs.get(id) ?? { on: false, now: null, failed: new Map() };
  runs.set(id, run);
  if (again) run.failed.clear();
  if (run.on) return;
  run.on = true;
  try {
    const db = await authClient();
    const keeps = (await db.rpc("studio_keeps", { p_album: album })).data === true;
    let row = 0;
    let wait = !again;
    while (row < ENOUGH) {
      if (wait) await new Promise((r) => setTimeout(r, SETTLE_MS));
      const { data, error } = await db.rpc("quran_reciter_suras", { p_reciter: id });
      if (error) throw error;
      const behind = data.filter(
        (s) =>
          s.held === s.verses &&
          (s.made_of ? s.made_of !== s.held_of : keeps) &&
          run.failed.get(s.chapter_number)?.of !== s.held_of,
      );
      if (!behind.length) break;
      for (const s of behind) {
        run.now = s.chapter_number;
        const trouble = await joinSura(id, s.chapter_number, token);
        if (trouble) run.failed.set(s.chapter_number, { ...trouble, of: s.held_of });
        else run.failed.delete(s.chapter_number);
        if (!trouble) row = 0;
        else if (trouble.verse === null) row += 1;
        if (row >= ENOUGH) break;
      }
      run.now = null;
      wait = true;
    }
  } catch (error) {
    console.error(`recitation ${id} in studio:`, error);
  } finally {
    run.on = false;
    run.now = null;
  }
}

/**
 * Joins one sura's verses into its file in Studio, or into the place of the one before it. What the
 * verses are is read before they are, so one replaced meanwhile shows as changed since.
 */
async function joinSura(id: string, chapter: number, token: string): Promise<Trouble | null> {
  const again = (why: string): Trouble => ({ verse: null, why });
  const db = await authClient();
  const [reciter, suras, verses] = await Promise.all([
    db.from("quran_reciters").select("name,short_name,language").eq("id", id).maybeSingle(),
    db.rpc("quran_reciter_suras", { p_reciter: id }).eq("chapter_number", chapter).maybeSingle(),
    db
      .from("quran_verses")
      .select("verse_number")
      .eq("chapter_number", chapter)
      .order("verse_number"),
  ]);
  const error = reciter.error ?? suras.error ?? verses.error;
  if (error) return again(refused(error));
  if (!reciter.data || !suras.data || !verses.data) return again("Gone since the page was drawn.");
  if (suras.data.held < suras.data.verses) return again("Missing verses");

  const { url, key } = serverSupabaseEnv();
  const numbers = verses.data.map((v) => v.verse_number);
  const sounds: Mp3Sound[] = [];
  let trouble: Trouble | null = null;
  const queue = numbers.map((verse, i) => ({ verse, i }));
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let next = queue.shift(); next && !trouble; next = queue.shift()) {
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
          else trouble ??= { verse: next.verse, why: "Not an MP3" };
        } catch (failed) {
          console.error(`recitation ${id} ${at}:`, failed);
          trouble ??= again(`${at} could not be read`);
        }
      }
    }),
  );
  if (trouble) return trouble;
  // Verses recorded apart may differ in their sample rate or channels, which is no fault of theirs.
  const odd = unlikeMost(sounds);
  for (const i of odd?.at ?? []) {
    try {
      sounds[i] = await convertMp3(sounds[i] as Mp3Sound, (odd as NonNullable<typeof odd>).as);
    } catch (failed) {
      console.error(`recitation ${id} ${chapter}:${numbers[i]}:`, failed);
      return again(`${chapter}:${numbers[i]} could not be converted`);
    }
  }
  const joined = joinMp3(sounds, {
    TIT2: `Chapter ${chapter}, ${suras.data.title} (${languageLabel(reciter.data.language)})`,
    TPE1: shortName(reciter.data),
    TALB: `The Quran in ${languageLabel(reciter.data.language)}`,
    TRCK: `${chapter}/114`,
  });

  const { data: file, error: closed } = await db.rpc("start_quran_reciter_sura", {
    p_reciter: id,
    p_chapter: chapter,
    p_bytes: joined.bytes,
    p_language: languageLabel(reciter.data.language),
  });
  if (closed) return again(refused(closed));
  // Put in the place of one made before, which is served until this one is in.
  const kept = await fetch(`${url}/storage/v1/object/${BUCKET}/${file}`, {
    method: "POST",
    headers: {
      apikey: key,
      authorization: `Bearer ${token}`,
      "content-type": "audio/mpeg",
      "cache-control": "max-age=0",
      "x-upsert": "true",
    },
    body: new Blob(joined.parts),
    signal: AbortSignal.timeout(KEEP_MS),
  }).catch((failed: unknown) => {
    console.error(`recitation ${id} sura ${chapter}:`, failed);
    return null;
  });
  if (!kept?.ok) {
    if (kept) console.error(`recitation ${id} sura ${chapter}:`, await kept.text().catch(() => ""));
    return again("Not kept in Studio");
  }
  const { error: unfinished } = await db.rpc("finish_quran_reciter_sura", {
    p_reciter: id,
    p_chapter: chapter,
    p_made_of: suras.data.held_of,
  });
  return unfinished ? again(refused(unfinished)) : null;
}
