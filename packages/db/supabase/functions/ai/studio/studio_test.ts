// The music studio without the database, Claude or ElevenLabs: how a line is read, a score's checks,
// the plan made of it, what a job counts when it fails, how a cover is asked for, and what
// ElevenLabs' refusals read as.
import { assert, assertEquals, assertRejects, assertThrows } from "@std/assert";
import { designTokens } from "@ws/tokens";
import { decode, encode } from "fast-png";
import {
  AI_PROMPTS,
  type AiPromptId,
  changedParts,
  loudnessOf,
} from "../../_shared/contract/index.ts";
import { reciterPicture } from "../artwork.ts";
import { compose, hear, paint, Refused, refusalIn } from "../elevenlabs.ts";
import { inColors, RECITER_COLORS, TONES, trimmed } from "../finish-picture.ts";
import type { Tally } from "../write/common.ts";
import { learnedOf, type MusicJob, runJob, type Studio, workStudio } from "./runner.ts";
import {
  asRecorded,
  CORE,
  FREESTYLE,
  ledAnew,
  letsIn,
  namesIn,
  type Plan,
  planOf,
  readScore,
  referenceIn,
  revisePlan,
  type Score,
  type Sound,
  sampleOf,
} from "./score.ts";
import { type AskClaude, addedIn, askedAgain, keptIn, scorePrompt, unsungIn } from "./write.ts";

const sound: Sound = {
  artist: "Ana Lindqvist",
  work: "Still",
  description: "Wide and dry",
  wanted: ["low frame drums"],
  refused: ["bright synths"],
  tempo_low: 60,
  tempo_high: 90,
  look: "Ochre and dusk",
};
const score: Score = {
  idea: "A well",
  key: "D minor",
  tempo: 72,
  sections: [
    {
      name: "The well",
      seconds: 40,
      sound: ["solo ney"],
      words: [],
      verses: ["12:15"],
    },
    {
      name: "Egypt",
      seconds: 50,
      sound: ["frame drums enter"],
      words: ["He was there"],
      verses: [],
    },
  ],
};
const want = { seconds: 90, sung: true, sound };

Deno.test("a score is tidied where a slip is harmless and refused where it is not", () => {
  assertEquals(readScore(score, want), { score, problems: [] });
  const slip = {
    ...score,
    sections: [
      { ...score.sections[0], name: "[The well]", verses: ["12:15", "Joseph"] },
      score.sections[1],
    ],
  };
  assertEquals(readScore(slip, want).score, score);
  const said = (value: unknown, w = want) => readScore(value, w).problems.join(" ");
  assert(said({ ...score, tempo: 140 }).includes("60 to 90"));
  assert(said(score, { ...want, seconds: 180 }).includes("come to 180"));
  assert(said(score, { ...want, sung: false }).includes("not sung"));
  assert(said(null).includes("no idea"));
});

Deno.test("a plan holds the sound in every section and never says whose work it follows", () => {
  const { chunks } = planOf(score, sound, {
    song: "ref",
    start: 5000,
    end: 35_000,
  });
  const [first, second] = chunks as unknown as Array<Record<string, unknown>>;
  assertEquals(first?.text, "[The well]");
  assertEquals(second?.text, "[Egypt]\nHe was there");
  assertEquals(first?.positive_styles, [
    "solo ney",
    "72 BPM",
    "D minor",
    "low frame drums",
    "instrumental only",
  ]);
  assert((first as { negative_styles: string[] }).negative_styles.includes("vocals"));
  assertEquals(second?.negative_styles, ["bright synths"]);
  assertEquals(first?.conditioning_ref, {
    song_id: "ref",
    range: { start_ms: 5000, end_ms: 35000 },
  });
  assertEquals(second?.conditioning_ref, undefined);
  assert(!/Lindqvist|Still/u.test(JSON.stringify(chunks)));
});

Deno.test("a section is held to a sound's first traits and gets what it asks for by name", () => {
  const wide = {
    ...sound,
    wanted: ["low frame drums", "a held drone", "strings beneath", "a long crescendo"],
    refused: ["drums and percussion hits", "electronic beats", "bright synths"],
  };
  const { chunks } = planOf(score, wide);
  const [first, second] = chunks as Array<{ positive_styles: string[]; negative_styles: string[] }>;
  for (const c of [first, second]) {
    assertEquals(
      wide.wanted.map((w) => c?.positive_styles.includes(w)),
      wide.wanted.map((_, i) => i < CORE),
    );
  }
  assert(first?.negative_styles.includes("drums and percussion hits"));
  // Its own words ask for frame drums.
  assertEquals(second?.negative_styles, ["electronic beats", "bright synths"]);
  assert(!letsIn({ sound: ["silence for two beats"] }, "electronic beats"));
  assert(letsIn({ sound: ["a soft electronic beat arrives"] }, "electronic beats"));
  const prompt = scorePrompt("", {
    sound: wide,
    title: "",
    brief: "",
    said: "",
    passage: "",
    sung: false,
    voice: null,
    alone: false,
    words: "",
    seconds: 90,
    note: "",
    before: null,
    learned: [],
    others: [],
  });
  assert(prompt.includes("take out: strings beneath; a long crescendo"));
});

