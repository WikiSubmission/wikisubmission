"use server";

// Music's saves. The database checks the music's grant again on every one, and an admin's role on
// the limits. Each answers null once it is kept, or the reason a person reads.

import { isUuid } from "@ws/db";
import { changedParts, isVoice, slug } from "@ws/db/contract";
import { GEOMETRY_KINDS, GEOMETRY_TONES, geometryFor } from "@ws/ui";
import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import { GONE, NOT_YOURS, type Refusal, refusalOf } from "../../../../lib/dashboard/refusals";
import { tabById, toolById } from "../../../../lib/dashboard/tools";
import { MUSIC_BUCKET, RIGHTS } from "../../../../lib/music";
import {
  amountIn,
  dayIn,
  type Field,
  type Follows,
  isField,
  partAgain,
  partFollows,
  partFrom,
  partSet,
  passageIn,
  putBack,
  type Score,
  type Settings,
  saidIn,
  sameMusic,
  scorePasted,
  singing,
  stylesIn,
  sungAlike,
  TAKES_BUCKET,
  tempoIn,
  wordsOf,
} from "./music";
import type { Drawing } from "./reads";

type Why = string | null;
type Made<T> = T | { error: string };

/** The database's refusals, in the dashboard's words. */
const REFUSALS: ReadonlyArray<Refusal> = [
  ["once its file is in", "Add the recording first."],
  ["once its rights are said", "Say why it may be shared first."],
  ["named in the note", "Name who gave permission, or the license."],
  ["an artist with tracks stays", "Their tracks need another artist first."],
  ["a track is by someone", "Say who it is by first."],
  ["credited once", "That artist is credited already."],
  ["featured once it is published", "Make it live first."],
  ["unpublished before it is removed", "Take it down first."],
  ["the cover a track wears stays", "Choose another cover first."],
  ["music_sounds_name", "There is a preset for that already."],
  ["a sound with tracks stays", "It has tracks, so it stays."],
  ["no copy of this sample", "ElevenLabs has no copy of this sample, so it cannot be kept."],
  ["says what is heard in it first", "Say what to change, so it is written first."],
  ["passage_from_fkey", "There is no such verse."],
  ["passage_to_fkey", "There is no such verse."],
  ["the line is being read", "It is still being read. Try again in a moment."],
  ["the score comes first", "It is still being written."],
  ["a take is being recorded", "One is being recorded. Hear it first."],
  ["kept no copy", "One part of this take cannot be made again. Say it of the whole track."],
  ["words_check", "The lyrics are at most 4,000 characters."],
  ["the take listeners hear stays", "Listeners hear this take, so it stays."],
  ["only an admin", "Only an admin sets the limits."],
  NOT_YOURS,
  GONE,
];

/** What went wrong in the words a person reads, or null once it is kept and the section read again. */
function ended(error: { message: string } | null): Why {
  if (!error) {
    revalidatePath(tabById("music").href, "layout");
    return null;
  }
  const known = refusalOf(error, REFUSALS);
  if (!known) console.error("music:", error);
  return known ?? NOT_SAVED_SHORT;
}

const gate = () => requireViewer(toolById("music").minimum);
type Patch = Record<string, unknown>;

/** Words of at most `max` characters, trimmed, or what is wrong with them. */
function words(value: unknown, max: number, needed: string | null): string | { error: string } {
  if (typeof value !== "string") return { error: NOT_SAVED_SHORT };
  const v = value.trim();
  if (needed && !v) return { error: needed };
  if (v.length > max) return { error: `At most ${max.toLocaleString("en-US")} characters.` };
  return v;
}

async function save(
  fn: "save_music_track" | "save_music_artist" | "save_music_genre" | "save_music_sound",
  id: string | null,
  patch: Patch,
): Promise<Made<{ id: string }>> {
  const { data, error } = await (await authClient()).rpc(fn, {
    // A new record has no id yet.
    p_id: id as string,
    p_patch: patch as never,
  });
  const failed = ended(error);
  return failed || !data ? { error: failed ?? NOT_SAVED_SHORT } : { id: data };
}
const saved = async (...args: Parameters<typeof save>): Promise<Why> => {
  const made = await save(...args);
  return "error" in made ? made.error : null;
};

async function savePiece(track: string, patch: Patch): Promise<Why> {
  const { error } = await (await authClient()).rpc("save_music_piece", {
    p_track: track,
    p_patch: patch as never,
  });
  return ended(error);
}

/** Removes a file the bucket no longer needs; one left behind is only space. */
async function discard(bucket: string, paths: string[]) {
  if (!paths.length) return;
  const { error } = await (await authClient()).storage.from(bucket).remove(paths);
  if (error) console.error(`music: ${paths.join(", ")} not removed`, error);
}

/* A track begun */

/** The team's own name, which every new track starts with. */
const OURS = { name: "WikiSubmission", slug: "wikisubmission" };

async function ourselves(): Promise<Made<{ id: string }>> {
  const { data } = await (await authClient())
    .from("music_artists")
    .select("id")
    .eq("slug", OURS.slug)
    .maybeSingle();
  return data ?? save("save_music_artist", null, OURS);
}

