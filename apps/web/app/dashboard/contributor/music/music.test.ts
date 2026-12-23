import assert from "node:assert/strict";
import { test } from "node:test";
import {
  amountIn,
  dayIn,
  directionOf,
  failedOf,
  fitOf,
  followsIn,
  gapOf,
  heardAs,
  isAsWritten,
  isScoreText,
  isStalled,
  type Job,
  lengthsWith,
  lineBack,
  lineSaid,
  linesChanged,
  lyricsIn,
  type Month,
  makingOf,
  namedSamples,
  newsOf,
  partAgain,
  partFollows,
  partFrom,
  partSet,
  passageIn,
  putBack,
  renamedIn,
  type Score,
  saidIn,
  sameMusic,
  scorePasted,
  scoreText,
  secondsIn,
  singing,
  soundName,
  stagesOf,
  standingOf,
  stretchOf,
  stylesIn,
  sungAlike,
  sungBy,
  tempoIn,
  unchangedOf,
  variantName,
  voiceIn,
  wordsOf,
} from "./music.ts";

const read = (typed: string, lyrics?: string) => {
  const said = saidIn(typed, lyrics);
  assert.ok(!("error" in said), "error" in said ? said.error : "");
  return said;
};
const why = (typed: string, lyrics?: string) => {
  const said = saidIn(typed, lyrics);
  return "error" in said ? said.error : "";
};

test("a prompt gives up its verses and whether it is sung, and never picks a sound", () => {
  assert.deepEqual(read("12:4-20 the well, in deep desert, instrumental"), {
    said: "12:4-20 the well, in deep desert, instrumental",
    title: "The well",
    passage: { from: "12:4", to: "12:20", shown: "12:4-20" },
    sung: false,
    words: "",
  });
  const song = read("a song about gratitude before asking");
  assert.equal(song.title, "Gratitude before asking");
  assert.equal(song.sung, true);
  assert.equal(read("Still like the hour before dawn").sung, null);
  assert.equal(read("a steady beat for a long walk").title, "A steady beat for a long walk");
  assert.equal(read('"God alone"').title, "God alone");
  assert.equal(
    read("one two three four five six for the seventh").title,
    "One two three four five six",
  );
});

test("a prompt is one track however many lines it runs to", () => {
  assert.equal(read("Dawn\n\nRain").said, "Dawn\n\nRain");
  assert.equal(read("la\n".repeat(60)).title, "La la la la la la la la");
  assert.equal(why("1:9 past the end"), "1:9 is not in the Quran.");
  assert.equal(read("55:1").title, "Sura 55:1");
  assert.match(why("a ".repeat(1200)), /2,000/);
  assert.match(why(" "), /Say what/);
});

test("lyrics are parted from what is said about them, whole and in order", () => {
  const lyrics = "Five in a room,\ntalking low.\nHe is the sixth.\n\nHere.\nAlready here.";
  const song = `A song about God's presence. Lyrics:\n\n${lyrics}`;
  assert.deepEqual(lyricsIn(song), { about: "A song about God's presence.", lyrics });
  assert.deepEqual(lyricsIn(lyrics), { about: "", lyrics });
  assert.deepEqual(lyricsIn('a slow chant with lyrics: "GOD ALONE"'), {
    about: "a slow chant",
    lyrics: "GOD ALONE",
  });
  assert.equal(lyricsIn("a song with honest lyrics about rain"), null);
  assert.equal(lyricsIn("Slow drums\nand a low voice"), null);
  const said = read(song);
  assert.deepEqual(
    [said.said, said.title, said.sung, said.words],
    ["A song about God's presence.", "God's presence", true, lyrics],
  );
  // Alone, they name the track by their first line that is sung.
  const alone = read("", `[Verse]\n${lyrics}`);
  assert.deepEqual([alone.said, alone.title], ["Five in a room,", "Five in a room"]);
  assert.equal(read("Slow, one voice, instrumental", lyrics).sung, true);
  assert.match(why("", "a\n".repeat(2100)), /4,000/);
  // Verses are read from what is said, never from the lyrics.
  assert.equal(read("", "He is the sixth 58:7\nHere").passage, null);
});

test("lyrics that differ in marks alone are sung alike", () => {
  assert.ok(sungAlike("Here.\n\nAlready here", "[Chorus]\nhere, already here!"));
  assert.ok(!sungAlike("Here.", "There."));
});

