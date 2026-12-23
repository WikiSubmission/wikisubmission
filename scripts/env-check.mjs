// Reports what the repository .env holds and whether it works. A value exported in the shell wins
// over the file, as it does for every other tool (scripts/with-env.mjs). Never prints a value.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const checkProduction = args.length === 1 && args[0] === "--production";
if (args.length && !checkProduction) {
  console.error("Usage: pnpm env:check [--production]");
  process.exit(2);
}

const file = new URL("../.env", import.meta.url);
if (!existsSync(file)) {
  console.log("No .env at the repository root. Copy .env.example to .env and fill it in.");
  process.exit(1);
}
process.loadEnvFile(file);
const env = process.env;
const repo = fileURLToPath(new URL("..", import.meta.url));
const has = (k) => Boolean(env[k]);
const mark = (ok) => (ok ? "ok  " : "..  ");
// A failure is quoted in part, so anything shaped like a credential is cut out of it first.
const redact = (s) =>
  String(s)
    .replace(/:\/\/[^\s@]*@/g, "://***@")
    .replace(/password=\S+/gi, "password=***");
const rows = [];
const probe = async (label, fn) => {
  try {
    rows.push([await fn(), label]);
  } catch (e) {
    rows.push([
      false,
      `${label} (${redact(e.message ?? e)
        .split("\n")[0]
        .slice(0, 200)})`,
    ]);
  }
};
// A read the site itself makes. The API's root is not asked: production's PostgREST refuses it to
// the anon key even when every table read works.
const apiOk = async (url, key) => {
  const r = await fetch(
    `${url.replace(/\/$/, "")}/rest/v1/quran_chapters?select=chapter_number&limit=1`,
    { headers: { apikey: key, authorization: `Bearer ${key}` } },
  );
  return r.ok;
};
// The date a JWT stops working, from its payload; null when it is not one.
const expiry = (jwt) => {
  try {
    const { exp } = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString());
    return typeof exp === "number" ? new Date(exp * 1000) : null;
  } catch {
    return null;
  }
};