/** Settings as the page sent them, or what is wrong with them. */
function settingsIn(asked: Settings): Settings | { error: string } {
  const title = words(asked?.title, 200, null);
  if (typeof title !== "string") return title;
  const sung = words(asked.words, 4000, null);
  if (typeof sung !== "string") return sung;
  const sings = asked.sung === true;
  const { seconds, voice } = asked;
  if (voice !== null && !isVoice(voice)) return { error: NOT_SAVED_SHORT };
  if (seconds !== null && (!Number.isInteger(seconds) || seconds < 30 || seconds > 600))
    return { error: "From 30 seconds to 10 minutes." };
  return {
    title,
    sung: sings,
    voice: sings ? voice : null,
    words: sings ? sung : "",
    seconds,
  };
}

/**
 * The track a prompt asks for, in the sound chosen or, with none, as the prompt alone says, drafted as
 * it is set; a person reads the draft before any of it is recorded. The prompt leads and a title only names; lyrics alone are enough to say what it is.
 */
export async function startTrack(
  typed: unknown,
  sound: unknown,
  asked: Settings,
): Promise<Made<{ id: string; title: string }>> {
  await gate();
  if (typeof typed !== "string" || (sound !== null && !isUuid(sound)))
    return { error: NOT_SAVED_SHORT };
  const set = settingsIn(asked);
  if ("error" in set) return set;
  const said = saidIn(typed, set.words);
  if ("error" in said) return said;
  const by = await ourselves();
  if ("error" in by) return by;
  const title = set.title || said.title;
  const started = await (await authClient()).rpc("start_music_track", {
    p_said: said.said,
    p_title: title,
    p_slug: slug(title) || "track",
    p_named: set.title !== "",
    p_artist: by.id,
    ...(sound ? { p_sound: sound as string } : {}),
    ...(said.passage ? { p_from: said.passage.from, p_to: said.passage.to } : {}),
    p_sung: said.words ? true : set.sung,
    p_words: said.words,
    ...(set.voice ? { p_voice: set.voice } : {}),
    ...(set.seconds === null ? {} : { p_seconds: set.seconds }),
  });
  const failed = ended(started.error);
  return failed || !started.data
    ? { error: failed ?? NOT_SAVED_SHORT }
    : { id: started.data, title };
}

/**
 * A track for a recording someone brings, named for its file and credited to us until another artist is
 * chosen; the browser then sends the file.
 */
export async function addTrack(title: unknown): Promise<Made<{ id: string }>> {
  await gate();
  const t = words(title, 200, "The track's title.");
  if (typeof t !== "string") return t;
  const by = await ourselves();
  if ("error" in by) return by;
  return save("save_music_track", null, { title: t, slug: slug(t) || "track", artists: [by.id] });
}

/* A track changed */

const TRACK_FACTS: Record<string, (value: string) => Patch | string> = {
  title: (v) => {
    const t = words(v, 200, "A track needs a title.");
    // Its address goes by its name, and the one it had still leads to it.
    return typeof t === "string" ? { title: t, slug: slug(t) || "track" } : t.error;
  },
  genre: (v) => (isUuid(v) ? { genre_id: v } : "Choose a genre."),
  released: (v) => {
    const day = dayIn(v);
    return day ? { released: day } : "A day such as May 1, 2024.";
  },
  rights: (v) =>
    RIGHTS.some((r) => r.value === v) ? { rights: v } : "Choose why it may be shared.",
  note: (v) => {
    const t = words(v, 1000, "Name who gave permission, or the license.");
    return typeof t === "string" ? { rights_note: t } : t.error;
  },
};

/** One fact of a track. */
export async function setTrack(id: string, fact: string, value: string): Promise<Why> {
  await gate();
  if (!isUuid(id) || typeof value !== "string" || !Object.hasOwn(TRACK_FACTS, fact))
    return NOT_SAVED_SHORT;
  const patch = TRACK_FACTS[fact]?.(value) ?? NOT_SAVED_SHORT;
  return typeof patch === "string" ? patch : saved("save_music_track", id, patch);
}

/** Who a track is by: artists already here, in order, or a new one by name in place of them. */
export async function setBy(id: string, by: string[] | { name: string }): Promise<Why> {
  await gate();
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  if (Array.isArray(by))
    return by.length && by.every((a) => isUuid(a))
      ? saved("save_music_track", id, { artists: by })
      : NOT_SAVED_SHORT;
  const n = words(by.name, 120, "The artist's name.");
  if (typeof n !== "string") return n.error;
  // The same name said again is the same artist, not a second one.
  const { data: here } = await (await authClient())
    .from("music_artists")
    .select("id")
    .ilike("name", n.replace(/[\\%_]/gu, "\\$&"))
    .maybeSingle();
  const artist =
    here ?? (await save("save_music_artist", null, { name: n, slug: slug(n) || "artist" }));
  return "error" in artist ? artist.error : saved("save_music_track", id, { artists: [artist.id] });
}