Deno.test("a take is changed only where its score is, and the rest kept as it was recorded", () => {
  const [well, egypt] = score.sections as [Score["sections"][0], Score["sections"][0]];
  const long = { ...score, sections: [well, egypt, { ...well, name: "Home" }] };
  const after = (at: number, change: Partial<Score["sections"][0]>) => ({
    ...long,
    sections: long.sections.map((s, i) => (i === at ? { ...s, ...change } : s)),
  });
  const words = { words: ["He was gone"] };
  assertEquals(changedParts(long, after(1, words)), [1]);
  assertEquals(changedParts(long, after(1, { words: ["he was there."] })), []);
  assertEquals(changedParts(long, after(1, { sound: ["New: frame drums enter"] })), []);
  assertEquals(changedParts(long, { ...long, tempo: 80 }), null);
  assertEquals(changedParts(long, score), null);

  const sung = revisePlan(long, after(1, words), sound, "song", 129_900).chunks;
  assertEquals(sung[0], { song_id: "song", range: { start_ms: 0, end_ms: 40_000 } });
  assertEquals(sung[2], { song_id: "song", range: { start_ms: 90_000, end_ms: 129_900 } });
  // Words where none were sung go over the music as it was played, by thirty seconds of it at most.
  const given = revisePlan(long, after(2, words), sound, "song", 129_900).chunks;
  const held = given[1] as { conditioning_ref?: unknown; condition_strength?: string };
  assertEquals(held.condition_strength, "high");
  assertEquals(held.conditioning_ref, {
    song_id: "song",
    range: { start_ms: 90_000, end_ms: 120_000 },
  });
  // Held to a recording of the words before, or to one sung wrong, it would sing them as they were.
  const free = (before: Score, now: Score) => {
    const chunk = revisePlan(before, now, sound, "song", 129_900).chunks[1];
    return !!chunk && "text" in chunk && !("conditioning_ref" in chunk);
  };
  const before = after(1, words);
  assert(free(before, after(1, { words: ["He came back"] })));
  const again = { ...words, again: 1 };
  assertEquals(changedParts(before, after(1, again)), [1]);
  assertEquals(changedParts(after(1, again), after(1, again)), []);
  assert(free(before, after(1, again)));
  // Other music is not held to what was played; what stands beside itself is one stretch.
  const played = revisePlan(long, after(2, { sound: ["choir"] }), sound, "song", 129_900).chunks;
  assertEquals(played.length, 2);
  assertEquals(played[0], { song_id: "song", range: { start_ms: 0, end_ms: 90_000 } });
  assert(!("conditioning_ref" in (played[1] as object)));
  // Two minutes is the most that is kept in one piece, so what runs on is kept in the next.
  const five = { ...score, sections: [egypt, egypt, egypt, egypt, well] };
  const last = { ...five, sections: [egypt, egypt, egypt, egypt, { ...well, sound: ["choir"] }] };
  const kept = revisePlan(five, last, sound, "song", 240_000).chunks.slice(0, -1);
  assertEquals(
    kept.map((c) => ("range" in c ? [c.range.start_ms, c.range.end_ms] : [])),
    [
      [0, 100_000],
      [100_000, 200_000],
    ],
  );
  // A recording that ended too soon is not asked for past its end.
  assertEquals(revisePlan(long, after(0, words), sound, "song", 40_000).chunks.length, 1);
});

Deno.test("a part whose start was right keeps it, and only the rest of it is made", () => {
  const [well, egypt] = score.sections as [Score["sections"][0], Score["sections"][0]];
  const verse = { ...egypt, seconds: 30, words: ["One", "Two", "Three"], again: 1 };
  const before = { ...score, sections: [{ ...well, seconds: 20 }, verse, well] };
  const from = (change: Partial<Score["sections"][0]>): Score => ({
    ...before,
    sections: before.sections.map((s, i) => (i === 1 ? { ...s, ...change } : s)),
  });
  const kept = { seconds: 18.5, lines: 2 };
  const { chunks } = revisePlan(before, from({ again: 2, kept }), sound, "song", 90_000);
  assertEquals(chunks[0], { song_id: "song", range: { start_ms: 0, end_ms: 38_500 } });
  const rest = chunks[1] as { text: string; duration_ms: number; conditioning_ref?: unknown };
  assertEquals([rest.text, rest.duration_ms], [`[${verse.name}]\nThree`, 11_500]);
  assert(!rest.conditioning_ref);
  assertEquals(chunks[2], { song_id: "song", range: { start_ms: 50_000, end_ms: 90_000 } });
  // Other words in what was kept, too little left, or a recording already made of it: whole.
  for (const whole of [
    from({ again: 2, kept, words: ["New", "Two", "Three"] }),
    from({ again: 2, kept: { seconds: 28, lines: 2 } }),
    from({ kept, sound: ["choir"] }),
  ]) {
    const made = revisePlan(before, whole, sound, "song", 90_000).chunks[1] as typeof rest;
    assertEquals(made.duration_ms, 30_000);
  }
  assertEquals(asRecorded(from({ again: 2, kept })), from({ again: 2 }));
  // Longer than it was, what is added is sung after what is kept.
  const longer = revisePlan(before, from({ again: 2, kept, seconds: 40 }), sound, "song", 90_000);
  assertEquals((longer.chunks[1] as typeof rest).duration_ms, 21_500);
});

Deno.test("a part told to follow another is held to that one's recording", () => {
  const [well, egypt] = score.sections as [Score["sections"][0], Score["sections"][0]];
  const verse = { ...egypt, seconds: 26, words: ["One"] };
  const before = {
    ...score,
    sections: [
      { ...well, seconds: 3 },
      verse,
      { ...verse, words: ["Two"] },
      { ...well, seconds: 50 },
    ],
  };
  const second = (change: Partial<Score["sections"][0]>, voice = before.voice): Score => ({
    ...before,
    voice,
    sections: before.sections.map((s, i) => (i === 2 ? { ...s, ...change } : s)),
  });
  type Chunk = { conditioning_ref?: unknown; condition_strength?: string; duration_ms: number };
  const plan = (after: Score, from: Score = before) =>
    revisePlan(from, after, sound, "song", 105_000).chunks;
  const led = plan(second({ follows: 1, words: ["Other"] }));
  // Verse 1 as it was sung, and what stands on either side of the new part kept.
  assertEquals(led[0], { song_id: "song", range: { start_ms: 0, end_ms: 29_000 } });
  assertEquals((led[1] as Chunk).conditioning_ref, {
    song_id: "song",
    range: { start_ms: 3000, end_ms: 29_000 },
  });
  assertEquals((led[1] as Chunk).condition_strength, "medium");
  assertEquals(led[2], { song_id: "song", range: { start_ms: 55_000, end_ms: 105_000 } });
  // Half a minute of a long one at most, and the rest of a part whose start stays follows it too.
  const long = plan(second({ follows: 3 }))[1] as Chunk;
  assertEquals(long.conditioning_ref, {
    song_id: "song",
    range: { start_ms: 55_000, end_ms: 85_000 },
  });
  const kept = { seconds: 10, lines: 0 };
  const rest = plan(second({ follows: 1, again: 2, kept }))[1] as Chunk;
  assertEquals([rest.duration_ms, rest.condition_strength], [16_000, "medium"]);
  // Itself, or a part that is not there, is nothing to follow.
  for (const follows of [2, 9])
    assert(!(plan(second({ follows, words: ["Other"] }))[1] as Chunk).conditioning_ref);
  // Another singer would bring back the one before.
  const hers = { ...before, voice: "female" as const };
  const his = plan(second({ follows: 1, words: ["Other"] }, "male"), hers);
  assert(!his.some((c) => "conditioning_ref" in c && c.condition_strength === "medium"));
});

