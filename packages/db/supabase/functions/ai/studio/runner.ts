// The music studio's work, run by the ai service beside its answers (docs/Features/music.md).
// Unlike the writers nothing here is on a schedule: a person asked for every job, so it runs
// wherever the key is, a laptop's server included. The database hands out the jobs
// (claim_music_job): it holds the month's dollars of writing and how many takes run at once, so
// several instances may ask.

import {
  type AiPromptId,
  changedParts,
  isVoice,
  loudnessOf,
  promptBodies,
} from "../../_shared/contract/index.ts";
import type { Db, Row } from "../../_shared/db.ts";
import { json } from "../../_shared/db.ts";
import { warn } from "../../_shared/log.ts";
import {
  isReciterScene,
  isReciterVoice,
  type Painter,
  paintScene,
  paintVersion,
  reciterScene,
  sceneFor,
} from "../artwork.ts";
import {
  compose,
  hear,
  MUSIC_MODEL,
  PICTURE_MODEL,
  type Picture,
  type Recording,
  Refused,
} from "../elevenlabs.ts";
import { Tally } from "../write/common.ts";
import {
  asRecorded,
  FREESTYLE,
  ledAnew,
  namesInPlan,
  type Plan,
  planOf,
  type Reference,
  referenceIn,
  revisePlan,
  type Score,
  type Sound,
  sampleOf,
  secondsOf,
} from "./score.ts";
import {
  type AskClaude,
  type Asked,
  draftSound,
  type Line,
  readLine,
  SCORE_DOLLARS,
  writeScore,
} from "./write.ts";

/** Where takes wait to be chosen, and where what listeners are given lives. */
const TAKES = "music-takes";
const MUSIC = "music";
const RECITERS = "quran-reciters";
/** Takes at once, as ElevenLabs' Pro plan allows; one lane more keeps lines and covers moving. */
const WIDTH = 2;
const LANES = WIDTH + 1;
/** The longest passage a score is written from, in verses: the longest sura. */
const MOST_VERSES = 287;

export interface MusicJob {
  id: string;
  /** The track it is for; a sound's job names its sound instead. */
  track_id: string | null;
  sound_id: string | null;
  /** The reciter it draws a picture for, which is no music at all. */
  reciter: string | null;
  kind: "read" | "score" | "take" | "cover" | "sound" | "sample" | "hear" | "reciter";
  note: string;
  take_id: string | null;
  /** The recording to listen to, for `hear`. */
  audio_path: string | null;
}

/** A sound with what its training says: a line for each sample judged. */
export interface Trained {
  sound: Sound;
  learned: string[];
}

/** A track with all its music needs: what to write for, the score as it stands, what it is held to. */
export interface Piece {
  asked: Omit<Asked, "note">;
  score: Score | null;
  held: Reference | null;
}

/** What a picture is drawn from: what it is for, the look of its set, and one of the set to stand beside. */
export interface PictureFor {
  about: string;
  look: string;
  drawn: string[];
  beside: Picture | null;
}

/** What a reciter's picture is filled in with: whose voice it is, its place among them, one of the set. */
export interface ReciterFor {
  voice: string;
  place: number;
  beside: Picture | null;
}

interface File {
  bucket: string;
  path: string;
}

/** What a job ended as; `seconds` and `cost` are what it used, whether or not it came to anything. */
export interface Ending {
  status: "done" | "failed";
  detail: string;
  seconds: number;
  cost: number;
  /** What finish_music_job puts where the kind of job says. */
  made?: unknown;
  /** The file it left or was given, which goes if nothing comes to name it. */
  file?: File;
}

