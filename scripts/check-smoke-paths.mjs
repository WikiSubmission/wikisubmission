// Every path the smoke suite expects to find (200 or 307) must be a route the web app has, so a
// route renamed in the app fails here, before a push, rather than in CI after the build. A path's
// segments walk `apps/web/app`: a route group `(name)` is passed through, a dynamic segment
// `[x]`, `[...x]` or `[[...x]]` takes any value, and the walk must end at a `page.tsx` or a
// `route.ts`. A file path (`/sitemap.xml`, `/logo.png`) is the app's metadata file of that name
// (`sitemap.ts`), a file beside the pages, or a file in `apps/web/public`. Paths the suite expects
// to be absent (404) or redirected (301, 308) are not checked: a redirect lives in next.config.
// `node scripts/check-smoke-paths.mjs [smoke.sh] [app dir] [public dir]` reads other files, for
// the tests.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const smoke = process.argv[2] ? resolve(process.argv[2]) : join(root, "scripts/smoke.sh");
const app = process.argv[3] ? resolve(process.argv[3]) : join(root, "apps/web/app");
const pub = process.argv[4] ? resolve(process.argv[4]) : join(root, "apps/web/public");

const isDir = (p) => existsSync(p) && statSync(p).isDirectory();
const isFile = (p) => existsSync(p) && statSync(p).isFile();
const entries = (dir) => (isDir(dir) ? readdirSync(dir) : []);

/** Whether the segments from `at` reach a page or a route handler, through groups and dynamic folders. */
function reaches(dir, segments) {
  if (!segments.length)
    return (
      isFile(join(dir, "page.tsx")) ||
      isFile(join(dir, "page.ts")) ||
      isFile(join(dir, "route.ts")) ||
      isFile(join(dir, "route.tsx")) ||
      // A catch-all beneath answers the folder itself, as does a group's page (`(index)/page.tsx`).
      entries(dir).some(
        (e) => (/^\[\[\.\.\./.test(e) || /^\(.*\)$/.test(e)) && reaches(join(dir, e), []),
      )
    );
  const [head, ...rest] = segments;
  for (const e of entries(dir)) {
    const next = join(dir, e);
    if (!isDir(next)) continue;
    if (/^\(.*\)$/.test(e)) {
      if (reaches(next, segments)) return true;
    } else if (/^\[\[?\.\.\..*\]\]?$/.test(e)) {
      // A catch-all takes the rest, however long.
      if (reaches(next, [])) return true;
    } else if (/^\[.*\]$/.test(e) || e === head) {
      if (reaches(next, rest)) return true;
    }
  }
  return false;
}

/** Whether a path with a file extension is served: a metadata file, a file beside the pages, or public. */
function servedFile(segments) {
  const name = segments.at(-1) ?? "";
  const base = name.replace(/\.[a-z0-9]+$/i, "");
  const dir = join(app, ...segments.slice(0, -1));
  return (
    isFile(join(pub, ...segments)) ||
    isFile(join(dir, name)) ||
    isFile(join(dir, `${base}.ts`)) ||
    isFile(join(dir, `${base}.tsx`)) ||
    reaches(dir, [name])
  );
}

const lines = readFileSync(smoke, "utf8").split("\n");
const missing = [];
for (const line of lines) {
  const m = line.match(/^expect\s+(\d{3})\s+(\S+)/);
  if (!m) continue;
  const status = Number(m[1]);
  if (status !== 200 && status !== 307) continue;
  // A path the shell builds ("$(printf ...)") is the suite's own; a quoted one loses its quotes.
  if (m[2].includes("$(")) continue;
  const spelled = m[2].replace(/^["']|["']$/g, "");
  const path = (spelled.split("?")[0] ?? "/").replace(/\/+$/, "") || "/";
  const segments = path.split("/").filter(Boolean).map(decodeURIComponent);
  // A route first (a catch-all may answer a file-like path), then a file the app serves.
  const found =
    reaches(app, segments) || (/\.[a-z0-9]+$/i.test(segments.at(-1) ?? "") && servedFile(segments));
  if (!found) missing.push(`${m[1]} ${spelled}`);
}

if (missing.length) {
  console.error(
    "check-smoke-paths: the smoke suite expects these, but the app has no such route (rename the probe with the route):",
  );
  for (const p of missing) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`check-smoke-paths: every probed route exists`);
