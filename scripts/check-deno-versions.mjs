// Fails when a Deno import map pins an npm package at another version than the workspace installs
// it. notify imports @ws/practices through packages/db/supabase/functions/deno.json, so a bump on
// one side alone would work out prayer times with one adhan on the site and another in reminders.
// Each `npm:` import in a deno.json is compared with every workspace package.json that names the
// package: an exact version there must match exactly, and a range must match the version
// pnpm-lock.yaml resolved for that package. A deno.json version must itself be exact.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const repo = join(import.meta.dirname, "..");
const SKIP = new Set(["node_modules", ".git", ".next", ".turbo", "dist", "build", ".claude"]);

/** Every file named `name` under the workspace folders. */
function find(name, dir = repo, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name) || entry.name.startsWith(".")) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) find(name, path, out);
    else if (entry.name === name) out.push(path);
  }
  return out;
}

/** The versions pnpm resolved, by importer folder and package name. */
function resolved() {
  const lock = readFileSync(join(repo, "pnpm-lock.yaml"), "utf8");
  const out = new Map();
  const start = lock.indexOf("\nimporters:\n");
  const end = lock.indexOf("\npackages:\n", start);
  if (start < 0) return out;
  let importer = null;
  let pkg = null;
  for (const line of lock.slice(start, end < 0 ? undefined : end).split("\n")) {
    const at = /^ {2}(\S[^:]*):$/.exec(line);
    if (at) {
      importer = at[1];
      continue;
    }
    const named = /^ {6}'?([^':]+)'?:$/.exec(line);
    if (named) {
      pkg = named[1];
      continue;
    }
    const version = /^ {8}version: ([^\s(]+)/.exec(line);
    if (version && importer && pkg) out.set(`${importer}|${pkg}`, version[1]);
  }
  return out;
}

const EXACT = /^\d+\.\d+\.\d+(-[\w.]+)?$/;
const FIELDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];
const specOf = (json, name) =>
  FIELDS.map((field) => json[field]?.[name]).find((v) => v !== undefined);
const pnpm = resolved();
const manifests = find("package.json").map((path) => ({
  path,
  json: JSON.parse(readFileSync(path, "utf8")),
}));
const problems = [];

for (const denoJson of find("deno.json")) {
  const imports = JSON.parse(readFileSync(denoJson, "utf8")).imports ?? {};
  for (const target of Object.values(imports)) {
    const m = /^npm:(@?[^@]+)@([^/]+)/.exec(String(target));
    if (!m) continue;
    const [, name, version] = m;
    const where = relative(repo, denoJson);
    const named = manifests.filter(({ json }) => specOf(json, name) !== undefined);
    if (named.length && !EXACT.test(version)) {
      problems.push(`${where}: ${name}@${version} is not an exact version`);
      continue;
    }
    for (const { path, json } of named) {
      const spec = specOf(json, name);
      const folder = relative(repo, join(path, "..")) || ".";
      const wanted = EXACT.test(spec) ? spec : pnpm.get(`${folder}|${name}`);
      if (!wanted) problems.push(`${where}: ${name} has no resolved version for ${folder}`);
      else if (wanted !== version)
        problems.push(
          `${where}: ${name}@${version}, but ${relative(repo, path)} installs ${wanted} (${spec})`,
        );
    }
  }
}

if (problems.length) {
  console.error(
    `check-deno-versions: a Deno import map and the workspace disagree:\n  ${problems.join("\n  ")}\nBump both, then run \`deno install\` in the deno.json's folder and \`pnpm install\`.`,
  );
  process.exit(1);
}
console.log("check-deno-versions: every npm version in a deno.json matches the workspace");
