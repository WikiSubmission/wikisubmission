// The covers drawn for tracks of music, run by the ai service beside its answers
// (docs/Features/music.md). Unlike the writers nothing here is on a schedule: a person asked for
// every one. The database hands out the jobs (claim_music_job) and holds the month's dollars, so
// several instances may ask.

import { type AiPromptId, promptBodies } from "../_shared/contract/index.ts";
import type { Db } from "../_shared/db.ts";
import { json } from "../_shared/db.ts";
import { warn } from "../_shared/log.ts";
import { type Painter, PICTURE_MODEL, paintScene, sceneFor } from "./artwork.ts";
import { type ask, Tally } from "./write/common.ts";

/** Where what listeners are given lives. */
const MUSIC = "music";
/** The most one cover may spend on Claude. */
const COVER_DOLLARS = 0.5;
/** Covers drawn at once. */
const LANES = 2;

export interface MusicJob {
  id: string;
  track_id: string | null;
  /** `cover`; the queue may still hold a kind this service no longer makes. */
  kind: string;
  note: string;
}

/** What a cover is drawn from: what it is for, and the scenes drawn lately. */
export interface CoverFor {
  about: string;
  drawn: string[];
}

/** What a job ended as; `cost` is what it used, whether or not it came to anything. */
export interface Ending {
  status: "done" | "failed";
  detail: string;
  cost: number;
  /** What finish_music_job keeps of it. */
  made?: unknown;
  /** The file it left, which goes if nothing comes to name it. */
  path?: string;
}

/** The covers' tables and bucket, which a test plays in memory. */
export interface Covers {
  claim(): Promise<MusicJob | null>;
  finish(id: string, ending: Ending): Promise<boolean>;
  /** The prompts, as the dashboard has them now. */
  prompts(): Promise<Record<AiPromptId, string>>;
  cover(track: string): Promise<CoverFor>;
  store(path: string, bytes: Uint8Array, type: string): Promise<void>;
  discard(path: string): Promise<void>;
}

export interface Drawers {
  claude?: typeof ask;
  painter?: Painter;
}

/** What a picture's file is called for its type; a type listeners' pictures never have is refused. */
const ENDINGS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** Runs one job to its ending; it never throws, and says what was used even where it failed. */
export async function runJob(
  covers: Covers,
  job: MusicJob,
  { claude, painter }: Drawers = {},
): Promise<Ending> {
  const tally = new Tally(COVER_DOLLARS);
  try {
    if (job.kind !== "cover" || !job.track_id) {
      throw new Error("Music is no longer made here. Add a recording.");
    }
    const prompts = await covers.prompts();
    const { about, drawn } = await covers.cover(job.track_id);
    const subject = await sceneFor(
      prompts["artwork-subject"],
      { about, note: job.note, drawn },
      tally,
      claude,
    );
    const picture = await paintScene(subject, prompts["artwork-look"], painter);
    const ending = ENDINGS[picture.type];
    if (!ending) throw new Error(`The picture came as ${picture.type}, which cannot be shown.`);
    const path = `tracks/${job.track_id}/${crypto.randomUUID()}.${ending}`;
    await covers.store(path, picture.bytes, picture.type);
    return {
      status: "done",
      detail: "",
      cost: tally.dollars(),
      made: { subject, model: PICTURE_MODEL, path },
      path,
    };
  } catch (error) {
    return {
      status: "failed",
      detail: error instanceof Error ? error.message : String(error),
      cost: tally.dollars(),
    };
  }
}

/** Runs what is queued until nothing more may run now, and answers how many jobs ran. */
export async function workCovers(
  covers: Covers,
  drawers: Drawers = {},
  stopping: () => boolean = () => false,
): Promise<number> {
  let ran = 0;
  while (!stopping()) {
    const job = await covers.claim();
    if (!job) return ran;
    const ending = await runJob(covers, job, drawers);
    const kept = await covers.finish(job.id, ending);
    // It was failed as left running, or its track was removed: no row will ever name the file.
    if (!kept && ending.path) await covers.discard(ending.path);
    ran++;
    if (ending.status === "failed") {
      warn(`ai covers: ${job.kind} failed`, ending.detail);
    } else {
      console.log(
        JSON.stringify({
          message: "ai covers: cover done",
          level: "info",
          event: "ai covers",
          cost: ending.cost,
        }),
      );
    }
  }
  return ran;
}

/** Looks for work every few seconds in its lanes; answers a stop that waits for them. */
export function startCovers(covers: Covers, every = 10_000): () => Promise<void> {
  let stopped = false;
  const lanes = Array.from({ length: LANES }, () => {
    let wake = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = (async () => {
      while (!stopped) {
        await workCovers(covers, {}, () => stopped).catch((error) =>
          warn("ai covers: work", error),
        );
        if (stopped) return;
        await new Promise<void>((resolve) => {
          wake = resolve;
          timer = setTimeout(resolve, every);
          Deno.unrefTimer(timer);
        });
      }
    })();
    return {
      done,
      stop: () => {
        clearTimeout(timer);
        wake();
      },
    };
  });
  return async () => {
    stopped = true;
    for (const lane of lanes) lane.stop();
    await Promise.all(lanes.map((lane) => lane.done));
  };
}

/** The covers through the service role. */
export function coversIn(db: Db): Covers {
  const must = <T>(
    what: string,
    r: { data: T; error: { message: string } | null },
  ): NonNullable<T> => {
    if (r.error) throw new Error(`${what}: ${r.error.message}`);
    if (r.data === null || r.data === undefined) throw new Error(`${what}: not found`);
    return r.data;
  };
  return {
    async claim() {
      const { data, error } = await db.rpc("claim_music_job", { p_dollars: COVER_DOLLARS });
      if (error) throw new Error(`claiming a music job: ${error.message}`);
      return (data as { id: string | null } | null)?.id ? (data as unknown as MusicJob) : null;
    },
    async finish(id, { status, detail, cost, made }) {
      const { data, error } = await db.rpc("finish_music_job", {
        p_id: id,
        p_status: status,
        p_detail: detail.slice(0, 4000),
        p_cost: Math.round(cost * 10_000) / 10_000,
        ...(made ? { p_made: json(made) } : {}),
      });
      if (error) throw new Error(`finishing music job ${id}: ${error.message}`);
      return data === true;
    },
    async prompts() {
      return promptBodies(
        must("the prompts", await db.from("ai_prompts").select("id, body").like("id", "artwork-%")),
      );
    },
    async cover(track) {
      const [found, covers, recent] = await Promise.all([
        db.from("music_tracks").select("title, lyrics").eq("id", track).single(),
        db
          .from("music_covers")
          .select("subject")
          .eq("track_id", track)
          .order("created_at", { ascending: false })
          .limit(6),
        db
          .from("music_covers")
          .select("subject")
          .neq("track_id", track)
          .eq("model", PICTURE_MODEL)
          .order("created_at", { ascending: false })
          .limit(12),
      ]);
      const { title, lyrics } = must("the track", found);
      return {
        about: [`The cover of a track of music, "${title}"`, lyrics && `Lyrics: ${lyrics}`]
          .filter(Boolean)
          .join("\n"),
        drawn: [...must("the covers", covers), ...must("recent covers", recent)].map(
          (c) => c.subject,
        ),
      };
    },
    async store(path, bytes, type) {
      const { error } = await db.storage.from(MUSIC).upload(path, bytes, { contentType: type });
      if (error) throw new Error(`keeping the file: ${error.message}`);
    },
    async discard(path) {
      const { error } = await db.storage.from(MUSIC).remove([path]);
      if (error) warn("ai covers: discarding a file", error);
    },
  };
}