Deno.test("the prompt carries what came of earlier takes and asks for no words where none are sung", () => {
  const prompt = scorePrompt("House rules.", {
    sound,
    title: "Joseph",
    brief: "",
    said: "",
    passage: "12:4 Recall",
    sung: false,
    voice: null,
    alone: false,
    words: "",
    seconds: 90,
    note: "",
    before: null,
    learned: ["Asked to change: Too busy"],
    others: ['"The caravan", D minor, 84 BPM: Camels at dusk'],
  });
  for (const part of [
    "House rules.",
    "Ana Lindqvist, and of theirs Still",
    "12:4 Recall",
    "Asked to change: Too busy",
    'Already made in this sound\n- "The caravan", D minor',
    "not sung",
  ]) {
    assert(prompt.includes(part), part);
  }
});

Deno.test("without a sound, the team's own line says how it sounds and nothing is added to it", () => {
  const { score: any, problems } = readScore(
    { ...score, tempo: 174 },
    { ...want, sound: FREESTYLE },
  );
  assertEquals(problems, []);
  const styles = JSON.stringify(planOf(any, FREESTYLE));
  assert(!styles.includes("low frame drums") && !styles.includes("bright synths"));
  const prompt = scorePrompt("House rules.", {
    sound: FREESTYLE,
    title: "Older than the flame",
    brief: "",
    said: "Pounding frame drums in 6/8, a distorted cello, still water",
    passage: "",
    sung: false,
    voice: null,
    alone: false,
    words: "",
    seconds: 90,
    note: "",
    before: null,
    learned: ["Let go: Too soft"],
    others: [],
  });
  assert(
    prompt.includes("word for word:\nPounding frame drums in 6/8, a distorted cello, still water"),
  );
  assert(!prompt.includes("The sound,") && !prompt.includes("in this sound"));
});

Deno.test("lyrics are sung in a preset, and alone they say how the piece sounds", () => {
  const asked = {
    sound,
    title: "Here",
    brief: "",
    said: "Five in a room,",
    passage: "",
    sung: true,
    voice: null,
    alone: false,
    words: "Five in a room,\ntalking low.",
    seconds: null,
    note: "",
    before: null,
    learned: [],
    others: [],
  };
  const sung = scorePrompt("", asked);
  assert(sung.includes("sung in it") && !sung.includes("no voice of any kind"));
  assert(sung.includes("Five in a room,\ntalking low."));
  assert(scorePrompt("", { ...asked, sound: FREESTYLE }).includes("gave only the lyrics"));
  const slow = scorePrompt("", { ...asked, sound: FREESTYLE, said: "Slow, one voice" });
  assert(slow.includes("word for word:\nSlow, one voice"));
  // A preset that refuses a voice refuses it only where nothing is sung.
  const plan = planOf(score, { ...sound, refused: ["lead vocals", "bright synths"] });
  const refuses = plan.chunks.map((c) => ("text" in c ? c.negative_styles : []));
  assert(refuses[0]?.includes("lead vocals"));
  assertEquals(refuses[1], ["bright synths"]);
});

Deno.test("a length no one set is the score's to settle, near what it is or what a piece usually is", () => {
  const asked = {
    sound,
    title: "",
    brief: "",
    said: "",
    passage: "",
    sung: true,
    voice: null,
    alone: false,
    words: "",
    seconds: null,
    note: "",
    before: null,
    learned: [],
    others: [],
  };
  assert(scorePrompt("", asked).includes("usually runs near 180"));
  assert(scorePrompt("", { ...asked, before: score }).includes("near the length it has"));
  assert(scorePrompt("", { ...asked, seconds: 60 }).includes("come to 60 in all"));
  assertEquals(readScore(score, { ...want, seconds: null }).problems, []);
  const brief = { ...score, sections: [{ ...score.sections[1], seconds: 20 }] };
  assert(
    readScore(brief, { ...want, seconds: null })
      .problems.join()
      .includes("30 to 600"),
  );
});

Deno.test("words asked for are sung, over how the piece stood, in a preset too", async () => {
  const plain = score.sections.map((s) => ({ ...s, words: [] as string[] }));
  const over = (sound: Sound): Partial<Studio> => ({
    piece: async () => {
      const piece = await studioOf([]).studio.piece("");
      return { ...piece, asked: { ...piece.asked, sound, sung: false } };
    },
    take: () =>
      Promise.resolve({
        score: { ...score, sections: plain },
        song_id: "s",
        seconds: 90,
      }),
  });
  const asks = job("score", { note: 'with lyrics: "GOD ALONE"' });
  const { studio } = studioOf([], over(FREESTYLE));
  const sung = await runJob(studio, asks, {
    claude: says({ ...score, sung: true }),
  });
  assertEquals([sung.status, sung.made], ["done", score]);
  // Said to be sung and left without words, it is asked for again.
  const thin = { ...score, sung: true, sections: plain };
  const again = await runJob(studio, asks, {
    claude: says(thin, { ...score, sung: true }),
  });
  assertEquals(again.made, score);
  // With nothing asked, the piece stays as it stands.
  const same = await runJob(studio, job("score"), {
    claude: says(score, score),
  });
  assertEquals(same.status, "failed");
  const within = studioOf([], over(sound)).studio;
  const inPreset = await runJob(within, asks, { claude: says({ ...score, sung: true }) });
  assertEquals([inPreset.status, inPreset.made], ["done", score]);
});

