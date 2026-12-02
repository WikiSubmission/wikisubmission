import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const script = new URL("./check-smoke-paths.mjs", import.meta.url).pathname;

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "ws-smoke-"));
  const app = join(dir, "app");
  const pub = join(dir, "public");
  for (const d of [
    "dashboard/developer/ai/submissionai/sources/[id]",
    "(site)/legal/bylaws",
    "library/file/[...file]",
    "music/(index)",
    "quran",
    "og",
  ])
    mkdirSync(join(app, d), { recursive: true });
  mkdirSync(pub, { recursive: true });
  writeFileSync(join(app, "page.tsx"), "");
  writeFileSync(join(app, "dashboard/developer/ai/submissionai/page.tsx"), "");
  writeFileSync(join(app, "dashboard/developer/ai/submissionai/sources/[id]/page.tsx"), "");
  writeFileSync(join(app, "(site)/legal/bylaws/page.tsx"), "");
  writeFileSync(join(app, "library/file/[...file]/route.ts"), "");
  writeFileSync(join(app, "music/(index)/page.tsx"), "");
  writeFileSync(join(app, "quran/sitemap.ts"), "");
  writeFileSync(join(app, "og/route.ts"), "");
  writeFileSync(join(pub, "logo.png"), "");
  return { dir, app, pub };
}

const run = (smoke, app, pub) => {
  try {
    return { code: 0, out: execFileSync("node", [script, smoke, app, pub], { encoding: "utf8" }) };
  } catch (e) {
    return { code: e.status, out: String(e.stderr) };
  }
};

test("a probed route the app has passes: pages, groups, dynamic and catch-all folders, files", () => {
  const { dir, app, pub } = fixture();
  const smoke = join(dir, "smoke.sh");
  writeFileSync(
    smoke,
    [
      "expect 200 /",
      "expect 307 /dashboard/developer/ai/submissionai",
      "expect 307 /dashboard/developer/ai/submissionai/sources/quran",
      "expect 200 /legal/bylaws",
      "expect 200 /music",
      "expect 404 /library/file/nope",
      "expect 200 /library/file/0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b/name.pdf?download",
      "expect 200 /quran/sitemap.xml",
      "expect 200 /og?k=default",
      "expect 200 /logo.png",
      "expect 404 /bible",
      "expect 308 /legal",
      "",
    ].join("\n"),
  );
  const r = run(smoke, app, pub);
  assert.equal(r.code, 0, r.out);
});

test("a probe of a route the app no longer has fails and names it", () => {
  const { dir, app, pub } = fixture();
  const smoke = join(dir, "smoke.sh");
  writeFileSync(smoke, "expect 307 /dashboard/developer/ai/internal\nexpect 200 /\n");
  const r = run(smoke, app, pub);
  assert.equal(r.code, 1);
  assert.match(r.out, /307 \/dashboard\/developer\/ai\/internal/);
});
