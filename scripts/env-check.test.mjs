import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

// A copy of the script and the helper it calls, beside an .env of the test's own, so the probe
// runs exactly as it does in the repository without reading anyone's real file.
const repo = join(import.meta.dirname, "..");
const root = mkdtempSync(join(tmpdir(), "ws-env-check-"));
after(() => rmSync(root, { recursive: true, force: true }));
for (const dir of ["scripts", "packages/db/scripts", "packages/db/supabase"])
  mkdirSync(join(root, dir), { recursive: true });
copyFileSync(join(repo, "scripts/env-check.mjs"), join(root, "scripts/env-check.mjs"));
copyFileSync(join(repo, "packages/db/scripts/lib.sh"), join(root, "packages/db/scripts/lib.sh"));
writeFileSync(join(root, "packages/db/supabase/config.toml"), 'project_id = "test"\n');

const check = (dotenv, ...args) => {
  writeFileSync(join(root, ".env"), dotenv);
  const r = spawnSync(process.execPath, [join(root, "scripts/env-check.mjs"), ...args], {
    env: { PATH: process.env.PATH },
    encoding: "utf8",
    timeout: 30_000,
  });
  return `${r.stdout}${r.stderr}`;
};
const run = (url) => check(`PROD_DATABASE_URL=${url}\n`, "--production");

test("the default check leaves production alone even when its settings are present", () => {
  const out = check("PROD_WEB_URL=http://127.0.0.1:1\nPROD_DATABASE_URL=unused\n");
  assert.match(out, /^Local\n/);
  assert.doesNotMatch(out, /^Production$/m);
});

test("a database that refuses the probe never shows its password", () => {
  const out = run("postgresql://drift_reader:FAKEpassw0rdFAKEpassw0rd@127.0.0.1:1/postgres");
  assert.match(out, /PROD_DATABASE_URL set/);
  assert.doesNotMatch(out, /FAKEpassw0rd/);
});

test("a value that is not an address is named by its start, not its contents", () => {
  const out = run("FAKEpassw0rdFAKEpassw0rd");
  assert.doesNotMatch(out, /FAKEpassw0rd/);
});

test("the Stripe key is optional, reported as set or blank and never shown", () => {
  assert.match(check("STRIPE_SECRET_KEY=\n"), /\.\. {2}STRIPE_SECRET_KEY set/);
  const out = check("STRIPE_SECRET_KEY=FAKEstripeFAKEstripe\n");
  assert.match(out, /ok {2}STRIPE_SECRET_KEY set/);
  assert.doesNotMatch(out, /FAKEstripe/);
});