Deno.test("words a person gives are sung as they are, and the length they set is kept", async () => {
  const given = "GOD alone\nHe was there";
  assertEquals(unsungIn(given, score), ["GOD alone"]);
  const whole = {
    ...score,
    sections: score.sections.map((s) =>
      s.words.length ? { ...s, words: ["God alone,", "he was there"] } : s,
    ),
  };
  assertEquals(unsungIn(given, whole), []);
  // Out of their order they are not the lyrics given, and nothing is sung that was not.
  assertEquals(unsungIn("He was there\nGOD alone", whole), ["GOD alone"]);
  assertEquals(unsungIn("[Verse]\nGOD alone\n\n(Chorus)\nHe was there", whole), []);
  assertEquals(addedIn("[Verse]\nHe was there", whole), ["God alone,"]);
  assertEquals(addedIn(given, whole), []);
  const { studio } = studioOf([], {
    piece: async () => {
      const piece = await studioOf([]).studio.piece("");
      return { ...piece, asked: { ...piece.asked, words: given } };
    },
    line: async () => {
      const line = await studioOf([]).studio.line("");
      return { ...line, sung: true, words: given };
    },
  });
  // Left out, they are asked for again, and a score without them is never recorded.
  const again = await runJob(studio, job("score"), { claude: says(score, whole) });
  assertEquals(again.made, whole);
  const never = await runJob(studio, job("score"), { claude: says(score, score) });
  assertEquals(never.status, "failed");
  assert(never.detail.includes("GOD alone"), never.detail);
});

type Made = { score: Score; plan: Plan };

/** The studio in memory, holding one track. */
function studioOf(jobs: MusicJob[], over: Partial<Studio> = {}) {
  const ended: Array<Parameters<Studio["finish"]>> = [];
  const files = new Set<string>();
  const studio: Studio = {
    claim: () => Promise.resolve(jobs.shift() ?? null),
    finish: (...args) => {
      ended.push(args);
      return Promise.resolve(true);
    },
    prompts: () =>
      Promise.resolve(
        new Proxy(
          {},
          {
            get: (_, id) => `House rules: ${String(id)}.`,
          },
        ) as Record<AiPromptId, string>,
      ),
    line: () =>
      Promise.resolve({
        said: "Joseph in the well",
        follows: sound,
        from: null,
        to: null,
        sung: null,
        words: "",
      }),
    holds: (from) => Promise.resolve(from !== "12:500"),
    cover: () =>
      Promise.resolve({
        about: "A track",
        look: "Ochre and dusk",
        drawn: ["A tent"],
        beside: { bytes: new Uint8Array(3), type: "image/png" },
      }),
    reciter: () => Promise.resolve({ voice: "female", place: 1, own: [], worn: [] }),
    sound: () =>
      Promise.resolve({
        sound,
        learned: ["Let go: brass"],
      }),
    fetch: () => Promise.resolve(new Blob([new Uint8Array(4)])),
    piece: () =>
      Promise.resolve({
        score,
        held: null,
        asked: {
          sound,
          title: "",
          brief: "",
          said: "",
          passage: "",
          sung: true,
          voice: null,
          alone: false,
          words: "",
          seconds: 90,
          before: null,
          learned: [],
          others: [],
        },
      }),
    take: () => Promise.resolve({ score, song_id: "song", seconds: 90 }),
    store: (file) => Promise.resolve(void files.add(file.path)),
    discard: (file) => Promise.resolve(void files.delete(file.path)),
    ...over,
  };
  return { studio, ended, files };
}
const job = (kind: MusicJob["kind"], more: Partial<MusicJob> = {}): MusicJob => ({
  id: "job",
  track_id: "track",
  sound_id: null,
  reciter: null,
  kind,
  note: "",
  take_id: null,
  audio_path: null,
  ...more,
});
const says =
  (...answers: unknown[]): AskClaude =>
  (_body, tally: Tally) => {
    tally.add("claude-opus-5-5", { output_tokens: 1000 });
    return Promise.resolve({
      text: JSON.stringify(answers.shift()),
      stop: "end_turn",
    });
  };
const play = () => Promise.resolve({ audio: new Uint8Array(1), seconds: 90, song: "new" });

Deno.test("a score that does not hold is asked for once more, then the job fails with why", async () => {
  const { studio } = studioOf([]);
  const good = await runJob(studio, job("score"), {
    claude: says({ ...score, tempo: 200 }, score),
  });
  assertEquals([good.status, good.made, good.cost], ["done", score, 0.04]);
  const bad = await runJob(studio, job("score"), { claude: says({}, {}) });
  assertEquals([bad.status, bad.seconds, bad.cost], ["failed", 0, 0.04]);
});

Deno.test("a refused take counts nothing, and one that broke off counts its length", async () => {
  const { studio } = studioOf([]);
  const refused = await runJob(studio, job("take"), {
    play: () => Promise.reject(new Refused("no")),
  });
  assertEquals([refused.status, refused.seconds], ["failed", 0]);
  const broke = await runJob(studio, job("take"), {
    play: () => Promise.reject(new Error("gone")),
  });
  assertEquals([broke.status, broke.seconds], ["failed", 90]);
});

Deno.test("a take asked for from another keeps it, and is made whole where it is another piece", async () => {
  const planned = async (from: Partial<Score>, over: Partial<MusicJob> = { take_id: "t" }) => {
    const { studio } = studioOf([], {
      take: () => Promise.resolve({ score: { ...score, ...from }, song_id: "s", seconds: 90 }),
    });
    const end = await runJob(studio, job("take", over), { play });
    assertEquals((end.made as Made).score, score);
    return (end.made as Made).plan.chunks.map((c) => "song_id" in c);
  };
  const [well, egypt] = score.sections as [Score["sections"][0], Score["sections"][0]];
  const sections = [well, { ...egypt, words: ["He was gone"] }];
  assertEquals(await planned({ sections }), [true, false]);
  assertEquals(await planned({ sections }, {}), [false, false]);
  assertEquals(await planned({ tempo: 80, sections }), [false, false]);
  // The same again is another performance, not a copy.
  assertEquals(await planned({}), [false, false]);
});

Deno.test("a take whose job had already ended leaves no file", async () => {
  const { studio, files } = studioOf([job("take")], {
    finish: () => Promise.resolve(false),
  });
  assertEquals(await workStudio(studio, { play }), 1);
  assertEquals(files.size, 0);
  const kept = studioOf([job("take")]);
  await workStudio(kept.studio, { play });
  assertEquals([...kept.files], [kept.ended[0]?.[1].file?.path]);
});

