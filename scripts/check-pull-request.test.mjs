import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { bodyProblems, sections, titleProblems } from "./check-pull-request.mjs";

const script = join(import.meta.dirname, "check-pull-request.mjs");
const template = readFileSync(
  join(import.meta.dirname, "..", ".github/pull_request_template.md"),
  "utf8",
);

const filled = `## What changes

The Library's search finds a work by its translator's name.

## Web, iOS, Android

- Web: the Library's search reads the translator's name. Searched for three translators.
- iOS: the same search through the same function. Not opened.
- Android: does not have the Library yet.

## Pictures

None, the results look as they did.

## Checked

- [x] \`pnpm check\` passes
- [ ] The feature document is updated in this change

## Not checked

The iOS app, which searches through the same function.

## Asked by

A teammate, who could not find a book by its translator.

By opening this pull request you agree to the contribution terms in \`CONTRIBUTING.md\`.
`;

test("the template's own sections are read by heading", () => {
  assert.deepEqual(
    [...sections(template).keys()],
    ["What changes", "Web, iOS, Android", "Pictures", "Checked", "Not checked", "Asked by"],
  );
});

test("a written description passes", () => {
  assert.deepEqual(bodyProblems(filled, template), []);
});

test("the template opened and left as it is fails on every written section", () => {
  const problems = bodyProblems(template, template);
  assert.equal(problems.length, 5);
  assert.ok(problems.every((p) => /is written, not left/.test(p)));
  assert.ok(!problems.some((p) => p.includes('"Checked"')));
});

test("an empty or missing section is named", () => {
  const body = filled.replace("A teammate, who could not find a book by its translator.\n\n", "");
  assert.deepEqual(bodyProblems(body, template), [
    'the "Asked by" section is written, not left as the template\'s words',
  ]);
  assert.deepEqual(bodyProblems(filled.replace("## Pictures", "## Photos"), template), [
    'the description has its "Pictures" section',
  ]);
  assert.equal(bodyProblems("", template).length, 6);
});

test("a comment alone does not count as writing", () => {
  const body = filled.replace("None, the results look as they did.", "<!-- pictures to follow -->");
  assert.deepEqual(bodyProblems(body, template), [
    'the "Pictures" section is written, not left as the template\'s words',
  ]);
});

test("the title meets the commit rule at 64 characters", () => {
  assert.deepEqual(titleProblems("fix(web): find a work by its translator"), []);
  assert.match(titleProblems(`docs: ${"a".repeat(60)}`)[0], /at most 64 characters \(it is 66\)/);
  assert.match(titleProblems("Fixed the search").join(), /type\(scope\): summary/);
  assert.match(titleProblems("fix(web): Find a work").join(), /starts lower case/);
});

test("run as the workflow runs it, the exit code says whether it passed", () => {
  const run = (title, body) =>
    spawnSync(process.execPath, [script], {
      encoding: "utf8",
      env: { ...process.env, PR_TITLE: title, PR_BODY: body },
    });
  assert.equal(run("fix(web): find a work by its translator", filled).status, 0);
  const failed = run("Update stuff", template);
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /type\(scope\): summary/);
  assert.match(failed.stderr, /"What changes" section is written/);
});
