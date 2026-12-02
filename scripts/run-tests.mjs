// Runs `node --test` over the given glob patterns, and fails when they match no file. On its own,
// `node --test` passes a pattern that matches nothing, so a moved folder or a renamed suffix would
// drop a package's tests without a sound. A package runs it as
// `node ../../scripts/run-tests.mjs "src/**/*.test.ts"`; flags pass through to `node --test`.
import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";

const args = process.argv.slice(2);
const patterns = args.filter((a) => !a.startsWith("-"));
if (patterns.length === 0) {
  console.error('run-tests: name the test files as a glob, for example "src/**/*.test.ts"');
  process.exit(2);
}

// `node --test` leaves dependencies out of what a pattern matches, so the count does too.
const files = patterns
  .flatMap((p) => globSync(p))
  .filter((f) => !f.split(/[\\/]/).includes("node_modules"));
if (files.length === 0) {
  console.error(`run-tests: no test file matches ${patterns.join(" ")} in ${process.cwd()}`);
  process.exit(1);
}

// The patterns themselves, not the list, so `node --test` matches exactly as it would alone.
const run = spawnSync(process.execPath, ["--test", ...args], { stdio: "inherit" });
process.exit(run.status ?? 1);
