// Fails when a document names a file that does not exist. Documents quote paths in backticks
// (`apps/web/lib/quran/index.ts`, `reader-shell.tsx`); a rename that forgets the docs leaves them
// pointing at nothing, and the next reader, person or agent, goes looking for it. Also fails when
// the design rules call a type role by a name the manifest retired, which the web no longer has.
// Runs as part of `pnpm lint`.
// Also warns, without failing, when a feature document has grown past what one reading holds.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";

const repo = resolve(join(import.meta.dirname, ".."));
const tracked = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
  cwd: repo,
  encoding: "utf8",
})
  .split("\n")
  .filter(Boolean)
  .filter((f) => existsSync(join(repo, f)));
const names = new Set(tracked.map((f) => basename(f)));
const dirs = new Set(
  tracked.flatMap((f) =>
    f
      .split("/")
      .slice(0, -1)
      .map((_, i, a) => a.slice(0, i + 1).join("/")),
  ),
);

const docs = tracked.filter(
  (f) => f.endsWith(".md") && !f.endsWith("ARTWORK_CATALOG.md") && !f.includes("node_modules"),
);

// Where a relative path in a document may be rooted: the repository, the document's own folder,
// and each app and package (docs often say `lib/quran/index.ts` for apps/web/lib/quran/index.ts).
const roots = [
  "",
  "apps/web",
  "packages/db",
  "packages/db/supabase",
  "packages/db/supabase/functions",
  "packages/quran",
  "packages/reader",
  "packages/site",
  "packages/tokens",
  "packages/ui",
  "apps/android",
  "docs",
];
const FILE = /\.(tsx?|mjs|js|sql|md|json|css|sh|toml|swift|kts?|ya?ml|png|webp|jpg|gz)$/;
// Files a document names that are not ours to have: a host's configuration it explains, the
// content snapshot `pnpm db sync` writes on a laptop (gitignored), and the seed that left git.
const ELSEWHERE = new Set([
  "railway.json",
  "packages/db/.snapshot/content.sql.gz",
  ".snapshot/content.sql.gz",
  "packages/db/supabase/seed.sql.gz",
]);

const findings = [];
for (const doc of docs) {
  const text = readFileSync(join(repo, doc), "utf8");
  // Code blocks show commands and examples, not references, and a Decisions section is a dated
  // record that may name what has since been retired.
  const prose = text
    .replace(/```[\s\S]*?```/g, "")
    .replace(/^## Decisions[\s\S]*?(?=^## |(?![\s\S]))/m, "");
  for (const m of prose.matchAll(/`([^`\s]+)`/g)) {
    const ref = m[1].replace(/:\d+(-\d+)?$/, "").replace(/[),.;]+$/, "");
    if (/^(https?:|@|\.\.?$|-)/.test(ref) || /[*<>{}$|=]/.test(ref)) continue;
    if (ref === "/" || ref === "../" || ELSEWHERE.has(ref)) continue;
    const isPath = ref.includes("/") ? FILE.test(ref) || ref.endsWith("/") : FILE.test(ref);
    if (!isPath) continue;
    // A leading slash means the repository root; a trailing one, a folder.
    const clean = ref.replace(/^\//, "").replace(/\/$/, "");
    if (ref.endsWith("/")) {
      const tail = `/${clean}`;
      if (
        !dirs.has(clean) &&
        ![...dirs].some((d) => `/${d}`.endsWith(tail)) &&
        clean !== "gitignored"
      )
        findings.push(`${doc}: \`${ref}\` names no folder in the repository`);
      continue;
    }
    if (!clean.includes("/")) {
      if (!names.has(clean)) findings.push(`${doc}: \`${ref}\` names no file in the repository`);
      continue;
    }
    const candidates = [
      ...roots.map((r) => join(r, clean)),
      relative(repo, join(repo, dirname(doc), clean)),
    ];
    // Or the tail of a deeper path, as a folder is: `_frame/overview.tsx` for the dashboard's.
    const found =
      candidates.some((c) => tracked.includes(c) || dirs.has(c)) ||
      tracked.some((f) => f.endsWith(`/${clean}`));
    if (!found) findings.push(`${doc}: \`${ref}\` does not exist`);
  }
}

// A role the manifest retired (`renamed.type`) lives on only as Swift's deprecated alias, so a rule
// that calls for it sends a screen to a class the web does not have. Named in code (a class, a
// prop, a Swift role) or quoted alone. A dated section and the retired list are records of the
// rename and may name what went.
const tokens = JSON.parse(readFileSync(join(repo, "packages/tokens/tokens.json"), "utf8"));
const retired = Object.keys(tokens.renamed?.type ?? {}).join("|");
if (retired) {
  const used = new RegExp(
    `\\btext-(${retired})\\b|\\bfont=["'](${retired})["']|\\.role\\(\\.(${retired})\\)|\`(${retired})\``,
    "g",
  );
  for (const doc of docs.filter(
    (f) => f.startsWith("docs/Rules/") && !f.endsWith("tried-and-retired.md"),
  )) {
    const text = readFileSync(join(repo, doc), "utf8")
      .replace(/^## Decisions[\s\S]*?(?=^## |(?![\s\S]))/m, "")
      .replace(/^#{2,} .*\(\d{4}-\d{2}-\d{2}\)[\s\S]*?(?=^#+ |(?![\s\S]))/gm, "");
    for (const m of text.matchAll(used))
      findings.push(
        `${doc}: \`${m[0].replaceAll("`", "")}\` is a retired type role; see renamed.type`,
      );
  }
}

// A feature document keeps its last 14 days of Decisions (docs/Features/TEMPLATE.md); one that
// keeps everything grows until neither a person nor an agent session reads it in one pass. A
// warning, since removing the entries is an editor's judgment and should not hold a commit.
const FEATURE_MAX_KB = 60;
for (const doc of docs.filter((f) => f.startsWith("docs/Features/"))) {
  const kb = Math.round(statSync(join(repo, doc)).size / 1024);
  if (kb > FEATURE_MAX_KB)
    console.warn(
      `check-doc-refs: warning, ${doc} is ${kb} KB (over ${FEATURE_MAX_KB}): remove Decisions older than 14 days`,
    );
}

if (findings.length) {
  console.error(`check-doc-refs: ${findings.length} stale reference(s)\n${findings.join("\n")}`);
  process.exit(1);
}
console.log(`check-doc-refs: ${docs.length} documents, every quoted path exists`);