test("the Line says only what the words settle", () => {
  assert.equal(heardAs(""), "");
  assert.equal(heardAs("the hour before dawn, by still water"), "");
  assert.equal(heardAs("12:4-20 in still water"), "Sura 12:4-20");
  assert.equal(heardAs("Dawn\nRain"), "");
});

test("a length that is not among those offered is offered too", () => {
  assert.deepEqual(
    lengthsWith(200).map((l) => l.label),
    ["1", "2", "3", "3:20", "5"],
  );
  assert.equal(lengthsWith(180).length, 4);
});

test("the steps of what is being made follow from one job to the next", () => {
  const at = (kind: string, status: string, created: string, ended?: string): Job => ({
    kind,
    status,
    created_at: created,
    started_at: status === "queued" ? null : `${created}s`,
    finished_at: ended ?? null,
  });
  const states = (jobs: Job[]) => stagesOf(jobs)?.stages.map((s) => `${s.label} ${s.state}`);
  assert.equal(stagesOf([at("cover", "running", "1"), at("take", "done", "1", "2")]), null);
  const read = at("read", "done", "1", "2");
  const score = at("score", "done", "2", "3");
  assert.deepEqual(states([at("read", "running", "1")]), ["Idea now", "Draft next"]);
  const takes = stagesOf([
    at("take", "running", "3"),
    at("take", "done", "3", "4"),
    read,
    score,
    at("score", "done", "0", "0"),
  ]);
  assert.equal(takes?.title, "Making 2 takes");
  // The draft it is recorded from was read in between, so the wait is its own.
  assert.equal(takes?.since, "3s");
  assert.deepEqual(
    takes?.stages.map((s) => s.state),
    ["now"],
  );
  // Another take of the score there is.
  assert.deepEqual(states([read, score, at("take", "running", "9")]), ["Takes now"]);
  const waits = stagesOf([at("score", "queued", "9"), read, score]);
  assert.deepEqual([waits?.title, waits?.since], [null, null]);
  assert.deepEqual(
    waits?.stages.map((s) => s.state),
    ["next"],
  );
});

test("a track is renamed in the Line only when it is told to be", () => {
  assert.equal(renamedIn("Call it Before Dawn"), "Before Dawn");
  assert.equal(renamedIn("rename to The Well"), "The Well");
  assert.equal(renamedIn("slower, and let it call out"), null);
});

const month = (used: Partial<Month["used"]> = {}): Month => ({
  dollars: 20,
  used: { seconds: 0, covers: 0, dollars: 0, ...used },
});
const job = (kind: string, status: string, at = "1"): Job => ({ kind, status, created_at: at });

test("what is being made is said, a cover aside, and what the month holds back", () => {
  assert.equal(makingOf([], month()), null);
  assert.equal(makingOf([job("cover", "running")], month()), null);
  assert.equal(makingOf([job("read", "running")], month()), "Being written");
  assert.equal(makingOf([job("read", "queued")], month()), "Waiting to be written");
  assert.equal(makingOf([job("take", "queued")], month()), "Waiting to be made");
  assert.equal(makingOf([job("take", "queued"), job("take", "running")], month()), "Being made");
  assert.equal(makingOf([job("take", "queued")], month({ dollars: 20 })), "Waiting to be made");
  assert.equal(makingOf([job("score", "queued")], month({ dollars: 20 })), "Waits for next month");
});

test("a wait is only blamed on the studio once it is long and nothing runs", () => {
  const asked = "2026-01-01T00:00:00Z";
  const later = (minutes: number) => Date.parse(asked) + minutes * 60_000;
  assert.equal(isStalled([job("read", "queued", asked)], 0, later(1)), false);
  assert.equal(isStalled([job("read", "queued", asked)], 0, later(3)), true);
  assert.equal(isStalled([job("read", "queued", asked)], 1, later(3)), false);
  assert.equal(isStalled([job("read", "done", asked)], 0, later(3)), false);
});