console.log("Local");
rows.push([
  has("NEXT_PUBLIC_SUPABASE_URL") && has("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  "web variables set",
]);
if (has("NEXT_PUBLIC_SUPABASE_URL") && has("NEXT_PUBLIC_SUPABASE_ANON_KEY"))
  await probe("local Supabase answers (pnpm db start)", () =>
    apiOk(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  );
rows.push([has("OPENAI_API_KEY"), "OPENAI_API_KEY set (suggestions, library embeddings)"]);
rows.push([has("ELEVENLABS_API_KEY"), "ELEVENLABS_API_KEY set (the music studio)"]);
rows.push([has("ANTHROPIC_API_KEY"), "ANTHROPIC_API_KEY set (AI answers)"]);
rows.push([
  has("ANTHROPIC_ADMIN_KEY"),
  "ANTHROPIC_ADMIN_KEY set (what Claude costs, on the dashboard)",
]);
rows.push([has("GOOGLE_MAPS_API_KEY"), "GOOGLE_MAPS_API_KEY set (placing a community or a city)"]);
rows.push([has("REVALIDATE_SECRET"), "REVALIDATE_SECRET set (cache refresh)"]);
// Blank is the usual case: without it the Apple Pay route answers 503 and charges nothing.
rows.push([
  has("STRIPE_SECRET_KEY"),
  "STRIPE_SECRET_KEY set (the app's Apple Pay contribution; blank unless you work on it)",
]);
rows.push([
  has("GOOGLE_DRIVE_API_KEY") && has("TRANSPARENCY_FOLDER_ID") && has("STATEMENTS_FOLDER_ID"),
  "GOOGLE_DRIVE_API_KEY, TRANSPARENCY_FOLDER_ID and STATEMENTS_FOLDER_ID set (transparency)",
]);
// Set or blank only, never probed. Blank is fine: reading needs no account.
for (const k of [
  "AUTH_APPLE_CLIENT_ID",
  "AUTH_APPLE_SECRET",
  "AUTH_GOOGLE_CLIENT_ID",
  "AUTH_GOOGLE_SECRET",
])
  rows.push([has(k), `${k} set (sign in)`]);
// Apple's client secret lapses after six months and sign-in with Apple stops on that day, here and
// on the Auth service that was given the same secret.
if (has("AUTH_APPLE_SECRET")) {
  const exp = expiry(env.AUTH_APPLE_SECRET);
  const days = exp ? Math.floor((exp.getTime() - Date.now()) / 86_400_000) : -1;
  rows.push([
    days > 30,
    exp
      ? `AUTH_APPLE_SECRET good until ${exp.toISOString().slice(0, 10)}${days > 30 ? "" : ": make a new one with pnpm auth:apple-secret"}`
      : "AUTH_APPLE_SECRET is not a JWT: make one with pnpm auth:apple-secret",
  ]);
}
rows.push([
  has("AI_ALLOWED_ORIGINS"),
  "AI_ALLOWED_ORIGINS set (browser origins the ai function answers)",
]);
rows.push([
  has("WEB_PUSH_PUBLIC_KEY") &&
    has("WEB_PUSH_PRIVATE_KEY") &&
    env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY === env.WEB_PUSH_PUBLIC_KEY,
  "WEB_PUSH keys set, the public one also as NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY (browser notifications)",
]);
rows.push([
  ["APNS_TEAM_ID", "APNS_KEY_ID", "APNS_PRIVATE_KEY", "APNS_BUNDLE_ID"].every(has),
  "APNS_TEAM_ID, APNS_KEY_ID, APNS_PRIVATE_KEY and APNS_BUNDLE_ID set (iPhone notifications)",
]);
rows.push([
  ["FCM_PROJECT_ID", "FCM_CLIENT_EMAIL", "FCM_PRIVATE_KEY"].every(has),
  "FCM_PROJECT_ID, FCM_CLIENT_EMAIL and FCM_PRIVATE_KEY set (Android notifications)",
]);
for (const [ok, label] of rows.splice(0)) console.log(`  ${mark(ok)}${label}`);

if (!checkProduction) process.exit(0);

// Two levels: reading production (pnpm dev:prod) needs only its public address and anon key;
// copying its content and operating it need the database URL, which most of the team never holds.
console.log("Production");
const reads = has("PROD_SUPABASE_URL") && has("PROD_SUPABASE_ANON_KEY");
rows.push([reads, "PROD_SUPABASE_URL and PROD_SUPABASE_ANON_KEY set (pnpm dev:prod)"]);
if (reads)
  await probe("production API answers with the anon key", () =>
    apiOk(env.PROD_SUPABASE_URL, env.PROD_SUPABASE_ANON_KEY),
  );
// The site itself must answer at PROD_WEB_URL. A redirect there means an old address: pnpm db
// prod:revalidate would post to it and refresh nothing, and the iOS build would name it.
if (has("PROD_WEB_URL"))
  await probe("PROD_WEB_URL answers /health without a redirect", async () => {
    const r = await fetch(`${env.PROD_WEB_URL.replace(/\/$/, "")}/health`, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    if (r.status >= 300 && r.status < 400)
      throw new Error(`${r.status} to ${r.headers.get("location") ?? "no location"}`);
    if (!r.ok) throw new Error(`answered ${r.status}`);
    return true;
  });
else rows.push([false, "PROD_WEB_URL set (pnpm db prod:revalidate, the iOS build's site)"]);
rows.push([
  has("PROD_DATABASE_URL"),
  "PROD_DATABASE_URL set (pnpm db sync and the prod: scripts; blank unless you operate production)",
]);
if (has("PROD_DATABASE_URL")) {
  const psql = !spawnSync("psql", ["--version"], { stdio: "ignore" }).error;
  rows.push([psql, "psql on PATH (pnpm db sync and the prod: scripts)"]);
  // Through the database scripts' own helper (packages/db/scripts/lib.sh), so the address is
  // cleaned and TLS required exactly as `pnpm db sync` does it, and the address never reaches
  // this process's arguments or output.
  if (psql)
    await probe("production database accepts a connection over TLS", () => {
      const r = spawnSync(
        "sh",
        [
          "-c",
          `. packages/db/scripts/lib.sh && prod_tunnel && url=$(prod_url) && psql "$url" -X -Atc "select count(*) from pg_tables where schemaname = 'public'"`,
          "packages/db/scripts/env-check",
        ],
        { cwd: repo, env: { ...env, PGCONNECT_TIMEOUT: "10" }, encoding: "utf8", timeout: 60_000 },
      );
      if (r.status !== 0) throw new Error(r.stderr.trim() || "no answer in 60 seconds");
      rows.push([
        true,
        `production has ${r.stdout.trim()} public tables (0 means the schema replay has not run)`,
      ]);
      return true;
    });
}
for (const [ok, label] of rows.splice(0)) console.log(`  ${mark(ok)}${label}`);