Deno.test("ElevenLabs is asked by model name, a busy answer waits, and a refusal says why", async () => {
  const sent: Array<Record<string, unknown>> = [];
  const answers = [
    new Response("{}", { status: 429 }),
    new Response(new Uint8Array(240_000), { headers: { "song-id": "abc" } }),
  ];
  const send = ((_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return Promise.resolve(answers.shift());
  }) as unknown as typeof fetch;
  const made = await compose(planOf(score, sound), { send, wait: 0 });
  assertEquals([made.seconds, made.song, sent.length], [10, "abc", 2]);
  assertEquals([sent[1]?.model_id, sent[1]?.store_for_inpainting], ["music_v2_5", true]);
  const refuses = (() =>
    Promise.resolve(
      new Response('{"detail":{"status":"bad_composition_plan","data":{"x":1}}}', { status: 400 }),
    )) as unknown as typeof fetch;
  await assertRejects(
    () => compose(planOf(score, sound), { send: refuses }),
    Refused,
    "bad_composition_plan",
  );
  assertEquals(
    refusalIn(422, '{"detail":[{"loc":["body","chunks"],"msg":"too long"}]}'),
    "ElevenLabs could not read what the studio sent.",
  );
  assertEquals(refusalIn(502, "<html>"), "ElevenLabs refused: status 502");
});

Deno.test("a sound is drafted from whose work it follows, and one thin or naming them is refused", async () => {
  const { studio } = studioOf([]);
  const asked = job("sound", { track_id: null, sound_id: "s" });
  const draft = {
    description: "Wide.",
    wanted: ["low drones", "frame drums", "breath"],
    refused: ["bright synths"],
    tempo_low: 90,
    tempo_high: 60,
    look: "Ochre.",
  };
  const prompts: string[] = [];
  const end = await runJob(studio, asked, {
    claude: (body, tally) => {
      prompts.push(JSON.stringify(body));
      return says(draft)(body, tally);
    },
  });
  assert(prompts[0]?.includes("Let go: brass"));
  assertEquals(end.made, { ...draft, tempo_low: 60, tempo_high: 90 });
  const thin = await runJob(studio, asked, {
    claude: says({ ...draft, wanted: [] }, { ...draft, wanted: [] }),
  });
  assertEquals([thin.status, thin.made], ["failed", undefined]);
  const naming = { ...draft, wanted: [...draft.wanted, "strings like Lindqvist"] };
  const again = await runJob(studio, asked, { claude: says(naming, draft) });
  assertEquals(again.made, end.made);
  const named = await runJob(studio, asked, { claude: says(naming, naming) });
  assert(named.detail.includes('names "Lindqvist"'), named.detail);
});

Deno.test("a sample plays the sound for half a minute, in a tune of its own", async () => {
  const { studio, files } = studioOf([]);
  const plans: unknown[] = [];
  const end = await runJob(studio, job("sample", { track_id: null, sound_id: "s" }), {
    play: (plan) => {
      plans.push(plan);
      return play();
    },
  });
  const { chunks } = plans[0] as { chunks: Array<Record<string, unknown>> };
  assertEquals(
    chunks.reduce((ms, c) => ms + Number(c.duration_ms), 0),
    30_000,
  );
  const styles = chunks[0]?.positive_styles as string[];
  assert(styles.includes("low frame drums") && !styles.includes(""));
  assertEquals(chunks[0]?.conditioning_ref, undefined);
  assertEquals([end.status, end.seconds, end.cost], ["done", 30, 0]);
  assertEquals((end.made as { styles: string[] }).styles, sound.wanted);
  assert([...files][0]?.startsWith("s/"));
  // Asked for in the same words they come out alike, so what is asked differs each time.
  const drawn = (at: number) => sampleOf(sound, () => at);
  const three = { ...sound, wanted: ["oud", "ney", "drums"] };
  assertEquals(ledAnew(three, () => 0.5).wanted, ["ney", "drums", "oud"]);
  assertEquals([drawn(0).tempo, drawn(0.999).tempo], [sound.tempo_low, sound.tempo_high]);
  assert(drawn(0).key !== drawn(0.999).key);
  assert(drawn(0).sections[1]?.sound[1] !== drawn(0.999).sections[1]?.sound[1]);
});

Deno.test("a name is found however it is written, and a plain word is left alone", () => {
  const found = (text: string, artist: string, work = "") => namesIn(text, { artist, work });
  assertEquals(found("in the manner of BJORN SODERBERG", "Bj\u00f6rn S\u00f6derberg"), [
    "Bj\u00f6rn S\u00f6derberg",
  ]);
  assertEquals(found("S\u00f6derberg's organ", "Bj\u00f6rn S\u00f6derberg"), ["S\u00f6derberg"]);
  assertEquals(found("still water, velvet strings", "Velvet", "Still"), []);
  assertEquals(found("strings from Velvet", "Velvet", "Still"), ["Velvet"]);
  assertEquals(found("the long road home", "Velvet", "The Long Road"), ["The Long Road"]);
  assertEquals(found("anything", ""), []);
});

Deno.test("nothing that names who a sound follows is ever sent to be played", async () => {
  const { studio, files } = studioOf([], {
    sound: () =>
      Promise.resolve({ sound: { ...sound, wanted: ["Lindqvist strings"] }, learned: [] }),
  });
  const end = await runJob(studio, job("sample", { track_id: null, sound_id: "s" }), {
    play: () => Promise.reject(new Error("it was sent")),
  });
  assertEquals([end.status, end.seconds, files.size], ["failed", 0, 0]);
  assert(end.detail.includes("never sent"), end.detail);
});

Deno.test("a recording brought is listened to, and goes when it is refused", async () => {
  const bring = job("hear", { track_id: null, sound_id: "s", audio_path: "s/a.m4a" });
  const heard = { song: "ours", seconds: 60, peaks: [10], styles: ["dry oud"], plan: null };
  const { studio } = studioOf([]);
  const end = await runJob(studio, bring, { listen: () => Promise.resolve(heard) });
  const made = end.made as { song_id: string; styles: string[]; audio_path: string };
  assertEquals([made.song_id, made.styles, made.audio_path], ["ours", ["dry oud"], "s/a.m4a"]);
  assertEquals([end.seconds, end.cost], [0, 0]);
  const gone: string[] = [];
  const refusing = studioOf([bring], {
    discard: (file) => Promise.resolve(void gone.push(file.path)),
  });
  await workStudio(refusing.studio, { listen: () => Promise.reject(new Refused("Copyrighted.")) });
  assertEquals(gone, ["s/a.m4a"]);
  assertEquals(refusing.ended[0]?.[1].detail, "Copyrighted.");
});

