// Recitations in bulk: a directory of reciters' folders (`<language>-<name>/<chapter>-<verse>.mp3`)
// uploaded to the `quran-audio` bucket, a file a verse, skipping every file already there. Writes
// reciters.sql beside the folders, a row for each reciter (published when every verse is in), to
// apply with `pnpm db prod:run`. A reciter added one at a time goes through the dashboard
// instead (Contributor, Quran, Recitations). Run by `pnpm db quran:audio <dir>`.
import { connect } from "../_shared/db.ts";

const BUCKET = "quran-audio";
const RECITER = /^[a-z]+-[a-z0-9]+(-[a-z0-9]+)*$/;
const VERSE_FILE = /^\d{1,3}-\d{1,3}\.mp3$/;
/** Uploads in flight at once: each is a small file, so the wait is the round trip. */
const AT_ONCE = 12;
/** A verse's file changes only when a contributor replaces it, which names it again. */
const CACHE_SECONDS = String(7 * 24 * 60 * 60);

/**
 * The names the reciters are known by, in full and as a player shows them, for the rows this
 * writes; any other takes its folder's.
 */
const NAMES: Record<string, { name: string; short: string }> = {
  "arabic-basit": { name: "Abdul Basit Abdus Samad", short: "Abdul Basit" },
  "arabic-minshawi": { name: "Mohamed Siddiq El-Minshawi", short: "Minshawi" },
  "arabic-mishary": { name: "Mishary Rashid Alafasy", short: "Mishary" },
  "english-callum": { name: "Callum", short: "Callum" },
  "english-onyx": { name: "Onyx", short: "Onyx" },
};

const directory = Deno.args[0];
if (!directory) throw new Error("Supply the directory of reciters' folders");
const url = Deno.env.get("SUPABASE_URL");
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
const db = connect(url, key);

const { count: verses, error: unread } = await db
  .from("quran_verses")
  .select("*", { count: "exact", head: true });
if (unread || !verses) throw new Error(`The verses could not be counted: ${unread?.message}`);

/** Every file already in a reciter's folder, a thousand names a page. */
async function stored(reciter: string): Promise<Set<string>> {
  const names = new Set<string>();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage
      .from(BUCKET)
      .list(reciter, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`${reciter}: ${error.message}`);
    for (const f of data) names.add(f.name);
    if (data.length < 1000) return names;
  }
}

async function upload(reciter: string, name: string): Promise<void> {
  const bytes = await Deno.readFile(`${directory}/${reciter}/${name}`);
  for (let attempt = 1; ; attempt++) {
    const { error } = await db.storage.from(BUCKET).upload(`${reciter}/${name}`, bytes, {
      contentType: "audio/mpeg",
      cacheControl: CACHE_SECONDS,
      upsert: false,
    });
    // Taken: an earlier run, or the moment before, put it there.
    if (!error || /exists|duplicate/i.test(error.message)) return;
    if (attempt === 4) throw new Error(`${reciter}/${name}: ${error.message}`);
    await new Promise((r) => setTimeout(r, attempt * 2000));
  }
}

const rows: string[] = [];
const quote = (s: string) => `'${s.replaceAll("'", "''")}'`;
// In order, so each row's place follows its folder's name: the Arabic first, then the rest.
const reciters: string[] = [];
for await (const entry of Deno.readDir(directory))
  if (entry.isDirectory && RECITER.test(entry.name)) reciters.push(entry.name);
reciters.sort();
for (const reciter of reciters) {
  const files: string[] = [];
  for await (const f of Deno.readDir(`${directory}/${reciter}`))
    if (f.isFile && VERSE_FILE.test(f.name)) files.push(f.name);
  const have = await stored(reciter);
  const missing = files.filter((f) => !have.has(f));
  console.log(
    `${reciter}: ${files.length} files, ${have.size} stored, ${missing.length} to upload`,
  );
  let done = 0;
  const queue = [...missing];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let name = queue.shift(); name; name = queue.shift()) {
        await upload(reciter, name);
        done += 1;
        if (done % 500 === 0) console.log(`${reciter}: ${done} of ${missing.length}`);
      }
    }),
  );
  const held = (await stored(reciter)).size;
  const language = reciter.split("-")[0] ?? "arabic";
  const fallback = reciter.slice(language.length + 1);
  const { name, short } = NAMES[reciter] ?? { name: fallback, short: fallback };
  console.log(`${reciter}: ${held} of ${verses} verses stored`);
  rows.push(
    `  (${quote(reciter)}, ${quote(name)}, ${quote(short)}, ${quote(language)}, ${rows.length}, ${held >= verses})`,
  );
}

if (!rows.length) throw new Error(`No reciters' folders in ${directory}`);
await Deno.writeTextFile(
  `${directory}/reciters.sql`,
  `-- The recitations uploaded by pnpm db quran:audio. Apply with pnpm db prod:run.
insert into public.quran_reciters (id, name, short_name, language, position, published) values
${rows.join(",\n")}
on conflict (id) do update set short_name = excluded.short_name,
  published = excluded.published or public.quran_reciters.published;
`,
);
console.log(`Wrote ${directory}/reciters.sql`);
