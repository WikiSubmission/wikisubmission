// Host the recordings the Library only links to: fetch each one with yt-dlp, keep the file in
// Storage under its hash, and write the SQL that records the hosted copies. The site then plays
// the recording itself and the link becomes a backup. Apply media.sql through prod:run.
import { createReadStream } from "node:fs";
import * as tus from "tus-js-client";
import { everyRow } from "../../_shared/db.ts";
import { env } from "../../_shared/env.ts";
import { sha256Hex } from "../../_shared/hash.ts";
import { lit } from "../sql.ts";
import { BATCH_MS, serviceDb } from "./db.ts";

/** The best MP4 up to 720p, video and audio merged, which every browser plays and seeks. */
const FORMAT = "bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720][ext=mp4]/b";
const MEDIA_TYPE = "video/mp4";

const args = Deno.args;
const option = (name: string) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};
const directory = option("out") ?? "../../.written/library/media";
const limit = Number(option("limit") ?? Number.POSITIVE_INFINITY);
const only = option("work");
/**
 * A cookies file (Netscape form) yt-dlp sends YouTube, exported from a browser signed in there:
 * YouTube refuses a machine that fetches many recordings in a row until it sees a session.
 */
const cookies = option("cookies");

const db = serviceDb(BATCH_MS);

/** Fetch one recording into the directory, named by its video id; the path of the file kept. */
async function fetchRecording(url: string): Promise<string> {
  const command = new Deno.Command("yt-dlp", {
    args: [
      "--no-playlist",
      "--no-warnings",
      // A pause between requests and between recordings, and a few retries, so a long run reads
      // as one patient viewer rather than a burst; YouTube refused the first run's thirty-first.
      "--sleep-requests",
      "1",
      "--sleep-interval",
      "8",
      "--max-sleep-interval",
      "20",
      "--retries",
      "3",
      ...(cookies ? ["--cookies", cookies] : []),
      "-f",
      FORMAT,
      "--merge-output-format",
      "mp4",
      "-o",
      `${directory}/%(id)s.%(ext)s`,
      "--print",
      "after_move:filepath",
      "--no-simulate",
      url,
    ],
    stdout: "piped",
    stderr: "inherit",
  });
  const { code, stdout } = await command.output();
  const path = new TextDecoder().decode(stdout).trim().split("\n").at(-1) ?? "";
  if (code !== 0 || !path) throw new Error(`yt-dlp failed for ${url}`);
  return path;
}

/** The size of one piece of a resumable upload: what Storage's resumable endpoint asks for. */
const CHUNK = 6 * 1024 * 1024;

/**
 * Keep the file under its hash. A file already kept is left as it is. The upload is resumable,
 * in pieces, since the edge in front of Storage refuses one request larger than 100 MB and a
 * recording is several times that; a run cut short picks up where it stopped.
 */
async function keep(path: string, size: number, fileHash: string) {
  const stored = `files/${fileHash}.mp4`;
  const folder = await db.storage
    .from("library")
    .list("files", { search: `${fileHash}.mp4`, limit: 1 });
  if (folder.error) throw folder.error;
  if (folder.data?.some((f) => f.name === `${fileHash}.mp4`)) return stored;
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  await new Promise<void>((resolve, reject) => {
    const upload = new tus.Upload(createReadStream(path), {
      endpoint: `${env("SUPABASE_URL")}/storage/v1/upload/resumable`,
      uploadSize: size,
      chunkSize: CHUNK,
      retryDelays: [0, 3000, 10000, 30000],
      headers: { authorization: `Bearer ${key}`, apikey: key, "x-upsert": "false" },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: {
        bucketName: "library",
        objectName: stored,
        contentType: MEDIA_TYPE,
        cacheControl: "3600",
      },
      onError: (e) => reject(new Error(`Upload failed for ${stored}: ${e.message}`)),
      onSuccess: () => resolve(),
    });
    upload.findPreviousUploads().then((previous) => {
      if (previous[0]) upload.resumeFromPreviousUpload(previous[0]);
      upload.start();
    }, reject);
  });
  return stored;
}