Deno.test("what ElevenLabs hears in a recording is read by how much of it each style is", async () => {
  const sent: FormData[] = [];
  const send = ((_url: string, init: RequestInit) => {
    sent.push(init.body as FormData);
    return Promise.resolve(
      Response.json({
        song_id: "ours",
        composition_plan: {
          chunks: [
            { positive_styles: ["reverb", "dry oud"] },
            { positive_styles: ["dry oud"] },
            { song_id: "x" },
          ],
        },
        waveform_visual: Array.from({ length: 480 }, (_, i) => (i < 240 ? -1000 : 100)),
      }),
    );
  }) as unknown as typeof fetch;
  const heard = await hear(new Blob(["a"]), "a.mp3", { send });
  assertEquals([heard.song, heard.seconds, heard.styles], ["ours", 120, ["dry oud", "reverb"]]);
  assertEquals([heard.peaks.length, heard.peaks[0], heard.peaks.at(-1)], [240, 100, 10]);
  assertEquals(sent[0]?.get("extract_composition_plan"), "music_v2_5");
  const file = sent[0]?.get("file");
  assertEquals(file instanceof File && file.name, "a.mp3");
});

Deno.test("a sound learns from what was kept, let go and asked, each change once", () => {
  const sample = { added: false, kept: false, let_go: false, note: "", styles: ["oud", "ney"] };
  assertEquals(
    learnedOf([
      { ...sample, kept: true, note: "Drier" },
      { ...sample, let_go: true, note: "Drier" },
      { ...sample, added: true, styles: ["solo violin"] },
      sample,
    ]),
    [
      "Kept as right: oud; ney",
      "Asked to change: Drier",
      "Let go: oud; ney",
      "A recording of the team's own. Heard in it: solo violin",
    ],
  );
});

Deno.test("a line is read with what was chosen kept, and never names who its sound follows", async () => {
  const read = { title: "The Well", from: "12:15", to: "", sung: true, brief: "Down in the dark." };
  const { studio } = studioOf([]);
  const end = await runJob(studio, job("read"), {
    claude: says({ ...read, from: "12:500" }, read),
  });
  assertEquals(end.made, {
    title: "The Well",
    slug: "the-well",
    from: "12:15",
    to: "12:15",
    sung: true,
    brief: read.brief,
  });
  const chosen = studioOf([], {
    line: async () => ({ ...(await studio.line("")), sung: false, from: "12:4", to: "12:6" }),
  });
  const kept = await runJob(chosen.studio, job("read"), { claude: says(read) });
  const { from, to, sung } = kept.made as { from: string; to: string; sung: boolean };
  assertEquals([from, to, sung], ["12:4", "12:6", false]);
  const named = { ...read, brief: "Dark, as Lindqvist has it." };
  const again = await runJob(studio, job("read"), { claude: says(named, read) });
  assertEquals((again.made as { brief: string }).brief, read.brief);
});

Deno.test("a cover is its scene in the house look, beside the sound's own, and kept as it came", async () => {
  const asked: Array<Parameters<typeof paint>[0]> = [];
  const { studio, files } = studioOf([]);
  const painter = (of: Parameters<typeof paint>[0]) => {
    asked.push(of);
    return Promise.resolve({ bytes: new Uint8Array(1), type: "image/jpeg" });
  };
  const end = await runJob(studio, job("cover"), {
    claude: says({ scene: "A stone well at dusk" }),
    painter,
  });
  const [picture] = asked;
  assert(picture?.prompt.startsWith("A stone well at dusk\n\nHouse rules: artwork-look."));
  assert(picture?.prompt.includes("Ochre and dusk"));
  assertEquals([picture?.aspect, picture?.beside?.type], ["1:1", "image/png"]);
  assert([...files][0]?.match(/^tracks\/track\/[0-9a-f-]+\.jpg$/));
  assertEquals((end.made as { subject: string }).subject, "A stone well at dusk");
});

const RECITER = `One {person}, as {voice}.

Men: a man in a collar; a man with a beard
Women: a woman with long hair; a woman with a braid
Voices: arcs; rays; dots`;

/** A picture in gray, dark to light from the top, with a white margin around it. */
const gray = (size = 64, margin = 4) => {
  const data = new Uint8Array(size * size * 3).fill(255);
  for (let y = margin; y < size - margin; y++)
    for (let x = margin; x < size - margin; x++)
      data.fill(30 + Math.round((y / size) * 170), (y * size + x) * 3, (y * size + x) * 3 + 3);
  return { bytes: encode({ width: size, height: size, channels: 3, data }), type: "image/png" };
};

Deno.test("a reciter's picture is the standard one, filled in and sent as it is, with nothing chosen by Claude", async () => {
  const asked: Array<Parameters<typeof paint>[0]> = [];
  const { studio, files } = studioOf([], {
    prompts: () => Promise.resolve({ "artwork-reciter": RECITER } as Record<AiPromptId, string>),
  });
  const end = await runJob(
    studio,
    { ...job("reciter"), track_id: null, reciter: "english-check" },
    {
      claude: () => Promise.reject(new Error("Claude was asked")),
      painter: (of) => {
        asked.push(of);
        return Promise.resolve(gray());
      },
    },
  );
  const { path, subject } = end.made as { path: string; subject: string };
  // Beside no other, whose head and color it would take.
  assertEquals(asked, [{ prompt: "One a woman with a braid, as rays.", aspect: "1:1" }]);
  assertEquals(subject, "One a woman with a braid, as rays.\n\nColors: plum and rose");
  assertEquals(end.cost, 0);
  assert(path.match(/^english-check\/[0-9a-f-]+\.png$/));
  assertEquals([[...files], end.file], [[path], { bucket: "quran-reciters", path }]);
});

Deno.test("a reciter's picture waits until it is said whose voice it is", async () => {
  const { studio } = studioOf([], {
    reciter: () => Promise.resolve({ voice: "", place: 0, own: [], worn: [] }),
  });
  const end = await runJob(studio, { ...job("reciter"), track_id: null, reciter: "english-check" });
  assertEquals(
    [end.status, end.detail],
    ["failed", "Say whether it is a man's or a woman's voice first."],
  );
});

