import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const script = join(import.meta.dirname, "run-tests.mjs");
const dir = mkdtempSync(join(tmpdir(), "ws-run-tests-"));
after(() => rmSync(dir, { recursive: true, force: true }));

mkdirSync(join(dir, "src"));
writeFileSync(
  join(dir, "src/passes.test.mjs"),
  'import { test } from "node:test";\ntest("x", () => {});\n',
);
writeFileSync(
  join(dir, "src/fails.test.mjs"),
  'import assert from "node:assert";\nimport { test } from "node:test";\ntest("x", () => assert.fail());\n',
);

// The runner marks the processes it starts as its own; the script's inner run must not inherit it.
const { NODE_TEST_CONTEXT: _, ...env } = process.env;
const run = (...args) =>
  spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: "utf8", env });

test("a pattern that matches no file fails", () => {
  const r = run("lib/**/*.test.mjs");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no test file matches lib\/\*\*\/\*\.test\.mjs/);
});

test("a pattern that matches passing tests passes", () => {
  assert.equal(run("src/passes.test.mjs").status, 0);
});

test("a failing test still fails", () => {
  assert.notEqual(run("src/*.test.mjs").status, 0);
});

test("no pattern at all is a usage error", () => {
  assert.equal(run().status, 2);
});
