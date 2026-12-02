// The overviews above the searches readers make most (search_overviews), written ahead by the
// best model so the search opens with one at once and spends nothing. The words come from a list
// Claude makes of what readers search for, with the prophets, the themes, the suras' names and the
// verse topics added; each is written for Everything and for each of the Library's sections through
// the same path a live search takes (writeOverview), and only a useful one is kept. Kept in .written/overviews:
// queries.json (read it, and cut what should not be there, before the run), overviews.jsonl, and
// search-overviews.sql.

import type { AiSource } from "../../_shared/contract/index.ts";
import { type Db, everyRow } from "../../_shared/db.ts";
import { readSubjects } from "../../_shared/subjects.ts";
import { loadSections, scopeOf, scopes } from "../library/sections.ts";
import { overviewKey, writeOverview } from "../overviews.ts";
import { jsonLit, lit } from "../sql.ts";
import {
  appendLine,
  ask,
  folder,
  pool,
  readJson,
  readLines,
  readQuran,
  Tally,
  WRITER,
  writeSql,
} from "./common.ts";

const WIDTH = 12;
/** The most words a stored search may be: longer is a question, which a live overview answers. */
const MAX_WORDS = 4;

interface Written {
  scope: string;
  query: string;
  text: string;
  sources: AiSource[];
  useful: boolean;
}

const QUERIES_PROMPT = `WikiSubmission is a site for the Quran in Dr. Rashad Khalifa's authorized English translation and for his work: his introduction and appendices, his books and the Submitters Perspective newsletter, books on the Quran's mathematical code, and, for the curious, his recorded lectures. Readers search it in a single box, mostly with a word or a short phrase, and each search opens with a short overview written for it.

List the 900 searches readers of such a site make most, so their overviews can be written ahead. Words and phrases of one to four words, as a reader types them, lowercase: the practices (salat, contact prayer, zakat, fasting, hajj, ablution), beliefs, the hereafter, figures and peoples, places, stories, ethics and conduct, the questions people bring to a scripture (music, dogs, alcohol, marriage, divorce, women, inheritance, jihad), the subjects of Dr. Khalifa's work (code 19, the messenger of the covenant, hadith, sunna, false verses, the mathematical miracle), and the Arabic terms readers use for them. Mix the common with the specific. No full questions, no names of suras, no duplicates or plural forms of the same search.`;

const QUERIES_SCHEMA = {
  type: "object",
  properties: { queries: { type: "array", items: { type: "string" } } },
  required: ["queries"],
  additionalProperties: false,
};

async function queries(db: Db, dir: URL, tally: Tally): Promise<string[]> {
  const file = new URL("queries.json", dir);
  try {
    return JSON.parse(await Deno.readTextFile(file));
  } catch {
    // made below
  }
  const { text } = await ask(
    {
      model: WRITER,
      max_tokens: 32000,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: QUERIES_SCHEMA } },
      messages: [{ role: "user", content: QUERIES_PROMPT }],
    },
    tally,
  );
  const suggested = readJson<{ queries: string[] }>(text).queries;
  let topics: string[] = [];
  try {
    const list = JSON.parse(await Deno.readTextFile(new URL("../verses/topics.json", dir)));
    topics = (list as Array<{ name: string }>).map((t) => t.name);
  } catch {
    // the verse topics are added when they have been written
  }
  const suras = (await readQuran(db)).map((s) => s.title);
  const subjects = (await readSubjects(db)).map((s) => s.title);
  const out: string[] = [];
  for (const q of [...subjects, ...topics, ...suras, ...suggested]) {
    const key = overviewKey(q);
    if (!key || key.split(" ").length > MAX_WORDS || out.includes(key)) continue;
    out.push(key);
  }
  await Deno.writeTextFile(file, JSON.stringify(out, null, 2));
  console.log(`${out.length} searches in ${file.pathname}; spent ${tally}`);
  return out;
}

/** With `trial`, a search's words: its overviews are written and printed, nothing kept. */
/**
 * With `fresh`, every overview the database holds is written again, in the instructions as they
 * stand, and nothing new: its own record, so the first sweep's never reads as already written.
 */