Deno.test("no two reciters look alike, and another of the same one is new", () => {
  const standard = AI_PROMPTS.find((p) => p.id === "artwork-reciter")?.body ?? "";
  const worn: string[] = [];
  const colors = new Set<string>();
  for (let place = 0; place < RECITER_COLORS.length; place++) {
    const voice = place % 3 ? "male" : "female";
    const of = reciterPicture(standard, { voice, place, own: [], worn });
    assert(!/[{}]|^(Men|Women|Voices):/m.test(of.scene));
    assert(!worn.includes(of.subject));
    worn.push(of.subject);
    colors.add(of.colors.join());
  }
  assertEquals(colors.size, RECITER_COLORS.length);
  const own: string[] = [];
  for (let i = 0; i < 20; i++) {
    const of = reciterPicture(standard, { voice: "male", place: 2, own, worn: worn.slice(3, 7) });
    assert(!own.includes(of.subject));
    // The first ones are in colors no other reciter wears.
    if (i < 8) assert(!worn.slice(3, 7).some((w) => w.endsWith(of.colors.join(" and "))));
    own.push(of.subject);
  }
  assertThrows(
    () => reciterPicture("One {person}", { voice: "male", place: 0, own: [], worn: [] }),
    Error,
    "has lost its line for Men",
  );
});

Deno.test("the colors of a reciter's picture are the tiles' own", () => {
  for (const [tone, hex] of Object.entries(TONES))
    assertEquals(designTokens.color[`tile-${tone as keyof typeof TONES}`].dark, hex);
});

Deno.test("a picture loses the white around it, and a gray one takes its colors", () => {
  const cut = trimmed(gray());
  const { width, height, data } = decode(cut.bytes);
  assertEquals([width, height], [54, 54]);
  assert(Math.max(...data) < 236);
  // One with no margin, white all through, or not a PNG is left as it came.
  for (const whole of [gray(64, 0), gray(64, 20), { bytes: new Uint8Array(1), type: "image/jpeg" }])
    assertEquals(trimmed(whole), whole);
  const tinted = decode(inColors(cut, ["teal", "amber"]).bytes);
  const pixel = (y: number) => Array.from(tinted.data.slice(y * 54 * 3, y * 54 * 3 + 3));
  const [deep, middle, pale] = [pixel(0), pixel(27), pixel(53)] as [number[], number[], number[]];
  assert((deep[2] ?? 0) > (deep[0] ?? 0) && (deep[1] ?? 0) < 90, "the figure in deep teal");
  assert((middle[0] ?? 0) > (middle[2] ?? 0) + 40, "the voice in amber");
  assert(Math.min(...pale) > 170 && (pale[1] ?? 0) > (pale[0] ?? 0), "the ground in pale teal");
  assertThrows(() => inColors({ bytes: new Uint8Array(1), type: "image/jpeg" }, ["teal", "amber"]));
});

Deno.test("a picture is asked for, waited on and fetched without the key; a refusal says why", async () => {
  const seen: Array<[string, boolean]> = [];
  const over = (answers: Response[]) =>
    ((url: string, init: RequestInit) => {
      seen.push([url, JSON.stringify(init.headers ?? {}).includes("xi-api-key")]);
      return Promise.resolve(answers.shift());
    }) as unknown as typeof fetch;
  const of = { prompt: "A well", aspect: "1:1" };
  const got = await paint(of, {
    wait: 0,
    send: over([
      Response.json({ id: "a", status: "pending" }),
      Response.json({ id: "a", status: "generating" }),
      Response.json({
        id: "a",
        status: "completed",
        content_url: "https://files.test/a",
        content_mime_type: "image/webp",
      }),
      new Response(new Uint8Array(4)),
    ]),
  });
  assertEquals([got.bytes.length, got.type], [4, "image/webp"]);
  assertEquals(seen.at(-1), ["https://files.test/a", false]);
  assertEquals(seen[1], ["https://api.elevenlabs.io/v1/flows/image/a", true]);
  const refused = Response.json({
    id: "a",
    status: "failed",
    error_message: "Moderated.",
  });
  await assertRejects(() => paint(of, { wait: 0, send: over([refused]) }), Refused, "Moderated.");
});

Deno.test("a new piece is held to the fullest half minute of the kept sample", () => {
  const peaks = Array.from({ length: 120 }, (_, i) => (i >= 60 && i < 90 ? 100 : 10));
  assertEquals(referenceIn("song", 120, peaks), {
    song: "song",
    start: 60_000,
    end: 90_000,
  });
  assertEquals(referenceIn("song", 20, []), {
    song: "song",
    start: 0,
    end: 20_000,
  });
  // Lightly, so it takes the sample's character and not its melody, and by its first section alone.
  const { chunks } = planOf(score, sound, { song: "song", start: 0, end: 30_000 });
  const strengths = chunks.map((c) => ("condition_strength" in c ? c.condition_strength : null));
  assertEquals(strengths, ["low", ...chunks.slice(1).map(() => null)]);
});

Deno.test("what is not an mp3 has no loudness to draw", () => {
  assertEquals(loudnessOf(new Uint8Array(5000)), []);
});

Deno.test("a voice a person chose is the only one asked for, and another is refused by name", async () => {
  const chosen = { ...want, voice: "female" as const, alone: true };
  const by = (voice: string, heard = "one voice, airy and close") => ({
    ...score,
    voice,
    sections: score.sections.map((s) => (s.words.length ? { ...s, sound: [heard] } : s)),
  });
  assertEquals(readScore(by("female"), chosen).problems, []);
  assert(readScore(by("male"), chosen).problems.join().includes("a female voice"));
  assert(readScore(by("female", "soft male voice"), chosen).problems.join().includes("only"));
  // One the score settled itself may have another behind it, which is then not kept out.
  const behind = readScore(by("male", "a distant female harmony"), { ...want, voice: "male" });
  assertEquals(behind.problems, []);
  const sungPart = (of: Score) =>
    planOf(of, sound).chunks[1] as { positive_styles: string[]; negative_styles: string[] };
  assert(!sungPart(behind.score).negative_styles.includes("female vocals"));
  const part = sungPart(readScore(by("female"), chosen).score);
  assert(part.positive_styles.includes("clear female lead vocal"));
  assert(part.negative_styles.includes("male vocals"));

  // Written with a man's voice, it is asked for again; asked for a man this time, it is his.
  const asks = job("score", { note: "" });
  const within = studioOf([], {
    piece: async () => {
      const piece = await studioOf([]).studio.piece("");
      return {
        ...piece,
        asked: { ...piece.asked, sound, sung: true, voice: "female", alone: true },
      };
    },
  }).studio;
  const again = await runJob(within, asks, { claude: says(by("male"), by("female")) });
  assertEquals((again.made as unknown as Score).voice, "female");
  const his = await runJob(within, job("score", { note: "A man sings it" }), {
    claude: says({ ...by("male"), sung: true }),
  });
  assertEquals((his.made as unknown as Score).voice, "male");
});

