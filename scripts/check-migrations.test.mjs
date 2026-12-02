import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

// Each test writes one migration into a folder of its own and runs the check over it, so the
// repository's own migrations play no part.
const script = join(import.meta.dirname, "check-migrations.mjs");
let dir = "";
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ws-check-migrations-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const check = (sql, name = "20991231000000_change.sql") => {
  writeFileSync(join(dir, name), sql);
  const r = spawnSync(process.execPath, [script, dir], { encoding: "utf8", timeout: 30_000 });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
};

test("an update of a content table fails, whatever the migration's date", () => {
  const r = check("update public.quran_verses set english = 'x';", "20261006000000_fix.sql");
  assert.equal(r.status, 1);
  assert.match(r.out, /20261006000000_fix\.sql: update quran_verses/);
});

test("a write inside a DO block fails, since the block runs once like the rest", () => {
  const r = check(
    "do $$ begin update public.graphics_prompts set body = 'x' where id = 'house'; end $$;",
  );
  assert.equal(r.status, 1);
  assert.match(r.out, /update graphics_prompts/);
});

test("a function body that writes a content table is schema, and passes", () => {
  const r = check(`
    create or replace function public.touch() returns trigger language plpgsql as $fn$
    begin
      update public.quran_verses set english = english;
      return new;
    end
    $fn$;
  `);
  assert.equal(r.status, 0, r.out);
});

test("a function body set apart from its `as` by any whitespace passes", () => {
  const r = check(`
    create function public.f() returns void language sql
      as
            $$ update public.media set title = title $$;
  `);
  assert.equal(r.status, 0, r.out);
});

test("a function created inside a DO block is still schema", () => {
  const r = check(`
    do $$ begin
      execute $q$ create function public.f() returns void language sql as $b$ delete from public.media $b$ $q$;
    end $$;
  `);
  assert.equal(r.status, 0, r.out);
});

test("a write named only in a comment passes", () => {
  const r = check(
    "-- update public.quran_verses set english = 'x';\n/* insert into media */\nselect 1;",
  );
  assert.equal(r.status, 0, r.out);
});

test("a write to a runtime table passes", () => {
  const r = check("insert into public.ai_runs (ok) values (true);");
  assert.equal(r.status, 0, r.out);
});

test("a version that is a real UTC time passes", () => {
  const r = check("select 1;", "20261006235959_late.sql");
  assert.equal(r.status, 0, r.out);
});

test("a version with an hour past 23 or a day the month lacks fails", () => {
  for (const name of ["20261006240000_x.sql", "20260631120000_x.sql", "2026100612_x.sql"]) {
    const r = check("select 1;", name);
    assert.equal(r.status, 1, name);
    assert.ok(r.out.includes(name), r.out);
    rmSync(join(dir, name));
  }
});
