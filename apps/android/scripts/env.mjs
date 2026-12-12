// Writes env.properties from the repository .env, so the app reads the same values as every other
// tool, as the iOS app's script does. The emulator uses the local stack and web app, reached at
// the emulator's own name for the machine it runs on. An operator selects production with
// `--production`, or for every run with `ANDROID_ENV=production` in the .env; `--local` overrides
// that for one run. Only public addresses and the anon key enter the build.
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
  console.error("usage: pnpm android env [--production | --local]");
  process.exit(2);
}
const env = process.env;
const chosen = env.ANDROID_ENV?.trim() || "local";
if (!["local", "production"].includes(chosen)) {
  console.error(`android env: ANDROID_ENV is "${chosen}"; it is local or production`);
  process.exit(2);
}
const production =
  flags[0] === "--production" || (flags[0] !== "--local" && chosen === "production");

// An emulator's own loopback is the emulator; the machine it runs on answers at 10.0.2.2.
const HOST = "10.0.2.2";
const fromEmulator = (address) => {
  if (!address) return address;
  const url = new URL(address);
  if (["127.0.0.1", "localhost"].includes(url.hostname)) url.hostname = HOST;
  return url.toString().replace(/\/$/, "");
};
const values = production
  ? {
      WS_SUPABASE_URL: env.PROD_SUPABASE_URL,
      WS_SUPABASE_ANON_KEY: env.PROD_SUPABASE_ANON_KEY,
      WS_SITE_URL: env.PROD_WEB_URL,
      WS_AI_URL: env.PROD_AI_URL,
    }
  : {
      WS_SUPABASE_URL: fromEmulator(env.NEXT_PUBLIC_SUPABASE_URL),
      WS_SUPABASE_ANON_KEY: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      WS_SITE_URL: fromEmulator(env.ANDROID_DEV_WEB_URL || "http://127.0.0.1:3000"),
      WS_AI_URL: fromEmulator(env.NEXT_PUBLIC_AI_URL || "http://127.0.0.1:54330"),
    };

const missing = Object.entries(values).filter(([, v]) => !v);
if (missing.length) {
  console.error(`android env: the .env lacks a value for ${missing.map(([k]) => k).join(", ")}`);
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
  console.error(`android env: no build number: ${error.message}`);
  process.exit(1);
}

// Google's map takes a key of its own, restricted to the Android app; without one the city has no map.
const mapsKey = (production ? env.PROD_ANDROID_MAPS_KEY : env.ANDROID_MAPS_KEY)?.trim() ?? "";
// Firebase, for notifications: the Android app's public identifiers in the Firebase project the
// notify worker sends through. Without them the app makes no device for notifications.
const fcm = {
  WS_FCM_PROJECT_ID: env.FCM_PROJECT_ID,
  WS_FCM_APP_ID: env.ANDROID_FCM_APP_ID,
  WS_FCM_API_KEY: env.ANDROID_FCM_API_KEY,
  WS_FCM_SENDER_ID: env.ANDROID_FCM_SENDER_ID,
};
const body = [
  ...Object.entries(values).map(([k, v]) => `${k}=${v}`),
  `WS_MAPS_KEY=${mapsKey}`,
  ...Object.entries(fcm).map(([k, v]) => `${k}=${v?.trim() ?? ""}`),
  `WS_BUILD_ENV=${production ? "production" : "development"}`,
  `WS_VERSION_CODE=${build}`,
].join("\n");
writeFileSync(
  new URL("../env.properties", import.meta.url),
  `# Written by scripts/env.mjs from the repository .env. Do not edit.\n${body}\n`,
);
console.log(
  `android env: ${production ? "production" : "development"} at ${values.WS_SUPABASE_URL}, build ${build}`,
);