/**
 * A track's recording, sent to the bucket from the browser: its place there and its length, read
 * from the file. The recording it replaces stays in the bucket, as media is kept; a file no track
 * names is a sweep's to remove.
 */
export async function setTrackFile(id: string, path: string, seconds: number): Promise<Why> {
  await gate();
  if (!isUuid(id) || !String(path).startsWith(`tracks/${id}/`) || !(seconds > 0))
    return NOT_SAVED_SHORT;
  return saved("save_music_track", id, {
    audio_path: path,
    duration: Math.max(1, Math.round(seconds)),
  });
}

/** A track's cover, one drawn for it or sent from the browser, or none. */
export async function setTrackCover(id: string, path: string): Promise<Why> {
  await gate();
  if (!isUuid(id) || (path !== "" && !String(path).startsWith(`tracks/${id}/`)))
    return NOT_SAVED_SHORT;
  return saved("save_music_track", id, { cover_path: path });
}

/** A cover drawn for a track that it does not wear, removed with its file. */
export async function removeCover(cover: string): Promise<Why> {
  await gate();
  if (!isUuid(cover)) return "Not removed.";
  const { data: path, error } = await (await authClient()).rpc("remove_music_cover", {
    p_cover: cover,
  });
  const failed = ended(error);
  if (!failed && path) await discard(MUSIC_BUCKET, [path]);
  return failed;
}

/**
 * A track's lyrics: what listeners read, and what its next take is held to. The score sings them at
 * once where they still fall into its parts.
 */
export async function setTrackWords(id: string, typed: string): Promise<Why> {
  await gate();
  const lyrics = words(typed, 20000, null);
  if (!isUuid(id) || typeof lyrics !== "string")
    return typeof lyrics === "string" ? NOT_SAVED_SHORT : lyrics.error;
  const { data } = await (await authClient())
    .from("music_pieces")
    .select("score, sung, words, track:music_tracks(published)")
    .eq("track_id", id)
    .maybeSingle();
  // A live track's are what listeners read, and say nothing of another take until one is asked for.
  if ((data?.sung || data?.words) && !data.track.published) {
    const score = data.score ? singing(data.score as unknown as Score, lyrics) : null;
    const failed = await savePiece(id, { words: lyrics, ...(score ? { score } : {}) });
    if (failed) return failed;
  }
  return saved("save_music_track", id, { lyrics });
}

/** Whether a live track leads Music's Featured row. */
export async function setFeatured(id: string, next: boolean): Promise<Why> {
  await gate();
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  return saved("save_music_track", id, { featured: next === true });
}

const today = () => new Date().toISOString().slice(0, 10);

/**
 * A track made live: one with a recording of its own as it is, and one the studio makes with the
 * take chosen, whose file is copied to the music's bucket. It takes the take's words unless a
 * person has written others, and today where it has no day.
 */
export async function makeLive(id: string, take: string | null): Promise<Why> {
  await gate();
  if (!isUuid(id) || (take !== null && !isUuid(take))) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { data: track } = await db
    .from("music_tracks")
    .select("lyrics, released")
    .eq("id", id)
    .maybeSingle();
  if (!track) return "Gone since the page was drawn.";
  if (!take)
    return saved("save_music_track", id, {
      published: true,
      ...(track.released ? {} : { released: today() }),
    });
  const { data: takes } = await db
    .from("music_takes")
    .select("id, audio_path, score")
    .eq("track_id", id);
  const chosen = takes?.find((t) => t.id === take);
  if (!chosen) return "Gone since the page was drawn.";
  const path = `tracks/${id}/${crypto.randomUUID()}.mp3`;
  const copied = await db.storage
    .from(TAKES_BUCKET)
    .copy(chosen.audio_path, path, { destinationBucket: MUSIC_BUCKET });
  if (copied.error) {
    console.error("music: a take was not copied", copied.error);
    return "The recording was not copied. Try again.";
  }
  // Lyrics that are some take's own words follow the take; words a person wrote stay.
  const own = (takes ?? []).some((t) => wordsOf(t.score as unknown as Score) === track.lyrics);
  const { error } = await db.rpc("make_music_live", {
    p_track: id,
    p_take: take,
    p_audio: path,
    p_lyrics: track.lyrics && !own ? track.lyrics : wordsOf(chosen.score as unknown as Score),
  });
  return ended(error);
}

/** A track no longer heard, or heard again, back among the featured where it stood there. */
export async function setHeard(id: string, next: boolean, featured = false): Promise<Why> {
  await gate();
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  return saved("save_music_track", id, {
    published: next === true,
    ...(next === true && featured === true ? { featured: true } : {}),
  });
}

/**
 * A track removed, with its takes. The database removes only a track listeners do not hear, so a
 * live one is taken down first, in the same step: the person confirmed removing it. Its recording
 * and covers stay in the bucket, as media is kept.
 */
