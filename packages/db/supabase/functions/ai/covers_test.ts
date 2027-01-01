// Covers without the database, Claude or OpenAI: how one is asked for, what becomes of its file, and
// that nothing else the queue holds is made.
import { assert, assertEquals, assertRejects } from "@std/assert";
import { type AiPromptId, loudnessOf } from "../_shared/contract/index.ts";
import { PICTURE_MODEL, paint } from "./artwork.ts";
import { type Covers, type Drawers, type MusicJob, runJob, workCovers } from "./covers.ts";
import type { Tally } from "./write/common.ts";

/** The covers in memory. */
function coversOf(jobs: MusicJob[], over: Partial<Covers> = {}) {
  const ended: Array<Parameters<Covers["finish"]>> = [];
  const files = new Set<string>();
  const covers: Covers = {
    claim: () => Promise.resolve(jobs.shift() ?? null),
    finish: (...args) => {
      ended.push(args);
      return Promise.resolve(true);
    },
    prompts: () =>
      Promise.resolve(
        new Proxy({}, { get: (_, id) => `House rules: ${String(id)}.` }) as Record<
          AiPromptId,
          string
        >,
      ),
    cover: () => Promise.resolve({ about: "A track", drawn: ["A tent"] }),
    store: (path) => Promise.resolve(void files.add(path)),
    discard: (path) => Promise.resolve(void files.delete(path)),
    ...over,
  };
  return { covers, ended, files };
}
const job = (kind = "cover"): MusicJob => ({ id: "job", track_id: "track", kind, note: "" });
const drawers = (asked: string[] = []): Drawers => ({
  claude: (_body, tally: Tally) => {
    tally.add("claude-opus-5-5", { output_tokens: 1000 });
    return Promise.resolve({
      text: JSON.stringify({ scene: "A stone well at dusk" }),
      stop: "end_turn",
    });
  },
  painter: ({ prompt }) => {
    asked.push(prompt);
    return Promise.resolve({ bytes: new Uint8Array(1), type: "image/jpeg" });
  },
});

Deno.test("a cover is its scene in the house look, kept in its track's folder", async () => {
  const asked: string[] = [];
  const { covers, files } = coversOf([]);
  const end = await runJob(covers, job(), drawers(asked));
  assertEquals(asked, ["A stone well at dusk\n\nHouse rules: artwork-look."]);
  assertEquals(end.status, "done");
  assertEquals((end.made as { model: string }).model, PICTURE_MODEL);
  assertEquals((end.made as { subject: string }).subject, "A stone well at dusk");
  assert([...files][0]?.match(/^tracks\/track\/[0-9a-f-]+\.jpg$/));
});

Deno.test("a cover whose job had already ended leaves no file", async () => {
  const late = coversOf([job()], { finish: () => Promise.resolve(false) });
  assertEquals(await workCovers(late.covers, drawers()), 1);
  assertEquals(late.files.size, 0);
  const kept = coversOf([job()]);
  await workCovers(kept.covers, drawers());
  assertEquals([...kept.files], [kept.ended[0]?.[1].path]);
});

Deno.test("music left in the queue is failed and nothing is spent on it", async () => {
  const kinds = ["read", "score", "take", "sound", "sample", "hear"];
  const asked: string[] = [];
  const { covers, ended, files } = coversOf(kinds.map(job));
  assertEquals(await workCovers(covers, drawers(asked)), kinds.length);
  for (const [, ending] of ended) assertEquals([ending.status, ending.cost], ["failed", 0]);
  assertEquals([asked.length, files.size], [0, 0]);
});

Deno.test("OpenAI draws a square cover, and a refusal says its status", async () => {
  Deno.env.set("OPENAI_API_KEY", "test");
  const send: typeof fetch = async (url, init) => {
    const request = new Request(url, init);
    assertEquals(request.headers.get("authorization"), "Bearer test");
    assertEquals(request.url, "https://api.openai.com/v1/images/generations");
    const body = await request.json();
    assertEquals([body.model, body.size, body.output_format], [PICTURE_MODEL, "1024x1024", "jpeg"]);
    return Response.json({ data: [{ b64_json: "AQID" }] });
  };
  assertEquals(await paint({ prompt: "A well" }, send), {
    bytes: new Uint8Array([1, 2, 3]),
    type: "image/jpeg",
  });
  await assertRejects(
    () => paint({ prompt: "A well" }, () => Promise.resolve(new Response(null, { status: 429 }))),
    Error,
    "429",
  );
});

Deno.test("what is not an mp3 has no loudness to draw", () => {
  assertEquals(loudnessOf(new Uint8Array(5000)), []);
});
