// Checks the environment permissions of each Deno entry, following its imports. Docker images
// and the offline writer use explicit --allow-env lists; a missing name throws at runtime.
// Reads and writes must name their variable in a string so this check can match the launcher.
// The env() helper in _shared/env.ts is checked through its literal callers.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const repo = resolve(join(import.meta.dirname, ".."));
const functions = join(repo, "packages/db/supabase/functions");

const LITERAL = /Deno\.env\.(?:get|set)\(\s*"([A-Z0-9_]+)"\s*(?:,|\))/g;
const HELPER = /(?<![.\w])env\(\s*"([A-Z0-9_]+)"/g;
const ANY_READ = /Deno\.env\.(?:get|set)\(/g;
const DEFINES_HELPER = /\b(?:const|function)\s+env\b/;
const RELATIVE_IMPORT =
  /\b(?:import|export)\b[^"';]*?\bfrom\s*"(\.\.?\/[^"]+)"|\bimport\s*\(?\s*"(\.\.?\/[^"]+)"/g;

/** Every local file an entry imports, including files outside its own folder. */
function graph(entry, seen = new Set()) {
  if (seen.has(entry)) return seen;
  if (!existsSync(entry))
    throw new Error(`check-functions-env: missing import ${entry.slice(repo.length + 1)}`);
  seen.add(entry);
  for (const m of readFileSync(entry, "utf8").matchAll(RELATIVE_IMPORT)) {
    graph(resolve(dirname(entry), m[1] ?? m[2]), seen);
  }
  return seen;
}

const ENTRIES = [
  { launcher: "packages/db/scripts/ai-write.sh", entry: "ai/write/run.ts" },
  {
    launcher: "packages/db/ai.Dockerfile",
    entry: "ai/index.ts",
  },
  {
    launcher: "packages/db/ai.Dockerfile",
    entry: "ai/library/run.ts",
  },
  {
    launcher: "packages/db/functions.Dockerfile",
    entry: "suggest/run.ts",
  },
  {
    launcher: "packages/db/notify.Dockerfile",
    entry: "notify/run.ts",
  },
];

/** The variables a file reads, and whether it reads one this check cannot name. */
function reads(text) {
  const named = [
    ...[...text.matchAll(LITERAL)].map((m) => m[1]),
    ...[...text.matchAll(HELPER)].map((m) => m[1]),
  ];
  const helper = DEFINES_HELPER.test(text);
  const hidden = [...text.matchAll(ANY_READ)].length - [...text.matchAll(LITERAL)].length;
  // The helper reads its argument; its calls, wherever they are, name the variables.
  return { named, unchecked: helper ? hidden > 1 : hidden > 0 };
}

/** The --allow-env list on the line of the image or local script that runs the entry. */
function allowed(launcher, entry) {
  const line = readFileSync(join(repo, launcher), "utf8")
    .split("\n")
    .find((l) => l.includes("--allow-env=") && l.includes(` ${entry}`));
  return new Set(line?.match(/--allow-env=([A-Z0-9_,]+)/)?.[1]?.split(",") ?? []);
}

const problems = [];
for (const { launcher, entry } of ENTRIES) {
  const list = allowed(launcher, entry);
  if (!list.size) {
    console.error(`check-functions-env: no --allow-env list runs ${entry} in ${launcher}`);
    process.exit(1);
  }
  for (const file of graph(join(functions, entry))) {
    const where = file.slice(repo.length + 1);
    const { named, unchecked } = reads(readFileSync(file, "utf8"));
    for (const name of named) {
      if (!list.has(name))
        problems.push(`${where}: ${name} is not in ${entry}'s list in ${launcher}`);
    }
    if (unchecked) problems.push(`${where}: reads a variable not named in a string`);
  }
}

if (problems.length) {
  console.error(
    `check-functions-env: the Deno services read variables their launchers do not allow:\n${[...new Set(problems)].map((m) => `  ${m}`).join("\n")}\nAdd each to --allow-env on its entry's line in its launcher, and name it in a string.`,
  );
  process.exit(1);
}
console.log("check-functions-env: every variable the Deno services read is allowed");