test("a failure stands until something is asked again", () => {
  assert.equal(failedOf([job("score", "failed", "1"), job("score", "queued", "2")]), null);
  assert.equal(failedOf([job("take", "failed", "2"), job("score", "done", "1")])?.kind, "take");
  assert.equal(failedOf([job("cover", "failed", "3"), job("take", "done", "1")]), null);
  const at = "2026-12-22T10:00:00Z";
  const told = (detail: string, minutes: number) =>
    newsOf(
      { ...job("take", "failed"), detail, finished_at: at },
      Date.parse(at) + minutes * 60_000,
    );
  assert.equal(told("ElevenLabs refused.", 1), "ElevenLabs refused.");
  assert.equal(told("", 1), "It was not made.");
  assert.equal(told("ElevenLabs refused.", 11), null);
  assert.equal(
    told(`The score did not hold: ${"too long ".repeat(40)}`, 1),
    "The score did not hold.",
  );
});

test("a writing that changed nothing is told of until something is asked again", () => {
  const same = { ...job("score", "done", "1"), detail: "Nothing changed." };
  assert.equal(unchangedOf([same]), same);
  assert.equal(unchangedOf([job("score", "done", "1")]), null);
  assert.equal(unchangedOf([same, job("take", "queued", "2")]), null);
});

test("a track says the first thing it still needs", () => {
  const added = { studio: false, heard: true, artists: 0, rights: null, note: "", takes: 0 };
  assert.equal(gapOf({ ...added, heard: false }), "recording");
  assert.equal(gapOf(added), "by");
  assert.equal(gapOf({ ...added, artists: 1 }), "why");
  assert.equal(gapOf({ ...added, artists: 1, rights: "licensed" }), "note");
  assert.equal(gapOf({ ...added, artists: 1, rights: "original" }), null);
  const made = { ...added, studio: true, heard: false, artists: 1, rights: "original" };
  assert.equal(gapOf(made), "recording");
  assert.equal(standingOf({ ...made, takes: 2 }, [], month()), "Choose from 2 takes");
  assert.equal(standingOf({ ...made, takes: 1 }, [], month()), "Listen, then make it live");
  assert.equal(standingOf(made, [job("score", "failed")], month()), "Not made");
  assert.equal(standingOf(made, [job("score", "running")], month()), "Being written");
});

const part = (name: string, words: string[]) => ({
  name,
  seconds: 30,
  sound: ["oud"],
  words,
  verses: [],
});
const score: Score = {
  idea: "",
  key: "D minor",
  tempo: 70,
  sections: [part("Opening", []), part("Verse", ["One", "Two"]), part("Close", ["Three"])],
};

test("changed words go back to the parts that sing them, where they still fit", () => {
  assert.equal(wordsOf(score), "One\nTwo\n\nThree");
  assert.equal(wordsOf(null), "");
  const next = singing(score, "First\nSecond\n\nThird");
  assert.deepEqual(
    next?.sections.map((s) => s.words),
    [[], ["First", "Second"], ["Third"]],
  );
  // A verse parted in two, or two run together, still falls into them by its lines.
  assert.deepEqual(singing(score, "First\n\nSecond\n\nThird")?.sections, next?.sections);
  assert.deepEqual(singing(score, "First\nSecond\nThird")?.sections, next?.sections);
  assert.equal(singing(score, "All one block"), null);
});

test("values are read as people say them", () => {
  assert.deepEqual(stylesIn("oud, ney, and hand drums"), ["oud", "ney", "hand drums"]);
  assert.deepEqual(tempoIn("60 to 80"), { low: 60, high: 80 });
  assert.deepEqual(tempoIn("Slow"), { low: 50, high: 72 });
  assert.equal(tempoIn("80 to 60"), null);
  assert.deepEqual(["2024-05-01", "May 1, 2024", "2024-02-31", "May 1", "soon"].map(dayIn), [
    "2024-05-01",
    "2024-05-01",
    null,
    null,
    null,
  ]);
  assert.deepEqual(["250 minutes", "$20", "1,200", "none"].map(amountIn), [250, 20, 1200, null]);
  assert.deepEqual(passageIn("Sura 12:4 - 20"), { from: "12:4", to: "12:20", shown: "12:4-20" });
  assert.deepEqual(passageIn("the well"), { error: "Verses such as 12:4-20." });
});

