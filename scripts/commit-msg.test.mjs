import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const script = join(import.meta.dirname, "commit-msg.mjs");
const dir = mkdtempSync(join(tmpdir(), "ws-commit-msg-"));
after(() => rmSync(dir, { recursive: true, force: true }));

const check = (message) => {
  const file = join(dir, "COMMIT_EDITMSG");
  writeFileSync(file, message);
  return spawnSync(process.execPath, [script, file], { encoding: "utf8" });
};

test("every workspace package is a scope", () => {
  assert.equal(check("fix(reader): keep the dock above the keyboard\n").status, 0);
  assert.equal(check("feat(web): a page\n").status, 0);
});

test("a scope that is no package or concern is refused", () => {
  const r = check("fix(nothing): x\n");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /the scope is one of .*reader/);
});

test("the staged diff of a verbose commit is not read as the message", () => {
  const scissors = "# ------------------------ >8 ------------------------";
  const diff = `${scissors}\n# Do not modify or remove the line above.\ndiff --git a/x b/x\n+a dash \u2014 in a file\n`;
  assert.equal(check(`fix(web): x\n\n${diff}`).status, 0);
});

test("a dash or a co-author line in the message itself is refused", () => {
  assert.equal(check("fix(web): a \u2014 b\n").status, 1);
  assert.equal(check("fix(web): x\n\nCo-authored-by: A <a@example.org>\n").status, 1);
});