export async function removeTrack(id: string): Promise<Why> {
  await gate();
  if (!isUuid(id)) return "Not removed.";
  const db = await authClient();
  const [{ data: track }, { data: takes }] = await Promise.all([
    db.from("music_tracks").select("published").eq("id", id).maybeSingle(),
    db.from("music_takes").select("audio_path").eq("track_id", id),
  ]);
  if (track?.published) {
    const failed = await saved("save_music_track", id, { published: false });
    if (failed) return failed;
  }
  const { error } = await db.rpc("remove_music_track", { p_id: id });
  const failed = ended(error);
  if (!failed)
    await discard(
      TAKES_BUCKET,
      (takes ?? []).map((t) => t.audio_path),
    );
  return failed;
}

/* How the studio makes a track */

type Request =
  /** Written again, `from` a take where that is what is heard and changed. */
  | { kind: "score"; note: string; from?: string | undefined }
  /**
   * Recorded: whole, `from` a take, of which only what differs is made again, or `again`, a take
   * performed once more as it was written.
   */
  | { kind: "take"; from?: string | undefined; again?: string | undefined }
  | { kind: "cover"; note: string };

/** What is asked for in the Line on a track's page. */
export async function request(track: string, asked: Request): Promise<Why> {
  await gate();
  if (!isUuid(track)) return NOT_SAVED_SHORT;
  const note = "note" in asked ? words(asked.note, 2000, null) : "";
  if (typeof note !== "string") return note.error;
  const from = "from" in asked ? asked.from : undefined;
  if (from !== undefined && !isUuid(from)) return NOT_SAVED_SHORT;
  // The score a track holds is its newest, which is not the take a person went back to.
  const base = asked.kind === "score" ? from : asked.kind === "take" ? asked.again : undefined;
  if (base !== undefined && !isUuid(base)) return NOT_SAVED_SHORT;
  const db = await authClient();
  if (base) {
    const [{ data: take }, { data: piece }] = await Promise.all([
      db.from("music_takes").select("score").eq("id", base).eq("track_id", track).maybeSingle(),
      db
        .from("music_pieces")
        .select("words, track:music_tracks(lyrics, published)")
        .eq("track_id", track)
        .maybeSingle(),
    ]);
    if (!take || !piece) return "Gone since the page was drawn.";
    const score = take.score as unknown as Score;
    // It sings what this take does, not what was given for another, unless others wait to be sung.
    const waiting = piece.track.published ? "" : piece.track.lyrics;
    const failed = await savePiece(track, {
      score,
      ...(piece.words ? { words: waiting || wordsOf(score) } : {}),
    });
    if (failed) return failed;
  }
  const { error } = await db.rpc("request_music_job", {
    p_track: track,
    p_kind: asked.kind,
    p_note: note,
    ...(asked.kind === "take" && from ? { p_take: from } : {}),
  });
  return ended(error);
}

/**
 * Another take drafted as it is set, from the one it starts from. Where nothing changed the take's own
 * score is recorded once more; where only the lyrics did, line for line, that score with them is the
 * draft; otherwise it is written again from that score.
 */
export async function remake(
  track: string,
  from: string | null,
  asked: Settings & { sound: string | null; verses: string; note: string },
): Promise<Why> {
  await gate();
  if (!isUuid(track) || (from !== null && !isUuid(from)) || (asked?.sound && !isUuid(asked.sound)))
    return NOT_SAVED_SHORT;
  const set = settingsIn(asked);
  if ("error" in set) return set.error;
  const note = words(asked.note, 2000, null);
  if (typeof note !== "string") return note.error;
  const verses = asked.verses?.trim() ? passageIn(asked.verses) : null;
  if (verses && "error" in verses) return verses.error;
  const db = await authClient();
  const [{ data: piece }, { data: take }] = await Promise.all([
    db
      .from("music_pieces")
      .select(
        "sound_id, passage_from, passage_to, voice, words, score, track:music_tracks(lyrics, published)",
      )
      .eq("track_id", track)
      .maybeSingle(),
    from
      ? db.from("music_takes").select("score").eq("id", from).eq("track_id", track).maybeSingle()
      : { data: null },
  ]);
  if (!piece || (from && !take)) return "Gone since the page was drawn.";
  const score = (take?.score ?? piece.score) as unknown as Score | null;
  const was = wordsOf(score);
  // One the draft settled by itself is not kept as chosen until it is changed.
  const resung = set.sung && set.voice !== ((score ? score.voice : piece.voice) ?? null);
  const stands =
    score !== null &&
    !note &&
    !resung &&
    asked.sound === piece.sound_id &&
    (!verses || (verses.from === piece.passage_from && verses.to === piece.passage_to)) &&
    set.sung === (was !== "") &&
    (set.seconds === null || set.seconds === score.sections.reduce((all, s) => all + s.seconds, 0));
  const kept = !stands
    ? null
    : set.words === was
      ? score
      : set.words
        ? singing(score, set.words)
        : null;
  // The voice chosen stands in the score it is written again from.
  const { voice: _, ...unvoiced } = score ?? ({} as Score);
  const before =
    score && resung ? { ...unvoiced, ...(set.voice ? { voice: set.voice } : {}) } : score;
  const failed = await savePiece(track, {
    sound_id: asked.sound,
    ...(resung ? { voice: set.voice } : {}),
    ...(verses ? { passage_from: verses.from, passage_to: verses.to } : {}),
    sung: set.sung,
    // The score's own words left as they are were not given by anyone to be held to; where some were,
    // these take their place, or those given for an earlier take would be sung again.
    ...(!set.sung || set.words !== was || piece.words ? { words: set.words } : {}),
    seconds: set.seconds,
    ...(kept || before ? { score: kept ?? before } : {}),
  });
  if (failed) return failed;
  // The page shows them until the draft that sings them is written, and as they were if it is not.
  const shown = kept || set.words === was ? "" : set.words;
  if (!piece.track.published && piece.track.lyrics !== shown) {
    const unsaved = await saved("save_music_track", track, { lyrics: shown });
    if (unsaved) return unsaved;
  }
  if (!kept)
    return request(track, {
      kind: "score",
      // Told only of a note, it would keep the music it has.
      note:
        score && asked.sound !== piece.sound_id
          ? ["In another preset, so its music is new.", note].filter(Boolean).join(" ")
          : note,
    });
  return score && sameMusic(kept, score) ? request(track, { kind: "take" }) : null;
}

