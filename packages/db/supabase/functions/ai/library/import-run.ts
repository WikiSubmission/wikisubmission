// Read production content and prepare a logged SQL import. No database writes or model calls.

import { sha256Hex } from "../../_shared/hash.ts";
import { lit } from "../sql.ts";
import { catalogCandidate } from "./catalog-import.ts";
import { creditNames } from "./catalog-reader.ts";
import { BATCH_MS, serviceDb } from "./db.ts";
import type { Kind } from "./kinds.ts";
import { READERS, type Source } from "./sources.ts";

const db = serviceDb(BATCH_MS);
const selected = Deno.args.find((a) => a.startsWith("--source="))?.slice(9);
const directory = `../../.written/library/${new Date().toISOString().replace(/[:.]/g, "-")}`;
await Deno.mkdir(directory, { recursive: true });
const { data: sources, error } = await db
  .from("ai_sources")
  .select("id,kind,settings,title")
  .order("id");
if (error) throw error;
const report: Array<Record<string, unknown>> = [];
const uploads: Array<{ file: string; path: string; hash: string; media_type: string }> = [];
const statements: string[] = [];
const retain = async (artifact: {
  bytes: Uint8Array;
  name: string;
  kind: string;
  media_type: string;
}) => {
  if (artifact.bytes.length > 50 * 1024 * 1024)
    throw new Error("File exceeds the 50 MB import limit");
  const fileHash = await sha256Hex(artifact.bytes);
  const ext =
    artifact.name
      .split(".")
      .at(-1)
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "bin";
  const file = `${fileHash}.${ext}`;
  await Deno.writeFile(`${directory}/${file}`, artifact.bytes);
  if (!uploads.some((u) => u.hash === fileHash))
    uploads.push({
      file,
      path: `retained/${file}`,
      hash: fileHash,
      media_type: artifact.media_type,
    });
  return {
    storage_path: `retained/${file}`,
    file_hash: fileHash,
    size_bytes: artifact.bytes.length,
    kind: artifact.kind,
    media_type: artifact.media_type,
    label: "Stored copy",
  };
};
if (selected && !sources?.some((s) => s.id === selected)) throw new Error("No such source");
let count = 0;
for (const s of sources ?? []) {
  if (selected && s.id !== selected) continue;
  const source: Source = {
    id: s.id,
    kind: s.kind,
    settings: s.settings as Record<string, unknown>,
    unavailable: [],
  };
  if (s.kind === "book" && !Deno.args.includes("--bootstrap")) {
    const books = [];
    let after: string | null = null;
    for (;;) {
      let page = db
        .from("library_works")
        .select(
          "id,source_key,title,publisher,description,library_work_authors(position,library_authors(name))",
        )
        .eq("source_id", s.id)
        .not("source_key", "like", "manual:%")
        .order("id")
        .limit(100);
      if (after) page = page.gt("id", after);
      const works = await page;
      if (works.error)
        throw new Error(
          "For the first import, use --bootstrap. Later imports read book records from the catalog.",
        );
      for (const work of works.data ?? []) {
        const resource = await db
          .from("library_resources")
          .select("url")
          .eq("work_id", work.id)
          .eq("kind", "pdf")
          .not("url", "is", null)
          .limit(1)
          .maybeSingle();
        if (resource.error) throw resource.error;
        if (resource.data?.url)
          books.push({
            key: work.source_key,
            title: work.title,
            author: creditNames(work.library_work_authors),
            note: work.description,
            publisher: work.publisher,
            url: resource.data.url,
          });
      }
      if ((works.data ?? []).length < 100) break;
      after = works.data?.at(-1)?.id ?? null;
      if (!after) throw new Error("The catalog page has no work ID");
    }
    source.settings = { books };
  }
  const reader = READERS[s.kind as Kind];
  if (!reader) {
    report.push({ source: s.id, error: "Unknown reader" });
    continue;
  }
  const seen: string[] = [];
  let complete = true;
  try {
    for await (const doc of reader(db, source)) {
      seen.push(doc.key);
      try {
        const candidate = await catalogCandidate(source, doc, retain);
        if (!candidate.parts.length && !candidate.domain_ref && !candidate.resources.length)
          throw new Error("No material or source link");
        count++;
        const file = `${String(count).padStart(6, "0")}.sql`;
        const sql = `select public.import_library_work(${lit(s.id)},${lit(doc.key)},${lit(JSON.stringify(candidate))}::jsonb);\n`;
        statements.push(sql);
        await Deno.writeTextFile(`${directory}/${file}`, sql);
        report.push({
          source: s.id,
          key: doc.key,
          title: doc.title,
          parts: candidate.parts.length,
          author: candidate.author || "Unresolved",
          file,
        });
      } catch (error) {
        complete = false;
        statements.push(
          `update public.library_works set attention = 'The latest source fetch failed. The current text is kept.' where source_id = ${lit(s.id)} and source_key = ${lit(doc.key)};\n`,
        );
        report.push({
          source: s.id,
          key: doc.key,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  } catch (error) {
    complete = false;
    report.push({ source: s.id, error: error instanceof Error ? error.message : String(error) });
  }
  for (const notice of source.unavailable ?? [])
    report.push({ source: s.id, ...notice, status: "unavailable" });
  if (complete)
    statements.push(
      `update public.library_works set attention = 'No longer found in the source. The current text is kept.' where source_id = ${lit(s.id)} and source_key not like 'manual:%' and source_key <> all(array[${seen.map(lit).join(",")}]::text[]);\n`,
    );
}
await Deno.writeTextFile(`${directory}/import.sql`, statements.join(""));
await Deno.writeTextFile(`${directory}/uploads.json`, JSON.stringify(uploads, null, 2));
await Deno.writeTextFile(`${directory}/report.json`, JSON.stringify(report, null, 2));
const failed = report.filter((r) => r.error).length;
console.log(
  JSON.stringify({
    directory,
    prepared: count,
    failed,
    unresolved: report.filter((r) => r.author === "Unresolved").length,
    unavailable: report.filter((r) => r.status === "unavailable").length,
  }),
);
if (failed) Deno.exitCode = 1;
