// The failure paths, without a model or a database: a fetch that plays both. A busy model, a
// batch with a hole, a title that is no theme or figure with passages, and a whole batch each
// end the way the runner expects, and the run's row says what happened.
import { assertEquals, assertRejects } from "@std/assert";
import { SuggestError } from "./errors.ts";
import { runOnce } from "./run.ts";
import { BATCH_SIZE, MODEL, PROMPT_VERSION, QUESTIONS } from "./shelves.ts";
import { suggest } from "./suggest.ts";
import { foreignTerm } from "./text.ts";

Deno.env.set("SUPABASE_URL", "http://db.test");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service");
Deno.env.set("OPENAI_API_KEY", "key");

const chapters = Array.from({ length: 114 }, (_, i) => ({
  chapter_number: i + 1,
  verse_count: 50,
  title_english: `Sura ${i + 1}`,
  title_transliterated: `S${i + 1}`,
}));
const appendices = Array.from({ length: 38 }, (_, i) => ({
  appendix_number: i + 1,
  title: `Appendix ${i + 1}`,
}));

const THEMES = ["Mercy", "Justice", "Patience", "Gratitude", "Prayer", "Guidance"];
const FIGURES = [
  "Adam",
  "Noah",
  "Abraham",
  "Lot",
  "Ishmael",
  "Isaac",
  "Jacob",
  "Joseph",
  "Moses",
  "Aaron",
];

/**
 * The themes and figures the topics table holds, as PostgREST gives them: each title's passages
 * out of order, to be put in theirs. Charity is a theme the new batch leaves for a kept card;
 * Honesty has no passages yet, so no card may name it.
 */
const subjects = (passages = (title: string) => [`${title.length}:1`, `2:${title.length}-9`]) =>
  [
    ...[...THEMES, "Charity", "Honesty"].map((title) => ({ title, kind: "theme" })),
    ...FIGURES.map((title) => ({ title, kind: "figure" })),
  ].map((t) => ({
    ...t,
    id: `topic-${t.title}`,
    slug: t.title.toLowerCase(),
    library_topic_passages:
      t.title === "Honesty"
        ? []
        : passages(t.title)
            .map((ref, i) => ({ position: i + 1, ref }))
            .reverse(),
  }));

/** A complete, valid answer. */
const wholeBatch = () => [
  {
    section: "today",
    slot: "today",
    kind: "verse",
    title: "Verse of the day",
    note: "",
    chapter: 2,
    verse: 3,
    appendix: null,
  },
  ...THEMES.map((t, i) => ({
    section: "themes",
    slot: `theme-${i + 1}`,
    kind: "search",
    title: t,
    note: "what you find",
    chapter: null,
    verse: null,
    appendix: null,
  })),
  ...FIGURES.map((t, i) => ({
    section: "figures",
    slot: `figure-${i + 1}`,
    kind: "search",
    title: t,
    note: "the story",
    chapter: null,
    verse: null,
    appendix: null,
  })),
  ...[
    "Why was the Quran revealed in Arabic?",
    "What does the Quran say about intercession?",
    "How should the Contact Prayers be observed?",
    "What happened to Jonah after the fish?",
    ...Array.from({ length: QUESTIONS - 4 }, (_, i) => `What does sura ${i + 2} teach?`),
  ].map((q, i) => ({
    section: "questions",
    slot: `question-${i + 1}`,
    kind: "question",
    title: q,
    note: "",
    chapter: null,
    verse: null,
    appendix: null,
  })),
  ...[1, 2, 3].map((n) => ({
    section: "appendices",
    slot: `appendix-${n}`,
    kind: "appendix",
    title: `Appendix ${n}`,
    note: "why",
    chapter: null,
    verse: null,
    appendix: n,
  })),
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

interface Fakes {
  /** The model's answer to a proposal turn. */
  model: () => Response;
  /** The themes and figures the topics table holds. By default all but Honesty have passages. */
  topics?: ReturnType<typeof subjects>;
  /** The cards on the shelves now. By default there are none. */
  current?: Record<string, unknown>[];
}

/**
 * A fetch that answers as PostgREST and as the model. Records every publish, every brief the
 * model is given, every run row, and any request to anywhere else.
 */
function fakeFetch(fakes: Fakes | (() => Response)) {
  const f: Fakes = typeof fakes === "function" ? { model: fakes } : fakes;
  const published: unknown[] = [];
  const briefs: string[] = [];
  const runs: Record<string, unknown>[] = [];
  const others: string[] = [];
  const fetcher: typeof fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("openai.com")) {
      const body = JSON.parse(String(init?.body)) as { messages: Array<{ content: string }> };
      briefs.push(body.messages[1].content);
      return Promise.resolve(f.model());
    }
    if (url.includes("/rest/v1/quran_chapters")) return Promise.resolve(json(chapters));
    if (url.includes("/rest/v1/quran_documents")) return Promise.resolve(json(appendices));
    if (url.includes("/rest/v1/library_topics"))
      return Promise.resolve(json(f.topics ?? subjects()));
    // The day's verse is looked up as one row; verse 40 here runs long.
    if (url.includes("/rest/v1/quran_verses"))
      return Promise.resolve(
        json({
          verse_number: 3,
          english: url.includes("verse_number=eq.40")
            ? Array(120).fill("word").join(" ")
            : "Who believe in the unseen.",
        }),
      );
    if (url.includes("/rest/v1/quran_suggestions?")) return Promise.resolve(json(f.current ?? []));
    if (url.includes("/rest/v1/rpc/replace_quran_suggestions")) {
      published.push(JSON.parse(String(init?.body)));
      return Promise.resolve(json(BATCH_SIZE));
    }
    if (url.includes("/rest/v1/quran_suggestion_runs")) {
      runs.push(JSON.parse(String(init?.body)));
      return Promise.resolve(new Response(null, { status: 201 }));
    }
    if (!url.startsWith("http://db.test/")) others.push(url);
    return Promise.resolve(new Response(`unexpected ${url}`, { status: 500 }));
  };
  return { fetcher, published, briefs, runs, others };
}