/** The studio's tables and buckets, which a test plays in memory. */
export interface Studio {
  claim(): Promise<MusicJob | null>;
  finish(id: string, ending: Ending): Promise<boolean>;
  /** The prompts, as the dashboard has them now. */
  prompts(): Promise<Record<AiPromptId, string>>;
  sound(id: string): Promise<Trained>;
  line(track: string): Promise<Line>;
  /** Whether two verse keys are a passage, first to last. */
  holds(from: string, to: string): Promise<boolean>;
  piece(track: string): Promise<Piece>;
  take(id: string): Promise<{ score: Score; song_id: string | null; seconds: number }>;
  cover(track: string): Promise<PictureFor>;
  /** What a reciter's picture is drawn from. */
  reciter(id: string, standard: string): Promise<ReciterFor>;
  fetch(file: File): Promise<Blob>;
  store(file: File, bytes: Uint8Array, type: string): Promise<void>;
  discard(file: File): Promise<void>;
}

export interface Players {
  claude?: AskClaude;
  play?: (plan: Plan) => Promise<Recording>;
  listen?: typeof hear;
  painter?: Painter;
}

/** What a picture's file is called for its type; a type listeners' pictures never have is refused. */
const ENDINGS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** What is said of a score that came back as it stood. */
const UNCHANGED = "Nothing changed: it is already written that way.";

/** Runs one job to its ending; it never throws, and says what was used even where it failed. */
export async function runJob(
  studio: Studio,
  job: MusicJob,
  { claude, play = compose, listen = hear, painter }: Players = {},
): Promise<Ending> {
  const tally = new Tally(SCORE_DOLLARS);
  let seconds = 0;
  const done = (made: unknown, more: Partial<Ending> = {}): Ending => ({
    status: "done",
    detail: "",
    seconds,
    cost: tally.dollars(),
    made,
    ...more,
  });
  /** A plan recorded and its file kept in `folder`, with what every recording's row says of it. */
  const record = async (
    plan: Plan,
    sound: Sound,
    folder: string,
    length: number,
    unkept: string,
  ) => {
    // Written by hand or by Claude, a name goes no further than here.
    const [named] = namesInPlan(plan, sound);
    if (named) {
      throw new Error(`It names "${named}", which is never sent. Say what is heard instead.`);
    }
    // Counted before it is asked for: a request that breaks off may have been made and billed.
    seconds = length;
    const recording = await play(plan).catch((error) => {
      if (error instanceof Refused) seconds = 0;
      throw error;
    });
    const id = crypto.randomUUID();
    const file = { bucket: TAKES, path: `${folder}/${id}.mp3` };
    await studio.store(file, recording.audio, "audio/mpeg");
    return {
      made: {
        id,
        plan,
        model: MUSIC_MODEL,
        song_id: recording.song,
        audio_path: file.path,
        seconds: recording.seconds,
        peaks: loudnessOf(recording.audio),
      },
      more: { file, detail: recording.song ? "" : unkept },
    };
  };
  // Brought by a person and wanted only for this, so it goes with a job that fails.
  const brought = job.audio_path ? { bucket: TAKES, path: job.audio_path } : undefined;
  try {
    if (job.kind === "hear") {
      if (!brought) throw new Error("There is no recording to listen to.");
      const heard = await listen(await studio.fetch(brought), brought.path.split("/").pop() ?? "");
      return done(
        {
          id: crypto.randomUUID(),
          plan: heard.plan,
          styles: heard.styles,
          model: MUSIC_MODEL,
          song_id: heard.song,
          audio_path: brought.path,
          seconds: heard.seconds,
          peaks: heard.peaks,
        },
        { file: brought },
      );
    }
    if (job.kind === "sample") {
      const { sound } = await studio.sound(job.sound_id ?? "");
      const score = sampleOf(sound);
      const { made, more } = await record(
        // Held to no other sample, since it is there to be another way the sound can go.
        // A sample is the whole sound at once.
        planOf(score, ledAnew(sound), null, sound.wanted.length),
        sound,
        job.sound_id ?? "",
        secondsOf(score),
        "ElevenLabs gave no id for this sample, so it cannot be kept.",
      );
      return done({ ...made, styles: sound.wanted }, more);
    }
    const prompts = await studio.prompts();
    if (job.kind === "sound") {
      const { sound, learned } = await studio.sound(job.sound_id ?? "");
      return done(
        await draftSound(prompts["music-sound"], { sound, note: job.note, learned }, tally, claude),
      );
    }
    const track = job.track_id ?? "";
    const look = prompts["artwork-look"];
    const cover = async () => {
      const of = await studio.cover(track);
      const subject = await sceneFor(
        prompts["artwork-subject"],
        { about: of.about, note: job.note, drawn: of.drawn },
        tally,
        claude,
      );
      const { look: own, beside } = of;
      return { subject, picture: await paintScene(subject, { look, own, beside }, painter) };
    };
    const reciting = async (reciter: string) => {
      const standard = prompts["artwork-reciter"];
      const { voice, place, beside } = await studio.reciter(reciter, standard);
      if (!isReciterVoice(voice))
        throw new Error("Say whether it is a man's or a woman's voice first.");
      const subject = reciterScene(standard, voice, place);
      const { note } = job;
      return { subject, picture: await paintVersion(subject, { look, note, beside }, painter) };
    };
    if (job.kind === "read") {
      const given = await studio.line(track);
      return done(await readLine(prompts["music-read"], given, studio.holds, tally, claude));
    }
    if (job.kind === "cover" || job.kind === "reciter") {
      const reciter = job.reciter ?? "";
      const { subject, picture } = job.kind === "cover" ? await cover() : await reciting(reciter);
      const ending = ENDINGS[picture.type];
      if (!ending) {
        throw new Error(`The picture came as ${picture.type}, which cannot be shown.`);
      }
      const name = `${crypto.randomUUID()}.${ending}`;
      const file =
        job.kind === "cover"
          ? { bucket: MUSIC, path: `tracks/${track}/${name}` }
          : { bucket: RECITERS, path: `${reciter}/${name}` };
      await studio.store(file, picture.bytes, picture.type);
      return done({ subject, model: PICTURE_MODEL, path: file.path }, { file });
    }

    const { asked, score, held } = await studio.piece(track);
    if (job.kind === "score") {
      const written = await writeScore(
        prompts["music-score"],
        { ...asked, note: job.note },
        tally,
        claude,
      );
      // With no draft to show for it, the page has only this to say.
      const same = asked.before && changedParts(asked.before, written)?.length === 0;
      return done(written, same ? { detail: UNCHANGED } : {});
    }

    if (!score) throw new Error("The track has no score.");
    const from = job.take_id ? await studio.take(job.take_id) : null;
    // Asked for from a take it no longer resembles, or resembles whole, it is another performance.
    const plan =
      from?.song_id && changedParts(from.score, score)?.length
        ? revisePlan(from.score, score, asked.sound, from.song_id, Math.floor(from.seconds * 1000))
        : planOf(score, asked.sound, held);

    const { made, more } = await record(
      plan,
      asked.sound,
      track,
      secondsOf(score),
      "ElevenLabs gave no id for this take, so its parts cannot be changed.",
    );
    return done({ ...made, score: asRecorded(score) }, more);
  } catch (error) {
    return {
      status: "failed",
      detail: error instanceof Error ? error.message : String(error),
      seconds,
      cost: tally.dollars(),
      ...(brought ? { file: brought } : {}),
    };
  }
}