/** A draft as it stands, from the database, with the takes made before it. */
async function draftOf(track: string) {
  const { data } = await (await authClient())
    .from("music_tracks")
    .select(
      "published, lyrics, piece:music_pieces(score, words, take_id, takes:music_takes!music_takes_track_id_fkey(id, score, created_at))",
    )
    .eq("id", track)
    .maybeSingle();
  return data?.piece ? { ...data, piece: data.piece } : null;
}

/** The score put on a track by hand; lyrics given before, or changed on the page, follow it. */
async function putScore(
  track: string,
  score: Score,
  { published, lyrics, piece }: NonNullable<Awaited<ReturnType<typeof draftOf>>>,
): Promise<Why> {
  const sings = wordsOf(score);
  const failed = await savePiece(track, {
    score,
    sung: sings !== "",
    ...(piece.words ? { words: sings } : {}),
  });
  if (failed || published || !lyrics) return failed;
  return saved("save_music_track", track, { lyrics: "" });
}

/** The lyrics, the direction or the length of one part of a draft, set by a person. */
export async function setPart(
  track: string,
  at: number,
  field: Field,
  typed: string,
): Promise<Why> {
  await gate();
  const text = words(typed, 8000, null);
  if (!isUuid(track) || !isField(field) || !Number.isInteger(at)) return NOT_SAVED_SHORT;
  if (typeof text !== "string") return text.error;
  const draft = await draftOf(track);
  if (!draft?.piece.score) return "Gone since the page was drawn.";
  const score = partSet(draft.piece.score as unknown as Score, at, field, text);
  return "error" in score ? score.error : putScore(track, score, draft);
}

/**
 * The lyrics, the direction or the length of one part of a take, changed beside its recording. What comes of it is
 * a draft of that take with every other part as it was, or the draft there is with this in it. Music
 * left empty goes back to the take's.
 */
export async function setTakePart(
  track: string,
  take: string,
  at: number,
  field: Field,
  typed: string,
): Promise<Why> {
  await gate();
  const text = words(typed, 8000, null);
  if (!isUuid(track) || !isUuid(take) || !isField(field)) return NOT_SAVED_SHORT;
  if (typeof text !== "string") return text.error;
  return changeTake(track, take, (base, from) =>
    field === "sound" && !text ? putBack(base, from, field, at) : partSet(base, at, field, text),
  );
}

/**
 * A take's score brought back as one text, whole or only the parts rewritten, each put in its place in
 * the draft at once.
 */
export async function pasteParts(track: string, take: string, typed: string): Promise<Why> {
  await gate();
  const text = words(typed, 60_000, "There is nothing to paste.");
  if (!isUuid(track) || !isUuid(take)) return NOT_SAVED_SHORT;
  if (typeof text !== "string") return text.error;
  return changeTake(track, take, (base) => scorePasted(text, base));
}

/** One part of a take to be recorded again as it is written; it waits in the draft as a change does. */
export async function recordAgain(track: string, take: string, at: number): Promise<Why> {
  await gate();
  if (!isUuid(track) || !isUuid(take) || !Number.isInteger(at)) return NOT_SAVED_SHORT;
  return changeTake(track, take, (base) => partAgain(base, at, Date.now()));
}

/**
 * One part of a take to be recorded again from a place in it, with what comes before kept as it is.
 * `lines` is how many of its lines are sung by then, or null to go by where the place is.
 */
export async function recordFrom(
  track: string,
  take: string,
  at: number,
  seconds: number,
  lines: number | null,
): Promise<Why> {
  await gate();
  if (!isUuid(track) || !isUuid(take) || !Number.isInteger(at) || !Number.isFinite(seconds))
    return NOT_SAVED_SHORT;
  if (lines !== null && !Number.isInteger(lines)) return NOT_SAVED_SHORT;
  return changeTake(track, take, (base, from) =>
    partFrom(base, from, at, seconds, lines, Date.now()),
  );
}