const completion = (proposals: unknown[]) =>
  json({ choices: [{ message: { content: JSON.stringify({ proposals }) } }] });

Deno.test("a busy model is a model error and publishes nothing", async () => {
  const { fetcher, published } = fakeFetch(() => new Response("busy", { status: 429 }));
  const error = await assertRejects(
    () => suggest({ fetch: fetcher, retryDelayMs: 0 }),
    SuggestError,
  );
  assertEquals(error.code, "model");
  assertEquals(published.length, 0);
});

Deno.test("a batch with a slot still missing after the repair round publishes nothing", async () => {
  const { fetcher, published } = fakeFetch(() => completion(wholeBatch().slice(1)));
  const error = await assertRejects(() => suggest({ fetch: fetcher }), SuggestError);
  assertEquals(error.code, "incomplete");
  assertEquals(error.rejected.includes("today: missing"), true);
  assertEquals(published.length, 0);
});

Deno.test("a slot that fails once is sent back and the corrected card is published", async () => {
  let calls = 0;
  const { fetcher, published } = fakeFetch(() => {
    calls++;
    if (calls === 1) {
      const batch = wholeBatch();
      batch[16].title = "Adam"; // figure-10 repeats figure-1
      return completion(batch);
    }
    return completion([wholeBatch()[16]]);
  });
  const result = await suggest({ fetch: fetcher });
  assertEquals(calls, 2);
  assertEquals(result.written, BATCH_SIZE);
  assertEquals(
    result.rejected.some((r) => r.startsWith("figure-10:") && r.endsWith("(sent back once)")),
    true,
  );
  assertEquals(published.length, 1);
});

Deno.test("a question card that is not a question is sent back, and a question card carries only its question", async () => {
  const question = (batch: ReturnType<typeof wholeBatch>) =>
    batch.findIndex((c) => c.slot === "question-2");
  let calls = 0;
  const { fetcher, published } = fakeFetch(() => {
    calls++;
    const batch = wholeBatch();
    if (calls === 1) {
      batch[question(batch)].title = "Intercession";
      return completion(batch);
    }
    return completion([batch[question(batch)]]);
  });
  const result = await suggest({ fetch: fetcher });
  assertEquals(calls, 2);
  assertEquals(result.written, BATCH_SIZE);
  assertEquals(
    result.rejected.some((r) => r.startsWith("question-2:") && r.includes("is not a question")),
    true,
  );
  const call = published[0] as {
    p_batch: Array<{ slot: string; title: string; kind: string; query: string | null }>;
  };
  const card = call.p_batch.find((c) => c.slot === "question-2");
  assertEquals(card?.title, "What does the Quran say about intercession?");
  assertEquals(card?.kind, "question");
  assertEquals(card?.query, null);
});

Deno.test("a title that is no theme with passages is sent back, and Honesty is never offered", async () => {
  let calls = 0;
  const { fetcher, published, briefs } = fakeFetch(() => {
    calls++;
    const batch = wholeBatch();
    if (calls === 1) {
      batch[2].title = "Honesty";
      return completion(batch);
    }
    return completion([batch[2]]);
  });
  const result = await suggest({ fetch: fetcher });
  assertEquals(result.written, BATCH_SIZE);
  assertEquals(
    result.rejected.includes('theme-2: "Honesty" is not on the list (sent back once)'),
    true,
  );
  assertEquals(briefs[0].includes("Charity"), true);
  assertEquals(briefs[0].includes("Honesty"), false);
  assertEquals(published.length, 1);
});

