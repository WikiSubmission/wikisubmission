// Content is edited only in production. A migration that
// inserts, updates or deletes rows of a content table would be a second way in, and would quietly
// fight the dashboard: this fails on one. A function's body is left out, since a function that
// writes a content table is schema; a DO block runs once, as the migration does, so it is read.
// Every migration is read: the baseline that replaced the older history writes no content. A
// version is also the UTC time the migration was written, as `supabase migration new` stamps it,
// since the CLI reads it as one. And a migration is never edited once written: a database that
// applied it never runs it again, so an edit would make production and a fresh replay differ
// unseen. Each migration's SHA-256 is kept in `migrations.sums` beside the folder; one that no
// longer matches fails, and a new one is added with `--sums`, which records the migrations not yet
// listed and never changes one that is. One git does not track yet is still being written: it is
// named, not failed, so work under way blocks no one; once committed it must be listed. `node scripts/check-migrations.mjs <dir>` reads another
// folder, for the tests, and checks no sums there.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = new URL("../packages/db/", import.meta.url);
const lib = readFileSync(new URL("scripts/lib.sh", root), "utf8");
const tables =
  lib
    .match(/CONTENT_TABLES="([^"]*)"/)?.[1]
    .split(/\s+/)
    .filter(Boolean) ?? [];
if (tables.length === 0) {
  console.error("check-migrations: CONTENT_TABLES not found in packages/db/scripts/lib.sh");
  process.exit(1);
}

const write = new RegExp(
  String.raw`\b(insert\s+into|update|delete\s+from|truncate(?:\s+table)?|copy)\s+(?:only\s+)?(?:public\.)?"?(${tables.join("|")})"?\b`,
  "gi",
);

/** Whether a version is a real UTC time, to the second: 20261006130000, never hour 24 or June 31. */
const isTime = (version) => {
  const parts = version
    .match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/)
    ?.slice(1)
    .map(Number);
  if (!parts) return false;
  const [y, mo, d, h, mi, s] = parts;
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  return (
    t.getUTCFullYear() === y &&
    t.getUTCMonth() === mo - 1 &&
    t.getUTCDate() === d &&
    t.getUTCHours() === h &&
    t.getUTCMinutes() === mi &&
    t.getUTCSeconds() === s
  );
};

/** The SQL a migration runs as it applies: a dollar-quoted body after `as` is a function's. */
const runs = (sql) =>
  sql.replace(/\$([A-Za-z_]\w*)?\$([\s\S]*?)\$\1\$/g, (_, _tag, body, at, all) =>
    /\bas\s*$/i.test(all.slice(0, at)) ? " " : ` ${runs(body)} `,
  );

const flags = process.argv.slice(2).filter((a) => a.startsWith("--"));
const folder = process.argv.slice(2).find((a) => !a.startsWith("--"));
const dir = folder ? pathToFileURL(`${resolve(folder)}/`) : new URL("supabase/migrations/", root);
const failures = [];
const misnamed = [];
for (const name of readdirSync(dir).sort()) {
  if (!name.endsWith(".sql")) continue;
  const version = name.match(/^(\d+)_/)?.[1];
  if (!version || !isTime(version)) misnamed.push(name);
  if (!version) continue;
  const sql = runs(
    readFileSync(new URL(name, dir), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .replace(/--.*$/gm, ""),
  );
  for (const m of sql.matchAll(write)) failures.push(`${name}: ${m[1].toLowerCase()} ${m[2]}`);
}

if (misnamed.length > 0) {
  console.error(
    "A migration's version is not the UTC time it was written (YYYYMMDDHHMMSS). Name it with pnpm db migration:new:",
  );
  for (const name of misnamed) console.error(`  ${name}`);
}
if (failures.length > 0) {
  console.error(
    "A migration writes content. Edit it in production, or run it with pnpm db prod:run:",
  );
  for (const f of failures) console.error(`  ${f}`);
}

// The sums, for the repository's own migrations alone.
const changed = [];
const unlisted = [];
if (!folder) {
  const file = new URL("supabase/migrations.sums", root);
  const listed = new Map(
    (existsSync(file) ? readFileSync(file, "utf8") : "")
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [sum, name] = line.split(/\s+/);
        return [name, sum];
      }),
  );
  const tracked = new Set(
    execFileSync("git", ["ls-files", "--", "supabase/migrations"], {
      cwd: new URL(".", root),
      encoding: "utf8",
    })
      .split("\n")
      .filter(Boolean)
      .map((path) => path.split("/").at(-1)),
  );
  const add = [];
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith(".sql")) continue;
    const sum = createHash("sha256")
      .update(readFileSync(new URL(name, dir)))
      .digest("hex");
    const kept = listed.get(name);
    if (kept === undefined) {
      if (flags.includes("--sums")) add.push(`${sum}  ${name}`);
      else if (tracked.has(name)) unlisted.push(`${sum}  ${name}`);
      else
        console.log(
          `check-migrations: ${name} is not committed yet; record it with --sums when it is`,
        );
    } else if (kept !== sum) changed.push(name);
  }
  if (add.length > 0) {
    const before = existsSync(file) ? readFileSync(file, "utf8") : "";
    writeFileSync(file, `${before}${add.join("\n")}\n`);
    console.log(`check-migrations: recorded ${add.length} new migration(s) in migrations.sums`);
  }
}
if (changed.length > 0) {
  console.error(
    "A migration changed after it was written. A database that applied it never runs it again: write a new migration instead.",
  );
  for (const name of changed) console.error(`  ${name}`);
}
if (unlisted.length > 0) {
  console.error(
    "A migration is not in migrations.sums yet. Record it with node scripts/check-migrations.mjs --sums:",
  );
  for (const line of unlisted) console.error(`  ${line.split("  ")[1]}`);
}
if (misnamed.length > 0 || failures.length > 0 || changed.length > 0 || unlisted.length > 0)
  process.exit(1);
