// Checks a pull request's title and description, whichever agent or person opened it
// (docs/Rules/team-workflow.md). The title becomes the commit on main, so it meets the commit rule
// at 64 characters, leaving room for the number GitHub appends. The description keeps every
// section of .github/pull_request_template.md, and each one the approver reads is written, not
// left as the template's own words. Run by the pull-request workflow, with the title and body in
// PR_TITLE and PR_BODY.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(import.meta.dirname, "..");
const TITLE_MAX = 64;
// Ticked boxes are the whole of this section, and an unticked one is an honest answer.
const LISTS_ONLY = new Set(["Checked"]);

const paragraphs = (text) =>
  text
    .replace(/<!--[\s\S]*?-->/g, "")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);

/** The `## ` sections of a description, by heading, each as its paragraphs. */
export const sections = (text) => {
  const found = new Map();
  const parts = text.replace(/\r\n/g, "\n").split(/^## +(.+?) *$/m);
  for (let i = 1; i < parts.length; i += 2) found.set(parts[i], paragraphs(parts[i + 1] ?? ""));
  return found;
};

/** What is wrong with a description, against the template it was opened from. */
export const bodyProblems = (body, template) => {
  const wanted = sections(template);
  const given = sections(body ?? "");
  const problems = [];
  for (const [heading, placeholder] of wanted) {
    const written = given.get(heading);
    if (!written) problems.push(`the description has its "${heading}" section`);
    else if (!LISTS_ONLY.has(heading) && !written.some((p) => !placeholder.includes(p)))
      problems.push(`the "${heading}" section is written, not left as the template's words`);
  }
  return problems;
};

/** What is wrong with a title, as the commit it becomes. */
export const titleProblems = (title) => {
  const problems = [];
  if (title.length > TITLE_MAX)
    problems.push(`the title is at most ${TITLE_MAX} characters (it is ${title.length})`);
  const dir = mkdtempSync(join(tmpdir(), "ws-pull-request-"));
  try {
    const file = join(dir, "TITLE");
    writeFileSync(file, `${title}\n`);
    const r = spawnSync(process.execPath, [join(repo, "scripts/commit-msg.mjs"), file], {
      encoding: "utf8",
    });
    if (r.status !== 0)
      problems.push(
        ...r.stderr
          .split("\n")
          .filter((l) => l.startsWith("  - "))
          .map((l) => l.slice(4)),
      );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return problems;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { PR_TITLE: title = "", PR_BODY: body = "" } = process.env;
  const template = readFileSync(join(repo, ".github/pull_request_template.md"), "utf8");
  const problems = [...titleProblems(title), ...bodyProblems(body, template)];
  if (problems.length) {
    console.error(`pull request: ${title}`);
    console.error(problems.map((p) => `  - ${p}`).join("\n"));
    console.error("Edit the title or description on GitHub; this check runs again on its own.");
    process.exit(1);
  }
  console.log("pull request: title and description are complete");
}