/** One part of a take to be played like another part of it, or by its own lines alone. */
export async function followPart(
  track: string,
  take: string,
  at: number,
  other: number | null,
): Promise<Why> {
  await gate();
  if (!isUuid(track) || !isUuid(take) || !Number.isInteger(at)) return NOT_SAVED_SHORT;
  if (other !== null && !Number.isInteger(other)) return NOT_SAVED_SHORT;
  return changeTake(track, take, (base) => partFollows(base, at, other));
}

/** A take changed into a draft, or the draft there is of it changed further. */
async function changeTake(
  track: string,
  take: string,
  change: (base: Score, from: Score) => Score | { error: string } | null,
): Promise<Why> {
  const draft = await draftOf(track);
  const from = draft?.piece.takes.find((t) => t.id === take)?.score as unknown as Score | undefined;
  if (!draft || !from) return "Gone since the page was drawn.";
  const stands = draft.piece.score as unknown as Score | null;
  const drafted =
    stands && !draft.piece.takes.some((t) => sameMusic(t.score as unknown as Score, stands));
  if (drafted && !changedParts(from, stands)) return "Change it in the draft, or let the draft go.";
  if (!drafted && !draft.published && draft.lyrics && !sungAlike(draft.lyrics, wordsOf(from)))
    return "The lyrics were changed. Draft a new take with them first.";
  const score = change(drafted ? stands : from, from);
  if (!score) return "Gone since the page was drawn.";
  if ("error" in score) return score.error;
  // It would leave no draft, and so look as if nothing had been saved.
  if (!drafted && draft.piece.takes.some((t) => sameMusic(t.score as unknown as Score, score)))
    return sameMusic(from, score)
      ? "It is already written that way. Re-record makes it again."
      : "Another take is already written that way.";
  return putScore(track, score, draft);
}

/**
 * The lyrics or the music of one part of a draft, or of every part, or both at once, put back as the
 * take has them, so that they are not recorded again.
 */
export async function keepRecorded(
  track: string,
  take: string,
  field: "words" | "sound" | "both",
  at: number | null,
): Promise<Why> {
  await gate();
  if (!isUuid(track) || !isUuid(take) || !["words", "sound", "both"].includes(field))
    return NOT_SAVED_SHORT;
  const draft = await draftOf(track);
  const from = draft?.piece.takes.find((t) => t.id === take);
  if (!draft?.piece.score || !from) return "Gone since the page was drawn.";
  const was = from.score as unknown as Score;
  const fields: Array<"words" | "sound"> = field === "both" ? ["sound", "words"] : [field];
  const score = fields.reduce<Score | null>(
    (now, one) => now && putBack(now, was, one, at),
    draft.piece.score as unknown as Score,
  );
  return score ? putScore(track, score, draft) : "Gone since the page was drawn.";
}

/**
 * The lyrics of a whole draft, written by a person: put where its parts sing them, or, where they no
 * longer fall into those parts, held to as the draft is written again around them.
 */
export async function setDraftWords(track: string, typed: string): Promise<Why> {
  await gate();
  const text = words(typed, 4000, "To have no one sing, ask for an instrumental below.");
  if (!isUuid(track)) return NOT_SAVED_SHORT;
  if (typeof text !== "string") return text.error;
  const draft = await draftOf(track);
  if (!draft?.piece.score) return "Gone since the page was drawn.";
  const score = singing(draft.piece.score as unknown as Score, text);
  if (score) return putScore(track, score, draft);
  const failed = await savePiece(track, { words: text, sung: true });
  return failed ?? request(track, { kind: "score", note: "" });
}

/** A draft let go: the track goes by the score of the take chosen, or of its latest. */
export async function dropDraft(track: string): Promise<Why> {
  await gate();
  if (!isUuid(track)) return NOT_SAVED_SHORT;
  const draft = await draftOf(track);
  const takes = [...(draft?.piece.takes ?? [])].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
  const take = takes.find((t) => t.id === draft?.piece.take_id) ?? takes[0];
  if (!draft || !take) return "Gone since the page was drawn.";
  return putScore(track, take.score as unknown as Score, draft);
}

/** What waits to be made of a track is no longer asked for; what is being made now finishes. */
export async function stopMaking(track: string): Promise<Why> {
  await gate();
  if (!isUuid(track)) return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("cancel_music_jobs", { p_track: track });
  return ended(error);
}

/** The take a track not yet live goes by. */
export async function chooseTake(track: string, take: string): Promise<Why> {
  await gate();
  if (!isUuid(track) || !isUuid(take)) return NOT_SAVED_SHORT;
  return savePiece(track, { take_id: take });
}

/** A take let go, which later scores in its sound learn from, or taken back. */
export async function letGo(take: string, gone: boolean): Promise<Why> {
  await gate();
  if (!isUuid(take)) return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("let_go_music_take", {
    p_take: take,
    p_gone: gone === true,
  });
  return ended(error);
}

