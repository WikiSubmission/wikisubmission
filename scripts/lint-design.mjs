// The design and voice linter: fails on a raw visual literal outside the design system, on a
// pattern the rules retired, or on a voice violation. A value in a client and not in tokens.json
// is a bug. Runs as part of `pnpm lint`.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const repo = resolve(join(import.meta.dirname, ".."));
const tokens = JSON.parse(readFileSync(join(repo, "packages/tokens/tokens.json"), "utf8"));
const findings = [];

// Everything we write: what git tracks or would track, so an ignored folder (dependencies, build
// output, a local snapshot) is never read. Left out by path: the migrations, which carry the
// scripture and the documents as published, whose punctuation is the book's, not ours; the
// images; the glass engine, which is copied as published; and what a generator writes.
const skipped =
  /^(packages\/db\/supabase\/migrations|packages\/ui\/assets|packages\/ui\/src\/liquid-glass|packages\/tokens\/generated)\//;
const lintable =
  /(\.(tsx?|jsx?|mjs|css|swift|kts?|xml|md|json|toml|ya?ml|sh|sql)|Dockerfile|\.env\.example)$|^\.githooks\//;
const generated =
  /(types\.gen\.ts|tokens\.css|Tokens\.(swift|kt)|deno\.lock|pnpm-lock\.yaml|ARTWORK_CATALOG\.md)$/;
const self = /^scripts\/lint-design\.mjs$/;

const code = /\.(tsx?|jsx?|mjs|css|swift)$/;
const script = /\.(tsx?|jsx?|mjs)$/;
const app = /^apps\/.*\.(tsx?|jsx?)$/;
const client = /^(apps|packages\/(ui|reader))\//;
const roles = Object.keys(tokens.type).join("|");

// The string literals on one line, outside comments: a quote to its close, escapes skipped, and a
// Swift interpolation `\(...)` read as code. A string that spans lines is read up to the line's end.
const literals = (line, quotes) => {
  const found = [];
  let i = 0;
  while (i < line.length) {
    const c = line[i];
    if (c === "/" && line[i + 1] === "/") break;
    if (!quotes.includes(c)) {
      i++;
      continue;
    }
    let text = "";
    i++;
    while (i < line.length && line[i] !== c) {
      if (line[i] === "\\" && line[i + 1] === "(") {
        let depth = 0;
        for (i++; i < line.length; i++) {
          if (line[i] === "(") depth++;
          else if (line[i] === ")" && --depth === 0) break;
        }
        i++;
        text += " ";
        continue;
      }
      if (line[i] === "\\") i++;
      else text += line[i];
      i++;
    }
    i++;
    found.push(text);
  }
  return found;
};
// A sentence that ends on an exclamation mark: after a word, at the string's end or before a space.
const exclaims = (text) => /[\p{L}\d.)]!(?=\s|$)/u.test(text);