test("a sound's training says its steps, and what is asked of it is read a line at a time", () => {
  const at = "2026-12-22T10:00:00Z";
  const sound = { kind: "sound", status: "done", created_at: "a", finished_at: at };
  const sample = { kind: "sample", status: "running", created_at: at, started_at: at };
  const steps = stagesOf([sample, { ...sample }, sound]);
  assert.equal(steps?.title, "Making 2 samples");
  assert.deepEqual(
    steps?.stages.map((s) => `${s.label} ${s.state}`),
    ["Preset done", "Samples now"],
  );
  const heard = stagesOf([{ ...sample, kind: "hear" }]);
  assert.deepEqual(
    heard?.stages.map((s) => s.label),
    ["Listening", "Preset", "Samples"],
  );
  assert.deepEqual(stylesIn("lyre, bright and dry\nframe drums"), [
    "lyre, bright and dry",
    "frame drums",
  ]);
  assert.deepEqual(stylesIn("oud, ney and hand drums"), ["oud", "ney and hand drums"]);
});

test("a sample keeps its name when another is let go", () => {
  const sample = (added = false, let_go = false) => ({ added, let_go });
  const all = namedSamples([sample(), sample(true), sample(false, true), sample()]);
  assert.deepEqual(
    all.map((s) => s.name),
    ["Sample 3", "Our recording", "Sample 2", "Sample 1"],
  );
});

test("a preset is an artist, with one of their works where it is named", () => {
  assert.deepEqual(followsIn(" Ana Lindqvist: Still "), { artist: "Ana Lindqvist", work: "Still" });
  assert.deepEqual(followsIn("Ana Lindqvist - Still: Part 2"), {
    artist: "Ana Lindqvist",
    work: "Still: Part 2",
  });
  assert.deepEqual(followsIn("Anne-Marie Holt"), { artist: "Anne-Marie Holt", work: "" });
  assert.deepEqual(
    [
      { artist: "Ana Lindqvist", work: "Still" },
      { artist: "Velvet", work: "" },
    ].map((f) => [soundName(f), variantName(f)]),
    [
      ["Still by Ana Lindqvist", "Still"],
      ["Velvet", "Overall"],
    ],
  );
});

test("a draft's parts are written by hand, and one is new only where it would be heard", () => {
  const score: Score = {
    idea: "Here",
    key: "D minor",
    tempo: 72,
    sections: [
      {
        name: "Room",
        seconds: 40,
        sound: ["solo voice, close"],
        words: ["Five in a room,"],
        verses: [],
      },
      { name: "Road", seconds: 30, sound: ["low drums"], words: [], verses: [] },
    ],
  };
  const set = (at: number, field: "words" | "sound", typed: string) => {
    const made = partSet(score, at, field, typed);
    assert.ok(!("error" in made), "error" in made ? made.error : "");
    return made;
  };
  const sung = set(1, "words", "Three on a road,\n\nlate,\n");
  assert.deepEqual(sung.sections[1]?.words, ["Three on a road,", "late,"]);
  assert.deepEqual(sung.sections[0], score.sections[0]);
  assert.deepEqual(set(0, "sound", "Solo voice, close. Rain at 3.5 seconds.").sections[0]?.sound, [
    "Solo voice, close",
    "Rain at 3.5 seconds",
  ]);
  assert.ok(sameMusic(score, set(0, "words", "five in a room")));
  assert.ok(!sameMusic(score, sung));
  assert.equal(directionOf(["New: solo voice, close", "rain."]), "Solo voice, close. Rain.");
  assert.ok(sameMusic(score, set(0, "sound", "Solo voice, close.")));
  assert.deepEqual(set(0, "sound", "- Low drone.\n- Soft drum.").sections[0]?.sound, [
    "Low drone",
    "Soft drum",
  ]);
  assert.ok("error" in partSet(score, 0, "sound", " ; "));
  assert.ok("error" in partSet(score, 0, "words", "la\n".repeat(30)));
  assert.ok("error" in partSet(score, 2, "words", "la"));
});

test("who sings is read from a prompt only where it plainly says", () => {
  assert.equal(voiceIn("Patience, with a soft female voice"), "female");
  assert.equal(voiceIn("a woman singing alone"), "female");
  assert.equal(voiceIn("sung by a man, low and close"), "male");
  assert.equal(voiceIn("male vocals and a female singer behind"), "both");
  assert.equal(voiceIn("a duet at dawn"), "both");
  assert.equal(voiceIn("a female voice, not a male one"), "female");
  assert.equal(voiceIn("the woman at the well"), null);
  assert.equal(voiceIn("slow, no drums"), null);
  // A voice asked for is a track that is sung.
  const said = saidIn("Rain, with a female voice");
  assert.equal("sung" in said && said.sung, true);
  assert.equal(sungBy("female"), "a female voice");
  assert.equal(sungBy(null), "vocals");
});