/* Sounds */

/**
 * A sound begun from an artist, or one work of theirs: a drawing of its own, and the rest drafted by
 * SubmissionAI, with two samples to hear.
 */
export async function addSound(follows: Follows): Promise<Made<{ id: string }>> {
  await gate();
  const artist = words(follows?.artist, 80, "Say whose music it should follow.");
  if (typeof artist !== "string") return artist;
  const work = words(follows.work, 80, null);
  if (typeof work !== "string") return work;
  const { kind, tone } = geometryFor(`${artist} ${work}`);
  // Another of an artist's is known by the same picture.
  const { data: theirs } = await (await authClient())
    .from("music_sounds")
    .select("picture_path")
    .eq("artist", artist)
    .not("picture_path", "is", null)
    .limit(1);
  const made = await save("save_music_sound", null, {
    artist,
    work,
    pattern: kind,
    tone,
    picture_path: theirs?.[0]?.picture_path ?? null,
  });
  if ("error" in made) return made;
  const failed = await draftSound(made.id, "");
  return failed ? { error: failed } : made;
}

const SOUND_FACTS: Record<string, (value: string) => Patch | string> = {
  artist: (v) => {
    const n = words(v, 80, "A preset follows someone.");
    return typeof n === "string" ? { artist: n } : n.error;
  },
  work: (v) => {
    const n = words(v, 80, "Say which work.");
    return typeof n === "string" ? { work: n } : n.error;
  },
  description: (v) => {
    const t = words(v, 2000, null);
    return typeof t === "string" ? { description: t } : t.error;
  },
  wanted: (v) => styles("wanted", v),
  refused: (v) => styles("refused", v),
  tempo: (v) => {
    const t = tempoIn(v);
    return t
      ? { tempo_low: t.low, tempo_high: t.high }
      : "Slow, walking, quick or fast, or beats such as 60 to 80.";
  },
};
function styles(key: string, value: string): Patch | string {
  const list = stylesIn(value);
  if (list.length > 30) return "At most 30 of them.";
  if (list.some((l) => l.length > 200)) return "Each is at most 200 characters.";
  return { [key]: list };
}

/** One fact of a sound; an artist named otherwise is so in every one of their sounds. */
export async function setSound(id: string, fact: string, value: string): Promise<Why> {
  await gate();
  if (!isUuid(id) || typeof value !== "string" || !Object.hasOwn(SOUND_FACTS, fact))
    return NOT_SAVED_SHORT;
  const patch = SOUND_FACTS[fact]?.(value) ?? NOT_SAVED_SHORT;
  if (typeof patch === "string") return patch;
  if (fact !== "artist") return saved("save_music_sound", id, patch);
  return savedForArtist(id, patch);
}

/** What is true of the artist a sound follows, saved on every one of their sounds. */
async function savedForArtist(id: string, patch: Patch): Promise<Why> {
  const db = await authClient();
  const { data: sound } = await db.from("music_sounds").select("artist").eq("id", id).maybeSingle();
  if (!sound) return "Gone since the page was drawn.";
  const { data: theirs } = await db.from("music_sounds").select("id").eq("artist", sound.artist);
  for (const one of theirs ?? []) {
    const failed = await saved("save_music_sound", one.id, patch);
    if (failed) return failed;
  }
  return null;
}

/** A picture no sound is known by any more. */
async function discardPicture(path: string | null | undefined) {
  if (!path) return;
  const { count } = await (await authClient())
    .from("music_sounds")
    .select("id", { count: "exact", head: true })
    .eq("picture_path", path);
  if (count === 0) await discard(TAKES_BUCKET, [path]);
}

/** The picture of who a sound follows, sent from the browser, for every one of the artist's. */
export async function setSoundPicture(id: string, path: string): Promise<Why> {
  await gate();
  if (!isUuid(id) || !String(path).startsWith(`${id}/`)) return NOT_SAVED_SHORT;
  const { data: was } = await (await authClient())
    .from("music_sounds")
    .select("picture_path")
    .eq("id", id)
    .maybeSingle();
  const failed = await savedForArtist(id, { picture_path: path });
  if (!failed && was?.picture_path !== path) await discardPicture(was?.picture_path);
  return failed;
}

/** The drawing a sound is known by. */
export async function setSoundDrawing(id: string, { kind, tone }: Drawing): Promise<Why> {
  await gate();
  if (!isUuid(id) || !GEOMETRY_KINDS.includes(kind) || !GEOMETRY_TONES.includes(tone))
    return NOT_SAVED_SHORT;
  return saved("save_music_sound", id, { pattern: kind, tone });
}

/** A sound drafted again from whose work it follows and its samples, for a note, and two samples of it. */
export async function draftSound(id: string, note: string): Promise<Why> {
  await gate();
  const n = words(note, 2000, null);
  if (!isUuid(id) || typeof n !== "string") return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("request_music_sound", {
    p_sound: id,
    p_note: n,
  });
  return ended(error);
}