Deno.test("a theme or figure card opens its topic's passages, in order, and names the topic", async () => {
  const { fetcher, published } = fakeFetch(() => completion(wholeBatch()));
  await suggest({ fetch: fetcher });
  const call = published[0] as {
    p_batch: Array<{ slot: string; query: string | null; topic_id: string | null }>;
  };
  const joseph = call.p_batch.find((c) => c.slot === "figure-8");
  assertEquals(joseph?.query, "6:1, 2:6-9");
  assertEquals(joseph?.topic_id, "topic-Joseph");
  assertEquals(call.p_batch.find((c) => c.slot === "today")?.topic_id, null);
});

Deno.test("too few figures with passages to fill the shelf publishes nothing and asks no model", async () => {
  const topics = subjects().map((t) =>
    t.title === "Moses" ? { ...t, library_topic_passages: [] } : t,
  );
  const { fetcher, published, briefs } = fakeFetch({
    model: () => completion(wholeBatch()),
    topics,
  });
  const error = await assertRejects(() => suggest({ fetch: fetcher }), SuggestError);
  assertEquals(error.code, "database");
  assertEquals(error.message, "9 figures have passages; the shelf takes 10");
  assertEquals(briefs.length, 0);
  assertEquals(published.length, 0);
});

/** Names a title on no list for theme-2 every round, so it fails the repair round too. */
const offTheme2 = () =>
  completion(wholeBatch().map((c) => (c.slot === "theme-2" ? { ...c, title: "Fairness" } : c)));

/** theme-2 as it stands on the shelves from an earlier run. */
const shelvedTheme2 = (title: string) => ({
  slot: "theme-2",
  section: "themes",
  kind: "search",
  title,
  note: "from yesterday",
  chapter_number: null,
  verse_number: null,
  appendix_number: null,
});

Deno.test("a card still wrong after the repair round keeps the shelved one, with its topic's passages", async () => {
  const { fetcher, published } = fakeFetch({
    model: offTheme2,
    current: [shelvedTheme2("Charity")],
  });
  const result = await suggest({ fetch: fetcher });
  assertEquals(result.written, BATCH_SIZE);
  assertEquals(
    result.rejected.includes('theme-2: "Fairness" is not on the list (kept the previous card)'),
    true,
  );
  const call = published[0] as {
    p_batch: Array<{ slot: string; title: string; position: number; query: string | null }>;
  };
  assertEquals(call.p_batch.length, BATCH_SIZE);
  const kept = call.p_batch.find((c) => c.slot === "theme-2");
  assertEquals(kept?.title, "Charity");
  assertEquals(kept?.position, 2);
  assertEquals(kept?.query, "7:1, 2:7-9");
});

Deno.test("a shelved card whose topic holds no passages any more is not kept", async () => {
  const { fetcher, published } = fakeFetch({
    model: offTheme2,
    current: [shelvedTheme2("Honesty")],
  });
  const error = await assertRejects(() => suggest({ fetch: fetcher }), SuggestError);
  assertEquals(error.code, "incomplete");
  assertEquals(published.length, 0);
});

Deno.test("a question too long is sent back with its length, not cut and called no question", async () => {
  const long = `What does the Quran say about ${"patience and ".repeat(5)}perseverance in hardship?`;
  let calls = 0;
  const { fetcher } = fakeFetch(() => {
    calls++;
    const batch = wholeBatch();
    const at = batch.findIndex((c) => c.slot === "question-1");
    if (calls === 1) batch[at].title = long;
    return completion(calls === 1 ? batch : [batch[at]]);
  });
  const result = await suggest({ fetch: fetcher });
  assertEquals(result.written, BATCH_SIZE);
  assertEquals(
    result.rejected.some((r) =>
      r.startsWith(`question-1: "${long}" is ${long.length} characters; the limit is 80`),
    ),
    true,
  );
});

Deno.test("a day's verse too long for its card is sent back with its length", async () => {
  let calls = 0;
  const { fetcher } = fakeFetch(() => {
    calls++;
    const batch = wholeBatch();
    const at = batch.findIndex((c) => c.slot === "today");
    if (calls === 1) batch[at].verse = 40;
    return completion(calls === 1 ? batch : [batch[at]]);
  });
  const result = await suggest({ fetch: fetcher });
  assertEquals(calls, 2);
  assertEquals(result.written, BATCH_SIZE);
  assertEquals(
    result.rejected.some((r) => r.startsWith("today: verse 2:40 runs 120 words")),
    true,
  );
});