const rules = [
  { name: "raw hex color", re: /#[0-9a-fA-F]{3,8}\b/g, only: code, scope: client },
  { name: "raw rgb/hsl color", re: /\b(rgba?|hsla?)\(/g, only: code, scope: client },
  {
    // Any `name-[value]` utility. The lookbehind keeps a match from starting inside a hyphenated
    // name, so `md:grid-cols-[...]` is judged as grid-cols, not as cols. The allowlist is the
    // few utilities whose value is structure (a track list, a property list), never a visual one.
    name: "arbitrary Tailwind value",
    re: /(?<![\w-])-?(?!(?:grid-cols|grid-rows|transition)-\[)[a-z][a-z-]*-\[[^\]]+\]/g,
    only: /\.(tsx|jsx)$/,
    scope: client,
  },
  { name: "raw px size", re: /(?<![\w-])\d+px\b/g, only: /\.(tsx?|jsx?|css)$/, scope: client },
  {
    // React reads a bare number on these as px, so it is the px rule without the unit. Zero is
    // no size. The link preview card is drawn by an image renderer that reads only inline styles,
    // so it alone sets them.
    name: "raw size in a style object",
    re: /\b(fontSize|letterSpacing|padding\w*|margin\w*|gap|borderRadius)\s*:\s*-?[1-9]/g,
    only: /\.(tsx|jsx)$/,
    scope: /^apps\/(?!web\/lib\/meta\/card\.tsx$)/,
  },
  {
    // The breakpoints are the manifest's (`breakpoint` in tokens.json, which Tailwind's md and lg
    // read). A stylesheet reaches them with `@variant md`, `lg` or `max-md`, so a written width
    // cannot drift from the classes.
    name: "written breakpoint in a media query (use @variant)",
    re: /@media[^{]*\d(px|r?em)\b/g,
    only: /\.css$/,
    scope: client,
  },
  {
    // The layers are the manifest's (`layer` in tokens.json): a number written here is one the
    // others cannot see, which is how a sheet once rose over the dock.
    name: "numbered layer (name a layer from tokens.json: z-<name> or var(--z-index-<name>))",
    re: /z-index\s*:\s*-?\d/g,
    only: /\.css$/,
    scope: /^(apps|packages)\//,
  },
  {
    name: "numbered layer (name a layer from tokens.json: z-<name> or var(--z-index-<name>))",
    re: /(?<![\w-])-?z-(\d|\[)/g,
    only: /\.(tsx?|jsx?)$/,
    scope: /^(apps|packages)\//,
  },
  {
    name: "drop shadow",
    re: /\bshadow-(?!none)\w+|box-shadow\s*:(?!\s*(none|inset))/g,
    only: code,
    scope: client,
  },
  {
    // A local address in what ships: on the live site it points at the visitor's own machine, so
    // the browser asks them for local network access and the image or call never arrives
    // (three test backdrops on the home doors once).
    name: "local address in shipped code",
    re: /https?:\/\/(?:127\.0\.0\.1|localhost)\b/g,
    only: /(?<!\.test)\.(tsx?|jsx?)$/,
    scope: /^(apps\/web\/(app|components|lib|content)|packages\/(ui|reader|site|quran)\/src)\//,
    strict: true,
  },
  {
    name: "hover movement",
    re: /hover:(translate|scale|-translate)/g,
    only: script,
    scope: client,
  },
  {
    name: "inline link without its underline",
    re: /\bno-underline\b/g,
    only: script,
    scope: client,
  },
  {
    name: "translucent surface (bg-fill on a card or button)",
    re: /\b(glass-fill|bg-fill-\d)\b[^"']*\b(rounded-card)\b|\brounded-card\b[^"']*\bbg-fill-\d\b/g,
    only: script,
    scope: client,
  },
  { name: "raw point size in Swift", re: /\.font\(\.system\(size:\s*\d/g, only: /\.swift$/ },
  { name: "raw color in Swift", re: /Color\((red|\.sRGB|hue):/g, only: /\.swift$/ },
  // Compose takes a size as a number with a unit and a color as a packed number, so those are
  // the literals a screen could write past `WSTokens`.
  {
    name: "raw size in Kotlin",
    re: /(?<![\w.])\d+(\.\d+)?\.(dp|sp|em)\b/g,
    only: /^apps\/android\/.*\.kt$/,
    code: true,
  },
  {
    name: "raw color in Kotlin",
    re: /\bColor\((0x|red\s*=|\d)/g,
    only: /^apps\/android\/.*\.kt$/,
    code: true,
  },
  // Apps compose with Text, Stack, and Grid. Raw role and tone classes are for packages/ui only.
  {
    name: "raw type role in an app (use Text)",
    re: new RegExp(`\\btext-(${roles})\\b`, "g"),
    only: app,
  },
  {
    name: "raw ink tone in an app (use Text)",
    re: /\btext-(ink-[123]|accent|accent-ink|danger|success)\b/g,
    only: app,
  },
  // A default is never written: `regular` is every control's size and `bordered` every button's
  // variant, so a size or a variant written out is a decision, never a restatement.
  {
    name: "default written out (regular and bordered are the defaults)",
    re: /\b(size="regular"|variant="bordered")/g,
    only: app,
  },
  // The router's link comes from the LinkProvider at the root, once; a primitive with an address
  // inside the site renders it on its own.
  {
    name: "router link passed by hand (LinkProvider gives it; drop as={Link})",
    re: /\bas=\{Link\}/g,
    only: app,
    strict: true,
  },
  // A page column is the Shell primitive; a narrower group is `Stack width`.
  { name: "max-width in an app (use Shell or Stack width)", re: /\bmax-w-(?!full\b)/g, only: app },
  // Packages take their configuration from the app that calls them.
  {
    name: "process.env inside a package",
    re: /\bprocess\.env\b/g,
    only: /^packages\/(?!db\/supabase\/)[^/]+\/src\/.*\.tsx?$/,
    code: true,
    strict: true,
  },
  // Imports in the web app run one way: routes import components, lib and content, never the
  // reverse, so a part a route keeps to itself never becomes another's dependency by accident.
  // A test may import what it checks, wherever that lives; nothing ships from it.
  {
    name: "import from app/ outside it (move the shared part to components or lib)",
    re: /\b(?:from|import)\s*\(?\s*["'](?:(?:\.\.\/)+|@\/)app\//g,
    only: /(?<!\.test)\.(tsx?|jsx?|mjs)$/,
    scope: /^apps\/web\/(components|lib|content)\//,
    code: true,
    strict: true,
  },
  // Roles are ranked by `atLeast` and `has_role`, never compared as strings.
  {
    name: "role compared as a string (use atLeast)",
    re: /\brole\s*[!=]==?\s*["'](member|contributor|developer|admin)["']/g,
    only: script,
    strict: true,
  },
  // Voice rules. `tokens-allow` excuses a platform-only visual value, never the words on a line,
  // and never a rule marked strict, which is about what the code does rather than how it looks.
  { name: "em or en dash", re: /[\u2014\u2013]/g, only: lintable, voice: true },
  {
    name: "exclamation mark in copy",
    re: />[^<{}]*![^<]*</g,
    only: /\.(tsx|jsx)$/,
    voice: true,
  },
  // The words the app shows are Swift string literals, and the site's shared words are the copy
  // modules' (AGENTS.md, copy on more than one surface lives in one module).
  {
    name: "exclamation mark in a Swift string",
    test: (line) => literals(line, ['"']).some(exclaims),
    only: /^apps\/ios\/WikiSubmission\/.*\.swift$/,
    code: true,
    voice: true,
  },
  // The words the Android app shows are its string resources.
  {
    name: "exclamation mark in an Android string",
    test: (line) => exclaims(line.replace(/<[^>]*>/g, " ").trim()),
    only: /^apps\/android\/.*\/res\/values[^/]*\/strings\.xml$/,
    voice: true,
  },
  {
    name: "exclamation mark in a copy module",
    test: (line) => literals(line, ['"', "'", "`"]).some(exclaims),
    only: /^(apps\/web\/content\/[^/]+|packages\/ui\/src\/copy|packages\/site\/src\/index)\.ts$/,
    code: true,
    voice: true,
  },
];

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
  cwd: repo,
  encoding: "utf8",
})
  .split("\n")
  .filter(
    (f) =>
      f &&
      lintable.test(f) &&
      !skipped.test(f) &&
      !generated.test(f) &&
      !self.test(f) &&
      existsSync(join(repo, f)),
  );

for (const rel of files) {
  const lines = readFileSync(join(repo, rel), "utf8").split("\n");
  for (const rule of rules) {
    if (!rule.only.test(rel) || (rule.scope && !rule.scope.test(rel))) continue;
    lines.forEach((line, i) => {
      if (!rule.voice && !rule.strict && /tokens-allow/.test(line)) return;
      if (rule.code && /^\s*(\*|\/\/)/.test(line)) return;
      if (rule.test ? rule.test(line) : rule.re.test(line))
        findings.push(`${rel}:${i + 1}  ${rule.name}: ${line.trim().slice(0, 100)}`);
      if (rule.re) rule.re.lastIndex = 0;
    });
  }
}

if (findings.length) {
  console.error(`lint-design: ${findings.length} finding(s)\n${findings.join("\n")}`);
  console.error(
    "\nEvery visual value belongs in packages/tokens/tokens.json. Add `tokens-allow` on a line only for a platform-only need, with a reason.",
  );
  process.exit(1);
}
console.log(`lint-design: ${files.length} files clean`);