Deno.test("another voice sings every sung part again and leaves the rest as recorded", () => {
  const [her, him] = [
    { ...score, voice: "female" as const },
    { ...score, voice: "male" as const },
  ];
  assertEquals(changedParts(her, him), [1]);
  assertEquals(changedParts(score, him), []);
  const [, sung] = revisePlan(her, him, sound, "song", 90_000).chunks;
  assertEquals((sung as { conditioning_ref?: unknown }).conditioning_ref, undefined);
});

Deno.test("what the team typed reaches a score in a preset word for word", () => {
  const asked = {
    sound,
    title: "",
    brief: "A summary",
    said: "Hushed, no drums until the end",
    passage: "",
    sung: true,
    voice: "female" as const,
    alone: true,
    words: "He was there",
    seconds: null,
    note: "",
    before: null,
    learned: [],
    others: [],
  };
  const prompt = scorePrompt("", asked);
  assert(prompt.includes("Hushed, no drums until the end"));
  assert(prompt.includes("Who sings: a female voice, and no other"));
  assert(!scorePrompt("", { ...asked, said: "He was there" }).includes("own words for this piece"));
});

Deno.test("lyrics a person changes are sung as they now are, and the old ones never come back", async () => {
  const sings = (...words: string[][]): Score => ({
    ...score,
    sections: words.map((w, i) => ({
      ...score.sections[1],
      name: `Verse ${i + 1}`,
      words: w,
    })) as Score["sections"],
  });
  const seconds = null;
  const before = sings(["He was there"], ["The well was dry"], ["He was there"]);
  const words = "He was there\n\nThe well was deep";
  const { studio } = studioOf([], {
    piece: async () => {
      const piece = await studioOf([]).studio.piece("");
      return {
        ...piece,
        score: before,
        asked: { ...piece.asked, sung: true, seconds, before, words },
      };
    },
  });
  const right = sings(["He was there"], ["The well was deep"], []);
  // With something else asked for beside them, as with nothing.
  for (const note of ["", "Slower, with fewer drums"]) {
    const asks = { ...job("score"), note };
    for (const wrong of [
      before,
      sings(["He was there"], ["The well was deep"], ["The well was dry"]),
      sings(["He was there"], ["The well was deep"], ["He was there"]),
    ]) {
      assertEquals((await runJob(studio, asks, { claude: says(wrong, right) })).made, right);
      assertEquals((await runJob(studio, asks, { claude: says(wrong, wrong) })).status, "failed");
    }
  }
  const asked = { ...(await studio.piece("")).asked, note: "Slower" };
  const prompt = scorePrompt("", asked);
  assert(!prompt.includes("The well was dry"), "the old line is still in sight");
  assert(prompt.includes("from section 2, 3"), prompt);
  // Lyrics left as they are may be what is asked to change.
  const same = scorePrompt("", { ...asked, words: "He was there\nThe well was dry\nHe was there" });
  assert(same.includes("unless what is asked for this time changes them"));
  assertEquals(addedIn("God alone\n(day and night)", sings(["God alone", "(day and night)"])), []);
});

Deno.test("what no one asked about is left as it was recorded, however it comes back", async () => {
  const { asked } = await studioOf([]).studio.piece("");
  const before = score;
  const words = "He was gone";
  // Every part played another way, and longer, where only words were to change.
  const back: Score = {
    ...score,
    key: "E minor",
    sections: [
      { ...score.sections[0], sound: ["solo oud"], seconds: 35 },
      { ...score.sections[1], sound: ["toms"], seconds: 55, words: [words] },
    ] as Score["sections"],
  };
  const given = { ...asked, sung: true, seconds: null, before, words, note: "" };
  const lyrics = keptIn(back, given).score;
  assertEquals(changedParts(before, lyrics), [1]);
  assertEquals(lyrics.sections[1]?.sound, before.sections[1]?.sound);
  assertEquals(lyrics.sections[1]?.words, [words]);
  // Of one part pointed at, only that part.
  const only = { ...given, words: "", note: "Only part 1, The well: slower" };
  assertEquals(changedParts(before, keptIn(back, only).score), [0]);
  const short = { ...back, sections: back.sections.slice(0, 1) };
  assert(keptIn(short, only).problems.length === 1);
  // Of anything else asked, what comes back stands.
  assertEquals(keptIn(back, { ...given, words: "", note: "Slower" }).score, back);
  // A voice chosen anew is not given the directions of the one before.
  const hers = {
    ...before,
    sections: before.sections.map((s) => ({ ...s, sound: ["a female voice"] })),
  };
  const his = keptIn({ ...back, voice: "male" }, { ...given, before: hers }).score;
  assertEquals(his.sections[1]?.sound, ["toms"]);
});

Deno.test("a score that comes back as it stood has the part that was meant recorded again", () => {
  const sings = (name: string, words: string[]) => ({
    ...(score.sections[1] as Score["sections"][0]),
    name,
    words,
  });
  const before: Score = {
    ...score,
    sections: [
      sings("Verse 1", ["Nothing pending", "Nothing owed"]),
      { ...sings("Verse 2", ["Of remembering You"]), again: 5 },
    ],
  };
  const { again: _, ...second } = before.sections[1] as Score["sections"][0];
  const back = { ...before, sections: [before.sections[0], second] as Score["sections"] };
  const asked = (note: string) => ({ before, note }) as Parameters<typeof askedAgain>[1];
  const marks = (made: Score) => made.sections.map((s) => s.again);
  // One already waiting still waits, which the reply has no word for.
  assertEquals(marks(askedAgain(back, asked(""), 9)), [undefined, 5]);
  assertEquals(marks(askedAgain(back, asked("Only part 1, Verse 1: sing it right"), 9)), [9, 5]);
  assertEquals(
    marks(askedAgain(back, asked("correct lyrics:\nNothing pending\nNothing owed"), 9)),
    [9, 5],
  );
  assertEquals(marks(askedAgain(back, asked("Warmer"), 9)), [undefined, 5]);
  const changed = { ...back, sections: [sings("Verse 1", ["New"]), second] };
  assertEquals(marks(askedAgain(changed, asked("Only part 1, Verse 1: new"), 9)), [undefined, 5]);
});
