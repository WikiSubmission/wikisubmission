import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("the offline writer drops unrelated production credentials and scopes Deno", () => {
  const root = mkdtempSync(join(tmpdir(), "ws-writer-env-"));
  try {
    const db = join(root, "packages/db");
    const bin = join(root, "bin");
    for (const dir of [bin, join(db, "scripts"), join(db, "supabase/functions")])
      mkdirSync(dir, { recursive: true });
    for (const name of ["ai-write.sh", "lib.sh"])
      copyFileSync(
        new URL(`../packages/db/scripts/${name}`, import.meta.url),
        join(db, "scripts", name),
      );
    writeFileSync(join(db, "supabase/config.toml"), 'project_id = "test"\n');
    writeFileSync(
      join(bin, "deno"),
      `#!/bin/sh\nexec '${process.execPath}' '${join(root, "inspect.mjs")}' "$@"\n`,
      { mode: 0o700 },
    );
    writeFileSync(
      join(root, "inspect.mjs"),
      `console.log(JSON.stringify({args:process.argv.slice(2),env:process.env}));\n`,
    );
    const run = spawnSync("sh", [join(db, "scripts/ai-write.sh"), "accounts", "--sql"], {
      env: {
        PATH: `${bin}:${process.env.PATH}`,
        PROD_SUPABASE_URL: "https://db.test",
        PROD_SUPABASE_ANON_KEY: "test-anon",
        PROD_SUPABASE_SERVICE_ROLE_KEY: "test-service",
        PROD_JWT_SECRET: "unused-secret",
        PROD_DATABASE_URL: "unused-database",
        ANTHROPIC_API_KEY: "test-anthropic",
        OPENAI_API_KEY: "test-openai",
      },
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stderr);
    const { env, args } = JSON.parse(run.stdout);
    assert.deepEqual(
      Object.keys(env).filter((key) => key.startsWith("PROD_")),
      [],
    );
    assert.equal(env.SUPABASE_URL, "https://db.test");
    assert.equal(env.SUPABASE_SERVICE_ROLE_KEY, "test-service");
    assert.ok(args.includes("--frozen"));
    assert.ok(args.includes("--allow-read=../../.written"));
    assert.ok(args.includes("--allow-write=../../.written"));
    assert.ok(args.includes("--allow-net=api.anthropic.com,api.openai.com,db.test"));
    assert.ok(args.some((arg) => arg.startsWith("--allow-env=")));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