test("a whole score is one text, each part with its lyrics and what is heard", () => {
  const part = { seconds: 20, verses: [] };
  const text = scoreText(
    "Rain",
    {
      idea: "Slow rain.",
      key: "D minor",
      tempo: 70,
      voice: "female",
      sections: [
        { ...part, name: "Intro", sound: ["New: low drone"], words: [] },
        { ...part, name: "Verse 1", sound: ["ney enters", "Soft drum."], words: ["One", "Two"] },
      ],
    },
    40.6,
  );
  assert.ok(
    text.startsWith(
      [
        "Rain\n0:40, D minor, 70 BPM, a female voice\nSlow rain.",
        "[Intro] 20 seconds\nMusic:\n- Low drone.",
        "[Verse 1] 20 seconds\nLyrics:\nOne\nTwo\nMusic:\n- Ney enters.\n- Soft drum.",
        "If this is rewritten",
      ].join("\n\n"),
    ),
  );
});

test("a copied score is read back whole, in part, and never with a part lost", () => {
  const part = { seconds: 20, verses: [] };
  const score: Score = {
    idea: "Slow rain.",
    key: "D minor",
    tempo: 70,
    voice: "female",
    sections: [
      { ...part, name: "Intro", sound: ["New: low drone"], words: [] },
      { ...part, name: "Verse 1", sound: ["ney enters", "Soft drum."], words: ["One", "Two"] },
      { ...part, name: "Chorus", sound: ["full band"], words: ["Music"] },
      { ...part, name: "Chorus", sound: ["full band again"], words: ["Again"] },
    ],
  };
  const copied = scoreText("Rain", score, 80);
  assert.ok(isScoreText(copied));
  assert.ok(!isScoreText("One\n[softly]\nTwo"));
  assert.deepEqual(scorePasted(copied, score), score);
  const at = (text: string, i: number) => {
    const read = scorePasted(text, score);
    assert.ok(!("error" in read), "error" in read ? read.error : "");
    assert.deepEqual(
      read.sections.filter((_, n) => n !== i),
      score.sections.filter((_, n) => n !== i),
    );
    return read.sections[i];
  };
  // As an assistant gives it back: one part, in its own marks, with something said before and after.
  const back =
    "Here it is.\n\n**[Verse 1] 14 seconds**\n\n**Lyrics:**\nOne\n\nThree\n\n**Music:**\n- Ney runs.\n- Drum doubles.\n\nWant the chorus too?";
  assert.deepEqual(at(back, 1), {
    ...part,
    name: "Verse 1",
    seconds: 14,
    words: ["One", "Three"],
    sound: ["Ney runs", "Drum doubles"],
  });
  assert.deepEqual(at("[intro]\nMusic: high drone", 0)?.sound, ["high drone"]);
  assert.deepEqual(at("[Verse 1]\nLyrics:\n(none)", 1)?.words, []);
  const wrong = (text: string) => {
    const read = scorePasted(text, score);
    return "error" in read ? read.error : null;
  };
  assert.match(wrong("[Verse 2]\nLyrics:\nOne") ?? "", /no part named Verse 2/);
  assert.match(wrong("[Chorus]\nLyrics:\nOne") ?? "", /as many times/);
  assert.match(wrong("[Verse 1]\nOne") ?? "", /which are music/);
  assert.match(wrong("One\nTwo") ?? "", /No part is named/);
  assert.match(wrong("[Verse 1] 2 seconds\nMusic:\n- Ney") ?? "", /3 to 120/);
});

