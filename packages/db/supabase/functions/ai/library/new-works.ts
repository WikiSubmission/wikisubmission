// The blogs' new posts and the newsletter's new issues, imported into the Library before the hourly
// index reads it, so an article published today or an issue put up this month is on its shelf and
// in answers within the hour. Only works the Library does not hold yet: one already imported stays
// as its last import (and any edit) left it, and a source not yet in the Library at all is the
// full import's (`pnpm db library:prepare`). A blog is asked for what it published since the
// newest post held; the newsletter's archive lists every issue, so only the issues it lacks, and
// none of a month not yet begun (the publisher lists the year ahead), are read. An issue kept as a
// PDF has its copy put in Storage in the same run, as `library:upload` would. A new work is
// listed, public and allowed for AI, as an import makes it, and takes its description in the
// same run (describe.ts), so a post is never on its shelf without one; the run spends a little
// on those lines and no more. A post whose line could not be written (the model busy, a line that
// did not fit) is tried again once a day, in the run at RETRY_HOUR, while it is under a week old,
// a few a run, newest first; one the model keeps declining is left to `ai:write descriptions`,
// so no post is paid for every hour.

import type { Db } from "../../_shared/db.ts";
import { sha256Hex } from "../../_shared/hash.ts";
import type { Json } from "../../_shared/types.gen.ts";
import { CeilingReached, Tally } from "../write/common.ts";
import { catalogCandidate } from "./catalog-import.ts";
import { type Described, describeWork, TEXT_CHARS } from "./describe.ts";
import { READERS, type Source } from "./sources.ts";

/** Read again before the newest post held, so one published late on its day is not missed. */
const OVERLAP_MS = 2 * 86_400_000;

/** What one run may spend on the new posts' descriptions: a day's posts, never a backlog. */
const DESCRIBE_DOLLARS = 2;

/** How many of a blog's posts still without a line a run takes up again. */
const BARE_A_RUN = 3;

/** The UTC hour whose run tries those posts again: once a day. */
const RETRY_HOUR = 3;

/** How long after it is published a post without a line is tried again. */
const RETRY_DAYS = 7;

/** The sources whose new works the hourly run imports, and how each is asked for them. */
const KINDS = ["post", "newsletter"] as const;

/** Names a month in a newsletter's key ("2026-jun", "1990-jan_2"). */
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Whether an issue's month has begun, by its key; a key it cannot read is left to the full import. */
export function issueBegun(key: string, now = new Date()): boolean {
  const m = key.match(/^(\d{4})-([a-z]{3})/);
  const month = m ? MONTHS.indexOf(m[2] ?? "") : -1;
  if (!m || month < 0) return false;
  return Date.UTC(Number(m[1]), month, 1) <= now.getTime();
}

/** A file the import keeps, put in the Library's bucket as `library:upload` puts one, never replaced. */
function retainInStorage(db: Db) {
  return async (artifact: {
    bytes: Uint8Array;
    name: string;
    kind: string;
    media_type: string;
  }) => {
    if (artifact.bytes.length > 50 * 1024 * 1024)
      throw new Error("File exceeds the 50 MB import limit");
    const hash = await sha256Hex(artifact.bytes);
    const ext =
      artifact.name
        .split(".")
        .at(-1)
        ?.toLowerCase()
        .replace(/[^a-z0-9]/g, "") || "bin";
    const path = `retained/${hash}.${ext}`;
    const { error } = await db.storage
      .from("library")
      .upload(path, artifact.bytes, { contentType: artifact.media_type, upsert: false });
    if (error) {
      // Already there is fine when it is the same file.
      const stored = await db.storage.from("library").download(path);
      if (
        stored.error ||
        !stored.data ||
        (await sha256Hex(new Uint8Array(await stored.data.arrayBuffer()))) !== hash
      )
        throw new Error(`file not kept: ${error.message}`);
    }
    return {
      storage_path: path,
      file_hash: hash,
      size_bytes: artifact.bytes.length,
      kind: artifact.kind,
      media_type: artifact.media_type,
      label: "Stored copy",
    };
  };
}

export interface NewWorks {
  imported: number;
  /** The posts that took their description in this run, new or left without one before. */
  described: number;
  failures: string[];
}