Deno.test("a shelved card that would repeat a new title is not kept", async () => {
  const { fetcher, published } = fakeFetch({
    model: offTheme2,
    current: [shelvedTheme2("Mercy")],
  });
  const error = await assertRejects(() => suggest({ fetch: fetcher }), SuggestError);
  assertEquals(error.code, "incomplete");
  assertEquals(published.length, 0);
});

Deno.test("a slot whose own card is taken keeps another card of its shelf", async () => {
  // The new set uses Mercy in theme-1, so theme-2's old Mercy cannot stand; the shelf's old
  // Charity, from another slot, can.
  const { fetcher, published } = fakeFetch({
    model: offTheme2,
    current: [shelvedTheme2("Mercy"), { ...shelvedTheme2("Charity"), slot: "theme-5" }],
  });
  const result = await suggest({ fetch: fetcher });
  assertEquals(result.written, BATCH_SIZE);
  const call = published[0] as {
    p_batch: Array<{ slot: string; title: string; position: number }>;
  };
  const kept = call.p_batch.find((c) => c.slot === "theme-2");
  assertEquals(kept?.title, "Charity");
  assertEquals(kept?.position, 2);
  assertEquals(call.p_batch.filter((c) => c.title === "Charity").length, 1);
});

Deno.test("a shelved appendix the new set already names is not kept twice", async () => {
  // appendix-3 names an appendix that does not exist, every round. Its own card on the shelves
  // names appendix 1, which the new appendix-1 has, so another card of the shelf stands in.
  const batch = () =>
    wholeBatch().map((c) => (c.slot === "appendix-3" ? { ...c, appendix: 99 } : c));
  const shelved = (slot: string, title: string, appendix_number: number) => ({
    slot,
    section: "appendices",
    kind: "appendix",
    title,
    note: "from yesterday",
    chapter_number: null,
    verse_number: null,
    appendix_number,
  });
  const { fetcher, published } = fakeFetch({
    model: () => completion(batch()),
    current: [shelved("appendix-3", "One great miracle", 1), shelved("appendix-1", "Death", 17)],
  });
  const result = await suggest({ fetch: fetcher });
  assertEquals(result.written, BATCH_SIZE);
  const call = published[0] as { p_batch: Array<{ slot: string; appendix_number: number | null }> };
  assertEquals(call.p_batch.find((c) => c.slot === "appendix-3")?.appendix_number, 17);
  assertEquals(call.p_batch.filter((c) => c.appendix_number === 1).length, 1);
});

Deno.test("the run's row carries the model and the brief's version", async () => {
  const { fetcher, runs, others } = fakeFetch({ model: () => completion(wholeBatch()) });
  const code = await runOnce({ fetch: fetcher });
  assertEquals(code, 0);
  assertEquals(runs.length, 1);
  assertEquals(runs[0].ok, true);
  assertEquals(runs[0].written, BATCH_SIZE);
  assertEquals(runs[0].model, MODEL);
  assertEquals(runs[0].prompt_version, PROMPT_VERSION);
  assertEquals("checked" in runs[0], false);
  // The site reads the shelves per request, so a publish asks nothing of it.
  assertEquals("revalidated" in runs[0], false);
  assertEquals(others, []);
});

Deno.test("a failed run's row still says what it was made with", async () => {
  const { fetcher, runs } = fakeFetch(() => new Response("busy", { status: 429 }));
  const code = await runOnce({ fetch: fetcher, retryDelayMs: 0 });
  assertEquals(code, 1);
  assertEquals(runs[0].ok, false);
  assertEquals(runs[0].model, MODEL);
  assertEquals(runs[0].prompt_version, PROMPT_VERSION);
});

Deno.test("a whole batch is published once, atomically, with every slot", async () => {
  const { fetcher, published } = fakeFetch(() => completion(wholeBatch()));
  const result = await suggest({ fetch: fetcher });
  assertEquals(result.written, BATCH_SIZE);
  assertEquals(published.length, 1);
  const call = published[0] as {
    p_batch: Array<{ slot: string; query: string | null }>;
    p_expected: number;
  };
  assertEquals(call.p_expected, BATCH_SIZE);
  assertEquals(call.p_batch.length, BATCH_SIZE);
  assertEquals(call.p_batch[0].slot, "today");
  assertEquals(call.p_batch[1].query, "5:1, 2:5-9");
});

Deno.test("a card says Submission and Submitters, never Islam or Muslim", () => {
  assertEquals(foreignTerm("What does Islam teach about charity?"), "Islam");
  assertEquals(foreignTerm("How do Muslims pray?"), "Muslims");
  assertEquals(foreignTerm("Islamic law"), "Islamic");
  assertEquals(foreignTerm("How do Submitters observe the Contact Prayers?"), null);
  // Only the whole word: a name that holds it is left alone.
  assertEquals(foreignTerm("Islamabad"), null);
});
