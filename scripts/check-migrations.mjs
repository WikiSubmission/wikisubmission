// Content is edited only in production. A migration that
// inserts, updates or deletes rows of a content table would be a second way in, and would quietly
// fight the dashboard: this fails on one. A function's body is left out, since a function that
// writes a content table is schema; a DO block runs once, as the migration does, so it is read.
// Every migration is read: the baseline that replaced the older history writes no content. A
// version is also the UTC time the migration was written, as `supabase migration new` stamps it,
// since the CLI reads it as one. `node scripts/check-migrations.mjs <dir>` reads another folder,
// for the tests.
import { readdirSync, readFileSync } from "node:fs";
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

const dir = process.argv[2]
  ? pathToFileURL(`${resolve(process.argv[2])}/`)
  : new URL("supabase/migrations/", root);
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
if (misnamed.length > 0 || failures.length > 0) process.exit(1);