/** Runs what is queued until nothing more may run now, and answers how many jobs ran. */
export async function workStudio(
  studio: Studio,
  players: Players = {},
  stopping: () => boolean = () => false,
): Promise<number> {
  let ran = 0;
  while (!stopping()) {
    const job = await studio.claim();
    if (!job) return ran;
    const ending = await runJob(studio, job, players);
    const kept = await studio.finish(job.id, ending);
    // It failed, or was failed as left running, or its track or sound was removed: no row will ever
    // name the file.
    if ((!kept || ending.status === "failed") && ending.file) await studio.discard(ending.file);
    ran++;
    if (ending.status === "failed") {
      warn(`ai studio: ${job.kind} failed`, ending.detail);
    } else {
      console.log(
        JSON.stringify({
          message: `ai studio: ${job.kind} done`,
          level: "info",
          event: "ai studio",
          seconds: ending.seconds,
          cost: ending.cost,
        }),
      );
    }
  }
  return ran;
}

/** Looks for work every few seconds in its lanes; answers a stop that waits for them. */
export function startStudio(studio: Studio, every = 10_000): () => Promise<void> {
  let stopped = false;
  const lanes = Array.from({ length: LANES }, () => {
    let wake = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = (async () => {
      while (!stopped) {
        await workStudio(studio, {}, () => stopped).catch((error) =>
          warn("ai studio: work", error),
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

/**
 * What a sound's samples taught, a line each: what was brought, kept or let go by what it was made
 * of, and each change asked for once, though two samples came of it.
 */
export function learnedOf(
  samples: ReadonlyArray<
    Pick<Row<"music_samples">, "added" | "kept" | "let_go" | "note" | "styles">
  >,
): string[] {
  const lines = samples.flatMap(({ added, kept, let_go, note, styles }) => {
    const made = styles.join("; ");
    return [
      let_go
        ? `Let go: ${made}`
        : added
          ? `A recording of the team's own${kept ? ", kept as what the sound should be" : ""}. Heard in it: ${made}`
          : kept
            ? `Kept as right: ${made}`
            : "",
      note ? `Asked to change: ${note}` : "",
    ].filter(Boolean);
  });
  return [...new Set(lines)].slice(0, 12);
}

const SOUND = "artist, work, description, wanted, refused, tempo_low, tempo_high, look";

/** The studio through the service role. */
export function studioIn(db: Db): Studio {
  const must = <T>(
    what: string,
    r: { data: T; error: { message: string } | null },
  ): NonNullable<T> => {
    if (r.error) throw new Error(`${what}: ${r.error.message}`);
    if (r.data === null || r.data === undefined) {
      throw new Error(`${what}: not found`);
    }
    return r.data;
  };
  const passage = async (from: string, to: string) => {
    const ends = must(
      "the verses",
      await db.from("quran_verses").select("verse_id, verse_index").in("verse_id", [from, to]),
    ).map((v) => v.verse_index);
    const verses = must(
      "the verses",
      await db
        .from("quran_verses")
        .select("verse_id, english")
        .gte("verse_index", Math.min(...ends))
        .lte("verse_index", Math.max(...ends))
        .order("verse_index")
        .limit(MOST_VERSES + 1),
    );
    if (verses.length > MOST_VERSES) {
      throw new Error(`The passage is longer than ${MOST_VERSES} verses.`);
    }
    // The translation's footnote mark says nothing to a composer.
    return verses.map((v) => `${v.verse_id} ${v.english.replace(/±/gu, "")}`).join("\n");
  };
  /** What a track is held to: the kept sample it was given, where it is fullest. */
  const heldTo = async (sample: string | null): Promise<Reference | null> => {
    if (!sample) return null;
    const { data, error } = await db
      .from("music_samples")
      .select("song_id, seconds, peaks")
      .eq("id", sample)
      .eq("kept", true)
      .maybeSingle();
    if (error) throw new Error(`the kept sample: ${error.message}`);
    return data?.song_id ? referenceIn(data.song_id, Number(data.seconds), data.peaks) : null;
  };
  /**
   * The cover others in the sound are drawn beside: its first live track's, where that was drawn
   * here, since one a person added says nothing of the look.
   */
  const drawnIn = async (sound: string, track: string): Promise<Picture | null> => {
    const { data: first, error: failed } = await db
      .from("music_tracks")
      .select("cover_path, covers:music_covers(path), piece:music_pieces!inner(sound_id)")
      .eq("piece.sound_id", sound)
      .eq("published", true)
      .neq("id", track)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (failed) throw new Error(`the sound's covers: ${failed.message}`);
    const path = first?.cover_path;
    if (!path || !first.covers.some((c) => c.path === path)) return null;
    const { data, error } = await db.storage.from(MUSIC).download(path);
    if (error) throw new Error(`the sound's first cover: ${error.message}`);
    return { bytes: new Uint8Array(await data.arrayBuffer()), type: data.type };
  };
  return {
    async claim() {
      const { data, error } = await db.rpc("claim_music_job", {
        p_dollars: SCORE_DOLLARS,
        p_width: WIDTH,
      });
      if (error) throw new Error(`claiming a music job: ${error.message}`);
      return (data as { id: string | null } | null)?.id ? (data as unknown as MusicJob) : null;
    },
    async finish(id, { status, detail, seconds, cost, made }) {
      const { data, error } = await db.rpc("finish_music_job", {
        p_id: id,
        p_status: status,
        p_detail: detail.slice(0, 4000),
        p_seconds: seconds,
        p_cost: Math.round(cost * 10_000) / 10_000,
        ...(made ? { p_made: json(made) } : {}),
      });
      if (error) throw new Error(`finishing music job ${id}: ${error.message}`);
      return data === true;
    },
    async prompts() {
      return promptBodies(
        must(
          "the prompts",
          await db.from("ai_prompts").select("id, body").or("id.like.music-*,id.like.artwork-*"),
        ),
      );
    },
    async sound(id) {
      const [sound, samples] = await Promise.all([
        db.from("music_sounds").select(SOUND).eq("id", id).single(),
        db
          .from("music_samples")
          .select("added, kept, let_go, note, styles")
          .eq("sound_id", id)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);
      return {
        sound: must("the sound", sound),
        learned: learnedOf(must("its samples", samples)),
      };
    },
    async line(track) {
      const p = must(
        "the line",
        await db
          .from("music_pieces")
          .select("said, passage_from, passage_to, sung, words, sound:music_sounds(artist, work)")
          .eq("track_id", track)
          .single(),
      );
      return {
        said: p.said,
        follows: p.sound ?? FREESTYLE,
        from: p.passage_from,
        to: p.passage_to,
        sung: p.sung,
        words: p.words,
      };
    },
    async holds(from, to) {
      const verses = must(
        "the verses",
        await db.from("quran_verses").select("verse_id, verse_index").in("verse_id", [from, to]),
      );
      const at = (key: string) => verses.find((v) => v.verse_id === key)?.verse_index ?? -1;
      const [first, last] = [at(from), at(to)];
      return first >= 0 && last >= first && last - first < MOST_VERSES;
    },
    async piece(track) {
      const p = must(
        "the piece",
        await db
          .from("music_pieces")
          .select(
            `said, brief, passage_from, passage_to, sung, voice, words, seconds, score, sound_id, sample_id, sound:music_sounds(${SOUND}), track:music_tracks(title)`,
          )
          .eq("track_id", track)
          .single(),
      );
      if (!p.brief) {
        throw new Error("The line has not been read yet.");
      }
      const [others, earlier, held] = await Promise.all([
        p.sound_id
          ? db
              .from("music_pieces")
              .select("score, track:music_tracks(title)")
              .eq("sound_id", p.sound_id)
              .neq("track_id", track)
              .not("score", "is", null)
              .order("created_at", { ascending: false })
              .limit(12)
          : { data: [], error: null },
        db
          .from("music_takes")
          .select(
            "id, note, let_go, score, piece:music_pieces!music_takes_track_id_fkey!inner(sound_id, take_id, track:music_tracks(published))",
          )
          // Without a sound to learn of, only the track's own takes say what the team wants.
          .eq(p.sound_id ? "piece.sound_id" : "track_id", p.sound_id ?? track)
          .order("created_at", { ascending: false })
          .limit(40),
        heldTo(p.sample_id),
      ]);
      const score = p.score as unknown as Score | null;
      return {
        score,
        held,
        asked: {
          sound: p.sound ?? FREESTYLE,
          title: p.track.title,
          brief: p.brief,
          said: p.said,
          passage:
            p.passage_from && p.passage_to ? await passage(p.passage_from, p.passage_to) : "",
          sung: p.sung === true,
          // Once written, the score says who sings: it may have been changed in words since.
          voice: score ? (score.voice ?? null) : isVoice(p.voice) ? p.voice : null,
          alone: isVoice(p.voice) && (!score || score.voice === p.voice),
          words: p.words,
          seconds: p.seconds,
          before: score,
          others: must("the sound's other pieces", others).map((o) => {
            const { idea, key, tempo } = o.score as unknown as Score;
            return `"${o.track.title}", ${key}, ${tempo} BPM: ${idea}`;
          }),
          learned: must("earlier takes", earlier)
            .flatMap((t) => {
              const { idea } = t.score as unknown as Score;
              return [
                t.piece.take_id === t.id && t.piece.track.published
                  ? `Chosen for listeners: ${idea}`
                  : "",
                t.let_go ? `Let go: ${idea}` : "",
                t.note ? `Asked to change: ${t.note}` : "",
              ].filter(Boolean);
            })
            .slice(0, 12),
        },
      };
    },
    async take(id) {
      const t = must(
        "the take",
        await db.from("music_takes").select("score, song_id, seconds").eq("id", id).single(),
      );
      return {
        score: t.score as unknown as Score,
        song_id: t.song_id,
        seconds: Number(t.seconds),
      };
    },
    async cover(track) {
      const [found, covers] = await Promise.all([
        db
          .from("music_tracks")
          .select(
            "title, piece:music_pieces(brief, score, passage_from, passage_to, sound:music_sounds(id, look))",
          )
          .eq("id", track)
          .single(),
        db
          .from("music_covers")
          .select("subject")
          .eq("track_id", track)
          .order("created_at", { ascending: false })
          .limit(6),
      ]);
      const t = must("the track", found);
      const p = t.piece;
      const idea = (p?.score as unknown as Score | null)?.idea;
      const verses =
        p?.passage_from && p.passage_to ? await passage(p.passage_from, p.passage_to) : "";
      return {
        about: [
          `The cover of a track of music, "${t.title}"`,
          p?.brief && `Brief: ${p.brief}`,
          idea && `Its idea: ${idea}`,
          verses && `The verses it begins from:\n${verses.slice(0, 6000)}`,
        ]
          .filter(Boolean)
          .join("\n"),
        look: p?.sound?.look ?? "",
        drawn: must("the covers", covers).map((c) => c.subject),
        beside: p?.sound ? await drawnIn(p.sound.id, track) : null,
      };
    },
    async reciter(id, standard) {
      const [all, pictures] = await Promise.all([
        // As they were added, so a new one never changes the color of those before it.
        db.from("quran_reciters").select("id, gender").order("created_at").order("id"),
        db
          .from("quran_reciter_pictures")
          .select("subject, note, path, reciter, of:quran_reciters!inner(picture_path)")
          .order("created_at"),
      ]);
      const reciters = must("the reciters", all);
      const place = reciters.findIndex((r) => r.id === id);
      const voice = reciters[place]?.gender;
      if (voice === undefined) throw new Error("The reciter is gone.");
      // The first worn of the standard as it stands: one drawn from an older wording, or changed by a
      // note, would hand its own look to every one after it.
      const first = must("the reciters' pictures", pictures).find(
        (p) =>
          p.reciter !== id &&
          p.of.picture_path === p.path &&
          !p.note &&
          isReciterScene(standard, p.subject),
      );
      const beside = first ? await db.storage.from(RECITERS).download(first.path) : null;
      if (beside?.error) throw new Error(`the first reciter's picture: ${beside.error.message}`);
      return {
        // Never the name, which would draw the person.
        voice,
        place,
        beside: beside?.data
          ? { bytes: new Uint8Array(await beside.data.arrayBuffer()), type: beside.data.type }
          : null,
      };
    },
    async fetch({ bucket, path }) {
      const { data, error } = await db.storage.from(bucket).download(path);
      if (error) throw new Error(`the recording: ${error.message}`);
      return data;
    },
    async store({ bucket, path }, bytes, type) {
      const { error } = await db.storage.from(bucket).upload(path, bytes, {
        contentType: type,
      });
      if (error) throw new Error(`keeping the file: ${error.message}`);
    },
    async discard({ bucket, path }) {
      const { error } = await db.storage.from(bucket).remove([path]);
      if (error) warn("ai studio: discarding a file", error);
    },
  };
}
