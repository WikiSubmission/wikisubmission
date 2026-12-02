// Writes Config/Env.xcconfig from the repository .env, so the app reads the same values as every
// other tool. The simulator uses the local stack and web app. An operator selects production with
// `--production`, or for every run (`pnpm ios open` included) with `IOS_ENV=production` in the
// .env; `--local` overrides that for one run. Only public addresses and the anon key enter the build. In the private operator
// checkout, the commit count on HEAD keeps each archive's build number above the last one's.
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";

const root = new URL("../../../", import.meta.url);
for (const name of [".env", ".env.example"]) {
  const file = new URL(name, root);
  if (existsSync(file)) {
    process.loadEnvFile(file);
    break;
  }
}

const flags = process.argv.slice(2);
if (flags.length && (flags.length !== 1 || !["--production", "--local"].includes(flags[0]))) {
  console.error("usage: pnpm ios env [--production | --local]");
  process.exit(2);
}
const env = process.env;
const chosen = env.IOS_ENV?.trim() || "local";
if (!["local", "production"].includes(chosen)) {
  console.error(`ios env: IOS_ENV is "${chosen}"; it is local or production`);
  process.exit(2);
}
const production =
  flags[0] === "--production" || (flags[0] !== "--local" && chosen === "production");
const values = production
  ? {
      WS_SUPABASE_URL: env.PROD_SUPABASE_URL,
      WS_SUPABASE_ANON_KEY: env.PROD_SUPABASE_ANON_KEY,
      WS_AI_URL: env.PROD_AI_URL,
      WS_SITE_URL: env.PROD_WEB_URL,
    }
  : {
      WS_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL,
      WS_SUPABASE_ANON_KEY: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      WS_AI_URL: env.NEXT_PUBLIC_AI_URL || "http://127.0.0.1:54330",
      WS_SITE_URL: env.IOS_DEV_WEB_URL || "http://127.0.0.1:3000",
    };

const missing = Object.entries(values).filter(([, v]) => !v);
if (missing.length) {
  console.error(`ios env: the .env lacks a value for ${missing.map(([k]) => k).join(", ")}`);
  process.exit(1);
}

const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
let build;
try {
  if (git("rev-parse", "--is-shallow-repository") === "true") {
    throw new Error("the clone is shallow, so the commit count is too low");
  }
  build = git("rev-list", "--count", "HEAD");
} catch (error) {
  console.error(`ios env: no build number: ${error.message}`);
  process.exit(1);
}

// An xcconfig reads `//` as a comment, so a URL's slashes are split by an empty substitution.
const xcconfig = (v) => v.replaceAll("//", "/$()/");
const body = [
  ...Object.entries(values).map(([k, v]) => `${k} = ${xcconfig(v)}`),
  `WS_BUILD_ENV = ${production ? "production" : "development"}`,
  `CURRENT_PROJECT_VERSION = ${build}`,
].join("\n");
writeFileSync(
  new URL("../Config/Env.xcconfig", import.meta.url),
  `// Written by scripts/env.mjs from the repository .env. Do not edit.\n${body}\n`,
);
console.log(
  `ios env: ${production ? "production" : "development"} at ${values.WS_SUPABASE_URL}, build ${build}`,
);