test("a part of a draft goes back to how it was recorded, and what else changed stays", () => {
  const part = (name: string, sound: string, words: string[], seconds = 20) => ({
    name,
    seconds,
    sound: [sound],
    words,
    verses: [],
  });
  const of = (...sections: Score["sections"]): Score => ({
    idea: "",
    key: "D minor",
    tempo: 72,
    sections,
  });
  const take = of(
    part("Verse", "low voice", ["Old"]),
    part("Break", "drums", []),
    part("End", "one chord", ["Last"]),
  );
  const draft = of(
    part("Verse", "bright voice", ["New"], 26),
    part("Break", "toms", []),
    part("End", "one chord", ["Later"]),
  );
  const one = putBack(draft, take, "sound", 0);
  assert.deepEqual(one?.sections[0], part("Verse", "low voice", ["New"]));
  assert.deepEqual(one?.sections[1], draft.sections[1]);
  const all = putBack(draft, take, "sound", null);
  assert.deepEqual(
    all?.sections.map((s) => [s.sound, s.seconds, s.words]),
    take.sections.map((s, i) => [s.sound, s.seconds, draft.sections[i]?.words]),
  );
  assert.deepEqual(putBack(draft, take, "words", 2)?.sections[2], take.sections[2]);
  assert.ok(all && sameMusic(take, putBack(all, take, "words", null) as Score));
  assert.equal(putBack(draft, take, "sound", 3), null);
  // One asked for again as it is written is a change of its own, and either way back takes it off.
  const again = partAgain(take, 1, 7) as Score;
  assert.ok(!sameMusic(take, again));
  const [was, is] = [take.sections[1], again.sections[1]];
  assert.ok(was && is && isAsWritten(was, is));
  for (const field of ["words", "sound"] as const)
    assert.deepEqual(putBack(again, take, field, 1), take);
  assert.equal(partAgain(take, 3, 7), null);
  // In another key it is another piece, with no part to go back to.
  assert.equal(putBack({ ...draft, key: "E minor" }, take, "sound", 0), null);
});

test("a part is recorded again from a place in it, and its start stays", () => {
  const part = (name: string, seconds: number, words: string[]) => ({
    name,
    seconds,
    sound: ["oud"],
    words,
    verses: [],
  });
  const take: Score = {
    idea: "",
    key: "D minor",
    tempo: 72,
    sections: [part("Verse 1", 20, ["a", "b", "c", "d"]), part("Break", 10, [])],
  };
  const from = (...[score, at, seconds, lines]: [Score, number, number, number | null]) =>
    partFrom(score, take, at, seconds, lines, 7);
  const half = from(take, 0, 10.06, null) as Score;
  assert.deepEqual(half.sections[0]?.kept, { seconds: 10, lines: 2 });
  assert.equal(half.sections[0]?.again, 7);
  assert.ok(!sameMusic(take, half));
  // A person says the line, and one with nothing sung has none.
  assert.equal((from(take, 0, 10, 3) as Score).sections[0]?.kept?.lines, 3);
  assert.equal((from(take, 1, 5, null) as Score).sections[1]?.kept?.lines, 0);
  // Too near either end there is nothing to keep, or nothing to record.
  for (const seconds of [1, 18]) assert.ok("error" in from(take, 0, seconds, null));
  // Lines sung before it stay as they were sung; those after it may be others.
  const said = (words: string[]) => ({ ...take, sections: [part("Verse 1", 20, words)] });
  assert.ok("error" in from(said(["x", "b", "c", "d"]), 0, 10, null));
  assert.ok(!("error" in from(said(["a", "b", "x"]), 0, 10, null)));
  // Asked for whole, or put back, its start is kept no longer; another part's is.
  assert.equal(partAgain(half, 0, 9)?.sections[0]?.kept, undefined);
  assert.deepEqual(partAgain(half, 1, 9)?.sections[0]?.kept, { seconds: 10, lines: 2 });
  assert.deepEqual(putBack(half, take, "words", 0), take);
});

test("a part follows another's recording, by a press or in its text", () => {
  const part = (name: string, words: string[]) => ({
    name,
    seconds: 20,
    sound: ["Oud."],
    words,
    verses: [],
  });
  const take: Score = {
    idea: "",
    key: "D minor",
    tempo: 72,
    sections: [part("Verse 1", ["a"]), part("Verse 2", ["b"])],
  };
  const led = partFollows(take, 1, 0) as Score;
  assert.equal(led.sections[1]?.follows, 0);
  assert.ok(!sameMusic(take, led));
  const [was, is] = [take.sections[1], led.sections[1]];
  assert.ok(was && is && isAsWritten(was, is));
  assert.deepEqual(partFollows(led, 1, null), take);
  assert.deepEqual(putBack(led, take, "sound", 1), take);
  assert.deepEqual(putBack(led, take, "words", 1), take);
  for (const other of [1, 2, -1]) assert.ok("error" in partFollows(take, 1, other));
  // Its text says so, and is read back the same way; a text that says nothing of it leaves it.
  const copied = scoreText("Rain", led, 40);
  assert.ok(copied.includes("[Verse 2] 20 seconds\nFollows: Verse 1\nLyrics:\nb"));
  assert.deepEqual(scorePasted(copied, take), led);
  assert.deepEqual(scorePasted("[Verse 2]\nLyrics:\nb", led), led);
  assert.deepEqual(scorePasted("[Verse 2]\nFollows: none", led), take);
  assert.ok("error" in scorePasted("[Verse 2]\nFollows: Verse 9", take));
  // Within the lyrics it is a line of the song.
  const sung = scorePasted("[Verse 2]\nLyrics:\nFollows: me", take) as Score;
  assert.deepEqual(sung.sections[1]?.words, ["Follows: me"]);
});

