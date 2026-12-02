// Checks a commit message against CONTRIBUTING.md: a conventional subject of at most 72
// characters with a known scope, no dashes, and no co-author line. Run by .githooks/commit-msg,
// and by CI over every commit in a pull request, since a hook runs only where it is installed.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const TYPES = ["feat", "fix", "refactor", "perf", "docs", "test", "chore", "ci", "build", "revert"];
// A scope is a workspace folder (apps/web is `web`, packages/reader is `reader`), read from disk
// so a new package is a scope the day it lands, or one of the concerns that is not a folder.
const repo = join(import.meta.dirname, "..");
const folders = ["apps", "packages"].flatMap((dir) =>
  readdirSync(join(repo, dir), { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith("."))
    .map((e) => e.name),
);
const SCOPES = [...folders, "ai", "worker", "ci", "docs", "deps"];

// `git commit -v` hands the hook the staged diff below a scissors line; only what is above it is
// the message.
const message = readFileSync(process.argv[2], "utf8")
  .split(/^# -+ >8 -+$/m)[0]
  .split("\n")
  .filter((l) => !l.startsWith("#"))
  .join("\n")
  .trim();
const subject = message.split("\n")[0] ?? "";
const problems = [];
const DASH = /[\u2014\u2013]/;

if (/^(Merge|Revert|fixup!|squash!) /.test(subject)) process.exit(0);
const m = /^(\w+)(?:\(([\w-]+)\))?(!)?: (.+)$/.exec(subject);
if (!m) problems.push("the subject is `type(scope): summary`");
else {
  const [, type, scope, , summary] = m;
  if (!TYPES.includes(type)) problems.push(`the type is one of ${TYPES.join(", ")}`);
  if (scope && !SCOPES.includes(scope)) problems.push(`the scope is one of ${SCOPES.join(", ")}`);
  if (/^[A-Z]/.test(summary) && !/^[A-Z]{2,}/.test(summary))
    problems.push("the summary starts lower case");
  if (/\.$/.test(summary)) problems.push("the summary has no closing period");
}
if (subject.length > 72)
  problems.push(`the subject is at most 72 characters (it is ${subject.length})`);
if (DASH.test(message)) problems.push("there are no em or en dashes");
if (/^co-authored-by:/im.test(message)) problems.push("there is no co-author line");

if (problems.length) {
  console.error(`commit message: ${subject}\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  console.error("See CONTRIBUTING.md.");
  process.exit(1);
}
