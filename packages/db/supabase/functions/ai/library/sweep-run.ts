// Remove the Library's kept files that nothing points at any more: a PDF edition built again
// leaves its old copy behind, and a removed work its file. Lists what Storage holds under
// retained/, keeps every path a resource or an edition of the Quran names, and removes the
// rest. Nothing named is touched, so the sweep is safe to run after any publish; --dry lists
// without removing.
// A file is uploaded before the row that names it is written (an import waiting on its SQL, an
// edition between its upload and its record), so a file younger than a day is left for the next
// sweep.
import { everyRow } from "../../_shared/db.ts";
import { BATCH_MS, serviceDb } from "./db.ts";

const GRACE_MS = 24 * 60 * 60 * 1000;

const dry = Deno.args.includes("--dry");
const db = serviceDb(BATCH_MS);

// Every row, a page at a time: a read cut at the API's row cap would make orphans of the files
// the unread rows name.
const resources = await everyRow(
  (from, to) =>
    db
      .from("library_resources")
      .select("storage_path")
      .not("storage_path", "is", null)
      .order("id")
      .range(from, to),
  "the resources could not be read",
);
// An edition with the Arabic is no work's: its own row is all that names its file. A database
// without the table stops the sweep here, before anything is removed.
const editions = await everyRow(
  (from, to) => db.from("quran_editions").select("storage_path").order("key").range(from, to),
  "the Quran's editions could not be read",
);
const named = new Set([...resources, ...editions].map((r) => r.storage_path as string));

const held: string[] = [];
const young = new Set<string>();
const since = Date.now() - GRACE_MS;
for (let offset = 0; ; offset += 1000) {
  const { data, error: listError } = await db.storage
    .from("library")
    .list("retained", { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
  if (listError) throw new Error(`Storage could not be listed: ${listError.message}`);
  for (const object of data ?? []) {
    if (!object.name) continue;
    const path = `retained/${object.name}`;
    held.push(path);
    // A file with no readable date is treated as new, so doubt never removes one.
    const made = Date.parse(object.created_at ?? "");
    if (!(made < since)) young.add(path);
  }
  if ((data ?? []).length < 1000) break;
}
const unnamed = held.filter((path) => !named.has(path));
const orphans = unnamed.filter((path) => !young.has(path));
if (!dry && orphans.length) {
  for (let at = 0; at < orphans.length; at += 100) {
    const { error: removeError } = await db.storage
      .from("library")
      .remove(orphans.slice(at, at + 100));
    if (removeError) throw new Error(`the files could not be removed: ${removeError.message}`);
  }
}
console.log(
  JSON.stringify({
    held: held.length,
    named: named.size,
    orphans: orphans.length,
    waiting: unnamed.length - orphans.length,
    removed: dry ? 0 : orphans.length,
    dry,
  }),
);