test("one change among a part's lines is taken back and the others stay", () => {
  const was = ["In Your Kingdom", "Nothing pending", "Nothing owed", "You"];
  const is = ["In Your Kingdom,", "Nothing's pending", "Nothing owed", "Only You", "Amen"];
  const changes = linesChanged(was, is);
  assert.deepEqual(changes.map(lineSaid), [
    "Was \u201cNothing pending\u201d",
    "Was \u201cYou\u201d",
  ]);
  const [pending] = changes;
  assert.ok(pending);
  assert.deepEqual(lineBack(is, pending), ["In Your Kingdom,", "Nothing pending", ...is.slice(2)]);
  const [out, put] = linesChanged(["a", "b", "c"], ["b", "x", "c"]);
  assert.ok(out && put);
  assert.deepEqual(
    [lineSaid(out), lineSaid(put)],
    ["Taken out \u201ca\u201d", "Added \u201cx\u201d"],
  );
  assert.deepEqual(lineBack(["b", "x", "c"], out), ["a", "b", "x", "c"]);
  assert.deepEqual(lineBack(["b", "x", "c"], put), ["b", "c"]);
  // One change alone, or a part written anew, goes back whole.
  assert.deepEqual(linesChanged(["a", "b"], ["a", "c"]), []);
  assert.deepEqual(linesChanged(["a", "b"], ["c", "d"]), []);
  assert.deepEqual(linesChanged(["a", "b"], ["A.", "b"]), []);
});

test("a part stands at its share of the recording, which runs near what was asked", () => {
  const parts = [{ seconds: 10 }, { seconds: 30 }, { seconds: 20 }];
  assert.deepEqual(stretchOf(parts, 1, 120), { from: 20, to: 80 });
  assert.deepEqual(stretchOf(parts, 2, 60), { from: 40, to: 60 });
});

test("a part's length is typed as it is said, and offered where its lyrics grew or shrank", () => {
  for (const [typed, seconds] of [
    ["33", 33],
    ["0:33", 33],
    ["1:05", 65],
    [" 33 seconds ", 33],
    ["33s", 33],
    ["soon", null],
    ["", null],
  ] as const)
    assert.equal(secondsIn(typed), seconds, typed);
  const score: Score = {
    idea: "",
    key: "E minor",
    tempo: 132,
    sections: ["Verse", "Chorus"].map((name) => ({
      name,
      seconds: 18,
      sound: ["drums"],
      words: ["one", "two", "three", "four"],
      verses: [],
    })),
  };
  const longer = partSet(score, 0, "seconds", "0:28");
  assert.ok(!("error" in longer));
  assert.deepEqual(
    longer.sections.map((s) => s.seconds),
    [28, 18],
  );
  for (const typed of ["2", "121", "long"])
    assert.ok("error" in partSet(score, 0, "seconds", typed));

  const [was] = score.sections as [Score["sections"][number]];
  const sung = (lines: number, seconds: number) => ({
    seconds,
    words: Array.from({ length: lines }, () => "la"),
  });
  // Seven lines at the pace of four in eighteen seconds.
  assert.equal(fitOf(was, sung(7, 18)), 32);
  assert.equal(fitOf(was, sung(2, 18)), 9);
  assert.equal(fitOf(was, sung(7, 31)), null);
  assert.equal(fitOf(was, sung(4, 30)), null);
  assert.equal(fitOf({ seconds: 12, words: [] }, sung(4, 12)), null);
  assert.equal(fitOf(was, sung(29, 18)), 120);
});