await Deno.mkdir(directory, { recursive: true });
// Both reads take every row, a page at a time: cut at the API's row cap, the newest links would
// never be seen and a hosted recording past the cap would be fetched again.
const links = await everyRow(
  (from, to) =>
    db
      .from("library_resources")
      .select("id,work_id,kind,url,label,library_works(slug,title,meta)")
      // A video link, or a page link that is a YouTube address: a recording added from the
      // dashboard as its watch page before the dashboard set its kind.
      .in("kind", ["video", "original"])
      .not("url", "is", null)
      .order("created_at")
      .order("id")
      .range(from, to),
  "the links could not be read",
);
const hosted = await everyRow(
  (from, to) =>
    db
      .from("library_resources")
      .select("work_id")
      .in("kind", ["video", "audio"])
      .not("storage_path", "is", null)
      .order("id")
      .range(from, to),
  "the hosted recordings could not be read",
);
const already = new Set(hosted.map((r) => r.work_id));

const onYouTube = (url: string) => {
  try {
    return /(^|\.)(youtube\.com|youtu\.be)$/i.test(new URL(url).hostname);
  } catch {
    return false;
  }
};
/** When the dashboard asked for the work to be hosted (`request_library_hosting`), if it did. */
const askedAt = (r: { library_works: { meta: unknown } | null }): string => {
  const meta = r.library_works?.meta;
  const at =
    meta && typeof meta === "object" ? (meta as { host_requested?: unknown }).host_requested : null;
  return typeof at === "string" ? at : "";
};
// The recordings asked for from the dashboard first, oldest ask first, then the rest as linked.
const todo = links
  .filter((r) => r.kind === "video" || onYouTube(r.url ?? ""))
  .filter((r) => !already.has(r.work_id) && (!only || r.work_id === only))
  .sort((a, b) => {
    const [x, y] = [askedAt(a), askedAt(b)];
    return x && y ? x.localeCompare(y) : x ? -1 : y ? 1 : 0;
  })
  .slice(0, limit);
const lines: string[] = [];
const report: Array<Record<string, unknown>> = [];
for (const r of todo) {
  const title = r.library_works?.title ?? r.work_id;
  try {
    const path = await fetchRecording(r.url ?? "");
    const bytes = await Deno.readFile(path);
    const fileHash = await sha256Hex(bytes);
    const size = bytes.byteLength;
    const stored = await keep(path, size, fileHash);
    lines.push(
      `insert into public.library_resources(work_id, kind, label, storage_path, file_hash, media_type, size_bytes) values (${lit(r.work_id)}, 'video', 'Video', ${lit(stored)}, ${lit(fileHash)}, ${lit(MEDIA_TYPE)}, ${size}) on conflict (work_id, storage_path) do nothing;`,
    );
    // The ask is answered: the mark goes with the copy's insert.
    if (askedAt(r))
      lines.push(
        `update public.library_works set meta = meta - 'host_requested' where id = ${lit(r.work_id)};`,
      );
    report.push({ work: r.work_id, title, url: r.url, stored, size, ok: true });
    console.log(`hosted ${title} (${(size / 1048576).toFixed(0)} MB)`);
  } catch (e) {
    report.push({ work: r.work_id, title, url: r.url, ok: false, error: String(e) });
    console.error(`failed ${title}: ${e instanceof Error ? e.message : e}`);
  }
}
await Deno.writeTextFile(
  `${directory}/media.sql`,
  `-- Recordings hosted here, fetched ${new Date().toISOString()}. Apply with pnpm db prod:run.\n${lines.join("\n")}\n`,
);
await Deno.writeTextFile(`${directory}/report.json`, JSON.stringify(report, null, 2));
console.log(
  JSON.stringify({
    hosted: report.filter((r) => r.ok).length,
    failed: report.filter((r) => !r.ok).length,
    left: (links ?? []).filter((r) => !already.has(r.work_id)).length - todo.length,
    sql: `${directory}/media.sql`,
  }),
);