export async function importNewWorks(
  db: Db,
  options: {
    signal?: AbortSignal;
    log?: (line: string) => void;
    /** Writes a work's line; Claude unless a test gives another. */
    describe?: (work: Described) => Promise<string | null>;
    /** Whether this run tries again the posts left without a line; the day's run at RETRY_HOUR. */
    retry?: boolean;
  } = {},
): Promise<NewWorks> {
  const log = options.log ?? (() => {});
  const tally = new Tally(DESCRIBE_DOLLARS);
  const describe = options.describe ?? ((work: Described) => describeWork(work, tally));
  /** False once the run has spent what it may on descriptions; the posts still import. */
  let describing = true;
  const result: NewWorks = { imported: 0, described: 0, failures: [] };
  const { data: blogs, error } = await db
    .from("ai_sources")
    .select("id,kind,settings")
    .in("kind", [...KINDS])
    .eq("enabled", true)
    .order("id");
  if (error) throw new Error(`blogs: ${error.message}`);
  for (const blog of blogs ?? []) {
    try {
      const newest = await db
        .from("library_works")
        .select("published_on")
        .eq("source_id", blog.id)
        .not("published_on", "is", null)
        .order("published_on", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (newest.error) throw new Error(newest.error.message);
      if (!newest.data?.published_on) continue;
      const source: Source = {
        id: blog.id,
        kind: blog.kind,
        settings: blog.settings as Record<string, unknown>,
      };
      if (blog.kind === "newsletter") {
        // Every issue the Library holds, so the archive's walk reads only the ones it lacks.
        const all = await db.from("library_works").select("source_key").eq("source_id", blog.id);
        if (all.error) throw new Error(all.error.message);
        const kept = new Set((all.data ?? []).map((w) => w.source_key));
        source.wanted = (key) => !kept.has(key) && issueBegun(key);
      } else {
        source.after = new Date(Date.parse(newest.data.published_on) - OVERLAP_MS).toISOString();
      }
      const reader = READERS[blog.kind as keyof typeof READERS];
      if (!reader) continue;
      const posts = [];
      for await (const post of reader(db, source, options.signal)) {
        posts.push(post);
      }
      if (!posts.length) continue;
      const held = await db
        .from("library_works")
        .select("source_key")
        .eq("source_id", blog.id)
        .in(
          "source_key",
          posts.map((p) => p.key),
        );
      if (held.error) throw new Error(held.error.message);
      const keys = new Set((held.data ?? []).map((w) => w.source_key));
      for (const post of posts) {
        if (keys.has(post.key)) continue;
        try {
          const work = await catalogCandidate(
            source,
            post,
            blog.kind === "newsletter" ? retainInStorage(db) : undefined,
          );
          const { data: id, error } = await db.rpc("import_library_work", {
            p_source: blog.id,
            p_key: post.key,
            p_data: work as unknown as Json,
          });
          if (error) throw new Error(error.message);
          result.imported++;
          log(`library: imported ${blog.id} ${post.key}, ${post.title}`);
          const text = work.parts
            .map((p) => p.body)
            .join("\n")
            .slice(0, TEXT_CHARS);
          if (!describing || typeof id !== "string" || !text.trim()) continue;
          try {
            const description = await describe({
              id,
              title: work.title,
              author: work.author,
              format: work.format,
              shelf: [work.shelf.section.title, work.shelf.series?.title]
                .filter(Boolean)
                .join(", "),
              text,
            });
            if (!description) {
              log(`library: no fit description for ${post.key}, ${post.title}`);
              continue;
            }
            // Only while the line is still empty: an editor may have written one meanwhile.
            const written = await db
              .from("library_works")
              .update({ description })
              .eq("id", id)
              .eq("description", "");
            if (written.error) throw new Error(written.error.message);
            result.described++;
          } catch (e) {
            if (e instanceof CeilingReached) {
              describing = false;
              log(`library: ${e.message}; the rest take theirs from ai:write descriptions`);
            } else {
              result.failures.push(
                `${blog.id} ${post.key} description: ${e instanceof Error ? e.message : e}`,
              );
            }
          }
        } catch (e) {
          result.failures.push(`${blog.id} ${post.key}: ${e instanceof Error ? e.message : e}`);
        }
      }
    } catch (e) {
      result.failures.push(`${blog.id}: ${e instanceof Error ? e.message : e}`);
    }
  }
  const retry = options.retry ?? new Date().getUTCHours() === RETRY_HOUR;
  for (const blog of retry ? (blogs ?? []) : []) {
    if (!describing) break;
    try {
      describing = await describeBare(db, blog, describe, result, log);
    } catch (e) {
      result.failures.push(`${blog.id} descriptions: ${e instanceof Error ? e.message : e}`);
    }
  }
  return result;
}

/**
 * The blog's posts under a week old still without a line, newest first, a few: each read from its
 * text as the Library holds it and described as a new post is. False once the run has spent what
 * it may.
 */
async function describeBare(
  db: Db,
  blog: { id: string; settings: unknown },
  describe: (work: Described) => Promise<string | null>,
  result: NewWorks,
  log: (line: string) => void,
): Promise<boolean> {
  const bare = await db
    .from("library_works")
    .select("id,title,format")
    .eq("source_id", blog.id)
    .eq("description", "")
    .gte("published_on", new Date(Date.now() - RETRY_DAYS * 86_400_000).toISOString().slice(0, 10))
    .order("published_on", { ascending: false })
    .limit(BARE_A_RUN);
  if (bare.error) throw new Error(bare.error.message);
  const works = (bare.data ?? []).filter((w) => typeof w.id === "string");
  if (!works.length) return true;
  const credits = await db
    .from("library_catalog")
    .select("id,author")
    .in(
      "id",
      works.map((w) => w.id),
    );
  if (credits.error) throw new Error(credits.error.message);
  const shelf = String((blog.settings as Record<string, unknown> | null)?.name ?? "");
  for (const w of works) {
    const parts = await db
      .from("library_text_parts")
      .select("body")
      .eq("work_id", w.id)
      .order("position");
    if (parts.error) throw new Error(parts.error.message);
    const text = (parts.data ?? [])
      .map((p) => p.body)
      .join("\n")
      .slice(0, TEXT_CHARS);
    if (!text.trim()) continue;
    try {
      const description = await describe({
        id: w.id,
        title: w.title,
        author: credits.data?.find((c) => c.id === w.id)?.author ?? "",
        format: w.format,
        shelf,
        text,
      });
      if (!description) {
        log(`library: still no fit description for ${w.title}`);
        continue;
      }
      const written = await db
        .from("library_works")
        .update({ description })
        .eq("id", w.id)
        .eq("description", "");
      if (written.error) throw new Error(written.error.message);
      result.described++;
      log(`library: described ${w.title}, left without a line before`);
    } catch (e) {
      if (e instanceof CeilingReached) {
        log(`library: ${e.message}; the rest take theirs in a later run`);
        return false;
      }
      result.failures.push(
        `${blog.id} ${w.title} description: ${e instanceof Error ? e.message : e}`,
      );
    }
  }
  return true;
}