/** Two more samples of a sound as it stands. */
export async function moreSamples(id: string): Promise<Why> {
  await gate();
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("request_music_sample", { p_sound: id });
  return ended(error);
}

/** A recording of ours, sent to the sound's folder already, for the sound to be drafted from. */
export async function bringSample(id: string, path: string): Promise<Why> {
  await gate();
  if (!isUuid(id) || typeof path !== "string" || !path.startsWith(`${id}/`)) return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("add_music_sample", {
    p_sound: id,
    p_path: path,
  });
  if (error) await discard(TAKES_BUCKET, [path]);
  return ended(error);
}

/** A sample kept, beside any others, for the sound's tracks to follow; let go; or neither. */
export async function judgeSample(id: string, verdict: "kept" | "gone" | "open"): Promise<Why> {
  await gate();
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("judge_music_sample", {
    p_sample: id,
    p_verdict: verdict,
  });
  return ended(error);
}

export async function removeSound(id: string): Promise<Why> {
  await gate();
  if (!isUuid(id)) return "Not removed.";
  const db = await authClient();
  const { data: was } = await db
    .from("music_sounds")
    .select("picture_path, samples:music_samples(audio_path)")
    .eq("id", id)
    .maybeSingle();
  const { error } = await db.rpc("remove_music_sound", { p_id: id });
  if (!error) {
    await discard(
      TAKES_BUCKET,
      (was?.samples ?? []).map((s) => s.audio_path),
    );
    await discardPicture(was?.picture_path);
  }
  return ended(error);
}

/* Artists and genres */

/** A new artist or genre by its name. */
export async function addNamed(
  kind: "artist" | "genre",
  name: string,
): Promise<Made<{ id: string }>> {
  await gate();
  const n = words(name, kind === "artist" ? 120 : 60, "Say its name.");
  if (typeof n !== "string") return n;
  return save(kind === "artist" ? "save_music_artist" : "save_music_genre", null, {
    name: n,
    slug: slug(n) || kind,
  });
}

/** An artist's name, or the few words about them. */
export async function setArtist(id: string, fact: "name" | "bio", value: string): Promise<Why> {
  await gate();
  const v =
    fact === "name" ? words(value, 120, "An artist needs a name.") : words(value, 2000, null);
  if (!isUuid(id) || (fact !== "name" && fact !== "bio")) return NOT_SAVED_SHORT;
  return typeof v === "string" ? saved("save_music_artist", id, { [fact]: v }) : v.error;
}

/** An artist's picture, sent from the browser; the one it replaces is removed. */
export async function setArtistPicture(id: string, path: string): Promise<Why> {
  await gate();
  if (!isUuid(id) || !String(path).startsWith(`artists/${id}/`)) return NOT_SAVED_SHORT;
  const { data: was } = await (await authClient())
    .from("music_artists")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();
  const failed = await saved("save_music_artist", id, { image_path: path });
  if (!failed && was?.image_path && was.image_path !== path)
    await discard(MUSIC_BUCKET, [was.image_path]);
  return failed;
}

/** An artist removed, once no track is theirs, and their picture with them. */
export async function removeArtist(id: string): Promise<Why> {
  await gate();
  if (!isUuid(id)) return "Not removed.";
  const db = await authClient();
  const { data: was } = await db
    .from("music_artists")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();
  const { error } = await db.rpc("remove_music_artist", { p_id: id });
  const failed = ended(error);
  if (!failed && was?.image_path) await discard(MUSIC_BUCKET, [was.image_path]);
  return failed;
}

/** A genre's name. */
export async function setGenre(id: string, value: string): Promise<Why> {
  await gate();
  const n = words(value, 60, "A genre needs a name.");
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  return typeof n === "string" ? saved("save_music_genre", id, { name: n }) : n.error;
}

/** A genre removed; its tracks keep on with none. */
export async function removeGenre(id: string): Promise<Why> {
  await gate();
  if (!isUuid(id)) return "Not removed.";
  const { error } = await (await authClient()).rpc("remove_music_genre", { p_id: id });
  return ended(error);
}

/** The whole order of the artists or of the genres, as listeners browse them. */
export async function reorder(kind: "artists" | "genres", ids: string[]): Promise<Why> {
  await gate();
  if (
    (kind !== "artists" && kind !== "genres") ||
    !Array.isArray(ids) ||
    !ids.every((i) => isUuid(i))
  )
    return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("reorder_music", { p_kind: kind, p_ids: ids });
  return error?.message.includes("every one")
    ? "One was added or removed since. Reload and try again."
    : ended(error);
}

/* The limit */

/** The most Claude's writing for the studio may cost in a month; an admin's to set. */
export async function setLimit(typed: string): Promise<Why> {
  await requireViewer("admin");
  const dollars = typeof typed === "string" ? amountIn(typed) : null;
  if (dollars === null || dollars > 500) return "An amount from $0 to $500.";
  const { error } = await (await authClient()).rpc("save_music_studio", { p_dollars: dollars });
  return ended(error);
}