export async function writeOverviews(
  db: Db,
  {
    trial,
    tally = new Tally(),
    fresh = false,
    only,
  }: { trial?: string; tally?: Tally; fresh?: boolean; only?: readonly string[] } = {},
) {
  // The overview's model, here the best one; it thinks briefly, as it cannot be told not to.
  Deno.env.set("AI_FAST_MODEL", WRITER);
  const dir = await folder(fresh ? "overviews-fresh" : "overviews");
  const onUsage = (spent: { model: string; usage: object }) =>
    tally.add(spent.model, { ...spent.usage });
  const signal = new AbortController().signal;

  // The scopes are the Library's sections, as the live search has them.
  await loadSections();
  const SCOPES = scopes().map((s) => s.id);
  if (trial) {
    for (const scope of SCOPES) {
      const a = await writeOverview(trial, scopeOf(scope), signal, onUsage);
      console.log(
        `[${scope}] useful: ${a.useful}\n${a.text}\nsources: ${a.sources.map((s) => s.label).join(", ")}\n`,
      );
    }
    console.log(`spent ${tally}`);
    return;
  }

  // A fresh run writes what is stored, so it makes no list of its own.
  const list = fresh ? [] : await queries(db, dir, tally);
  if (Deno.args.includes("--list")) return;
  const file = new URL("overviews.jsonl", dir);
  const written = await readLines<Written>(file);
  const done = new Set(written.map((w) => `${w.scope}|${w.query}`));
  // An overview the database already holds is not written again: the run adds, and an editor's
  // or an earlier run's words stand. A fresh run writes the stored ones again, an editor's aside.
  const stored = await everyRow(
    (from, to) =>
      db
        .from("search_overviews")
        .select("scope,query,model")
        .order("scope")
        .order("query")
        .range(from, to),
    "the stored overviews could not be read",
  );
  const wanted = (t: { scope: string }) => !only || only.includes(t.scope);
  const todo = (
    fresh
      ? stored
          .filter((s) => s.model !== "editor")
          .map((s) => ({ scope: s.scope, query: s.query }))
          .filter((t) => !done.has(`${t.scope}|${t.query}`))
      : (() => {
          for (const s of stored) done.add(`${s.scope}|${s.query}`);
          return list.flatMap((query) =>
            SCOPES.map((scope) => ({ scope, query })).filter(
              (t) => !done.has(`${t.scope}|${t.query}`),
            ),
          );
        })()
  ).filter(wanted);
  console.log(
    fresh
      ? `${stored.length} stored overviews, ${todo.length} still to write again`
      : `${list.length} searches, ${todo.length} overviews still to write`,
  );

  // `--sql` writes the SQL from what is already written, asking for nothing more.
  const failed = await pool(
    Deno.args.includes("--sql") ? [] : todo,
    WIDTH,
    async ({ scope, query }) => {
      const a = await writeOverview(query, scopeOf(scope), signal, onUsage);
      const line: Written = {
        scope,
        query,
        text: a.text,
        sources: a.sources,
        useful: Boolean(a.useful),
      };
      written.push(line);
      await appendLine(file, line);
    },
    (t) => `${t.scope}: ${t.query}`,
    tally,
  );

  const kept = written.filter((w) => w.useful);
  const statements = kept.map(
    (w) =>
      `insert into public.search_overviews (scope, query, text, sources, model) values (${lit(w.scope)}, ${lit(w.query)}, ${lit(w.text)}, ${jsonLit(w.sources)}, ${lit(WRITER)})\non conflict (scope, query) do update set text = excluded.text, sources = excluded.sources, model = excluded.model, generated_at = now() where public.search_overviews.model <> 'editor';`,
  );
  const sql = new URL("search-overviews.sql", dir);
  await writeSql(sql, `${kept.length} search overviews, written by ${WRITER}.`, statements);
  console.log(
    `${kept.length} of ${written.length} overviews useful; ${sql.pathname}; spent this run ${tally}${failed.length ? `; failed: ${failed.length}` : ""}`,
  );
}
