// The music studio without the database, Claude or ElevenLabs: how a line is read, a score's checks,
// the plan made of it, what a job counts when it fails, how a cover is asked for, and what
// ElevenLabs' refusals read as.
import { assert, assertEquals, assertRejects } from "@std/assert";
import { type AiPromptId, loudnessOf } from "../../_shared/contract/index.ts";
import { compose, hear, paint, Refused, refusalIn } from "../elevenlabs.ts";
import type { Tally } from "../write/common.ts";
import { learnedOf, type MusicJob, runJob, type Studio, workStudio } from "./runner.ts";
import {
  FREESTYLE,
  ledAnew,
  mendPlan,
  type Plan,
  planOf,
  readScore,
  referenceIn,
  type Score,
  type Sound,
  sampleOf,
} from "./score.ts";
import { type AskClaude, scorePrompt, unsungIn } from "./write.ts";

const sound: Sound = {
  name: "Desert",
  inspiration: "A famous film score",
  description: "Wide and dry",
  wanted: ["low frame drums"],
  refused: ["bright synths"],
  tempo_low: 60,
  tempo_high: 90,
  voices: ["Low alto: a low woman's voice", "Young tenor: bright, light"],
  voice: "Low alto: a low woman's voice",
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

Deno.test("a plan holds the sound in every section and never says what inspired it", () => {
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
  assert(
    (second as { positive_styles: string[] }).positive_styles.includes(
      "Low alto, a low woman's voice",
    ),
  );
  assertEquals(first?.conditioning_ref, {
    song_id: "ref",
    range: { start_ms: 5000, end_ms: 35000 },
  });
  assertEquals(second?.conditioning_ref, undefined);
  assert(!JSON.stringify(chunks).includes("film"));
});

Deno.test("a mend keeps every other section as it was recorded, within the recording", () => {
  const { chunks } = mendPlan(score, sound, 0, "song", 89_900);
  assert("text" in (chunks[0] as object));
  assertEquals(chunks[1], {
    song_id: "song",
    range: { start_ms: 40_000, end_ms: 89_900 },
  });
  assertEquals(mendPlan(score, sound, 0, "song", 20_000).chunks.length, 1);
});

Deno.test("the prompt carries what came of earlier takes and asks for no words where none are sung", () => {
  const prompt = scorePrompt("House rules.", {
    genre: {
      name: "Scripture",
      instructions: "Follow the passage.",
      words: "none",
      seconds: 180,
    },
    sound,
    title: "Joseph",
    brief: "",
    said: "",
    passage: "12:4 Recall",
    sung: false,
    words: "",
    seconds: 90,
    note: "",
    before: null,
    learned: ["Asked to change: Too busy"],
    others: ['"The caravan", D minor, 84 BPM: Camels at dusk'],
  });
  for (const part of [
    "House rules.",
    "Follow the passage.",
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
    genre: { name: "Songs", instructions: "", words: "optional", seconds: 200 },
    sound: FREESTYLE,
    title: "Older than the flame",
    brief: "",
    said: "Pounding frame drums in 6/8, a distorted cello, still water",
    passage: "",
    sung: false,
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

Deno.test("a length no one set is the score's to settle, near what it is or its genre is", () => {
  const asked = {
    genre: { name: "Songs", instructions: "", words: "optional", seconds: 200 },
    sound,
    title: "",
    brief: "",
    said: "",
    passage: "",
    sung: true,
    words: "",
    seconds: null,
    note: "",
    before: null,
    learned: [],
    others: [],
  };
  assert(scorePrompt("", asked).includes("usually runs near 200"));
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

Deno.test("words asked for are sung, over how the piece stood, or refused by name", async () => {
  const plain = score.sections.map((s) => ({ ...s, words: [] as string[] }));
  const over = (words: string): Partial<Studio> => ({
    piece: async () => {
      const piece = await studioOf([]).studio.piece("");
      const genre = { name: "Rhythms", instructions: "", words, seconds: 60 };
      return { ...piece, asked: { ...piece.asked, genre, sung: false } };
    },
    take: () =>
      Promise.resolve({
        score: { ...score, sections: plain },
        song_id: "s",
        seconds: 90,
      }),
  });
  const asks = job("score", { note: 'with lyrics: "GOD ALONE"' });
  const { studio } = studioOf([], over("optional"));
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
  const mend = job("mend", { take_id: "t", section: 1, note: "Chant it" });
  const part = await runJob(studio, mend, {
    claude: says({ ...score.sections[1], sung: true }),
    play,
  });
  assertEquals((part.made as Made).score.sections[1]?.words, ["He was there"]);
  const never = studioOf([], over("none")).studio;
  for (const [asked, answer] of [
    [asks, { ...score, sung: true }],
    [mend, { ...score.sections[1], sung: true }],
  ] as const) {
    const end = await runJob(never, asked, { claude: says(answer), play });
    assertEquals([end.status, end.seconds], ["failed", 0]);
    assert(end.detail.startsWith("Rhythms is never sung"), end.detail);
  }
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
  const { studio } = studioOf([], {
    piece: async () => {
      const piece = await studioOf([]).studio.piece("");
      return { ...piece, asked: { ...piece.asked, words: given } };
    },
    line: async () => {
      const line = await studioOf([]).studio.line("");
      return { ...line, given: { ...line.given, sung: true, words: given } };
    },
  });
  // Left out, they are asked for again, and a score without them is never recorded.
  const again = await runJob(studio, job("score"), { claude: says(score, whole) });
  assertEquals(again.made, whole);
  const never = await runJob(studio, job("score"), { claude: says(score, score) });
  assertEquals(never.status, "failed");
  assert(never.detail.includes("GOD alone"), never.detail);
});

type Made = { score: Score };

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
        given: {
          said: "Joseph in the well",
          genre: null,
          sound: null,
          from: null,
          to: null,
          sung: null,
          words: "",
        },
        choices: {
          genres: [
            {
              id: "g1",
              name: "Scripture",
              instructions: "",
              words: "none",
              passage: "required",
            },
            {
              id: "g2",
              name: "Songs",
              instructions: "",
              words: "required",
              passage: "none",
            },
          ],
        },
      }),
    holds: (from) => Promise.resolve(from !== "12:500"),
    cover: () =>
      Promise.resolve({
        about: "A track",
        look: "Ochre and dusk",
        drawn: ["A tent"],
        beside: { bytes: new Uint8Array(3), type: "image/png" },
      }),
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
          genre: { name: "Songs", instructions: "", words: "optional", seconds: 200 },
          sound,
          title: "",
          brief: "",
          said: "",
          passage: "",
          sung: true,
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
  kind,
  note: "",
  take_id: null,
  section: null,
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

Deno.test("a mend with a note rewrites its section and keeps the length", async () => {
  const { studio } = studioOf([]);
  const quieter = {
    ...score.sections[0],
    seconds: 10,
    sound: ["solo ney, softer"],
  };
  const end = await runJob(studio, job("mend", { take_id: "t", section: 0, note: "Softer" }), {
    claude: says(quieter),
    play,
  });
  assertEquals((end.made as Made).score.sections[0], {
    ...quieter,
    seconds: 40,
  } as Score["sections"][0]);
  assertEquals((end.made as Made).score.sections[1], score.sections[1]);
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
    "ElevenLabs refused: body.chunks too long",
  );
  assertEquals(refusalIn(502, "<html>"), "ElevenLabs refused: status 502");
});

Deno.test("a sound is drafted from its inspiration, and a thin draft is refused", async () => {
  const { studio } = studioOf([]);
  const asked = job("sound", { track_id: null, sound_id: "s" });
  const draft = {
    description: "Wide.",
    wanted: ["low drones", "frame drums", "breath"],
    refused: ["bright synths"],
    tempo_low: 90,
    tempo_high: 60,
    voices: ["Low alto: close", "Old man: cracked, slow"],
    name: "Dry wind",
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
    claude: says({ ...draft, wanted: [] }),
  });
  assertEquals([thin.status, thin.made], ["failed", undefined]);
  const one = await runJob(studio, asked, {
    claude: says({ ...draft, voices: ["Low alto: close"] }),
  });
  assert(one.detail.includes("fewer than two voices"));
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

Deno.test("each voice of a sound is heard singing the same lines", async () => {
  const { studio, files } = studioOf([]);
  const plans: Plan[] = [];
  for (const note of ["Low baritone: weathered, close", "Bright soprano: clear"]) {
    const end = await runJob(studio, job("voice", { track_id: null, sound_id: "s", note }), {
      play: (plan) => {
        plans.push(plan);
        return Promise.resolve({ audio: new Uint8Array(1), song: null, seconds: 20 });
      },
    });
    assertEquals([end.status, end.detail, end.seconds, end.cost], ["done", "", 20, 0]);
  }
  const [low, high] = plans.map((p) => p.chunks[0] as unknown as Record<string, string[]>);
  assertEquals(low?.text, high?.text);
  assertEquals(low?.positive_styles?.[0], "Low baritone, weathered, close");
  assertEquals(high?.positive_styles?.[0], "Bright soprano, clear");
  assertEquals(low?.positive_styles?.slice(1), high?.positive_styles?.slice(1));
  assert(!low?.negative_styles?.includes("vocals"));
  assertEquals(low?.conditioning_ref, undefined);
  assert([...files].every((f) => f.startsWith("s/")));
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

Deno.test("a line is read within its genre's rules, and what was chosen is not read again", async () => {
  const read = {
    title: "The Well",
    genre: "Scripture",
    from: "12:15",
    to: "",
    sung: true,
    brief: "Down in the dark.",
  };
  const { studio } = studioOf([]);
  const end = await runJob(studio, job("read"), {
    claude: says({ ...read, from: "12:500" }, read),
  });
  assertEquals(end.made, {
    title: "The Well",
    slug: "the-well",
    genre_id: "g1",
    from: "12:15",
    to: "12:15",
    sung: false,
    brief: read.brief,
  });
  const sung = studioOf([], {
    line: async () => {
      const line = await studio.line("");
      return { ...line, given: { ...line.given, sung: true } };
    },
  });
  const song = await runJob(sung.studio, job("read"), {
    claude: says({ ...read, genre: "Songs" }),
  });
  const made = song.made as {
    genre_id: string;
    from: string | null;
    sung: boolean;
  };
  assertEquals([made.genre_id, made.from, made.sung], ["g2", null, true]);
  const none = await runJob(studio, job("read"), {
    claude: says({ ...read, from: "" }, { ...read, from: "" }),
  });
  assert(none.detail.includes("begins from verses"));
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
