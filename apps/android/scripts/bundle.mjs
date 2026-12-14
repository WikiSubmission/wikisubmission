// The release Play takes: an app bundle against production's addresses, signed with the upload
// key. Run under `pnpm secrets run`, which gives ANDROID_KEYSTORE_BASE64 (the key file, encoded),
// ANDROID_KEYSTORE_PASSWORD and ANDROID_KEY_ALIAS. The key is written to a folder only this user
// can read, for the one build, and removed after; the env is written again at the end as
// `pnpm android env` writes it, so the next debug build reads what it read before.
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const here = new URL("..", import.meta.url).pathname;
const missing = [
  "ANDROID_KEYSTORE_BASE64",
  "ANDROID_KEYSTORE_PASSWORD",
  "ANDROID_KEY_ALIAS",
].filter((name) => !process.env[name]?.trim());
if (missing.length) {
  console.error(
    `android bundle: ${missing.join(", ")} not set. Run it as \`pnpm secrets run pnpm android bundle\`.`,
  );
  process.exit(1);
}

// Gradle needs a Java; a shell without JAVA_HOME takes the one Android Studio carries.
const studioJava = "/Applications/Android Studio.app/Contents/jbr/Contents/Home";
if (!process.env.JAVA_HOME && existsSync(studioJava)) process.env.JAVA_HOME = studioJava;
// And the SDK where Android Studio puts it, when neither the shell nor local.properties names one.
const sdk = join(homedir(), "Library/Android/sdk");
if (!process.env.ANDROID_HOME && existsSync(sdk)) process.env.ANDROID_HOME = sdk;

/**
 * What each step is handed of the environment, and nothing else: `pnpm secrets run` holds every
 * production secret, and a build tool, a plugin or a log has no use for the database's or the
 * payment provider's keys. The toolchain's own variables go to both steps; `env.mjs` takes the
 * public addresses it writes into the app; Gradle takes the signing three, the key as a file, never
 * its encoded copy.
 */
const TOOLCHAIN = [
  "PATH",
  "HOME",
  "USER",
  "LOGNAME",
  "SHELL",
  "TMPDIR",
  "LANG",
  "LC_ALL",
  "LC_CTYPE",
  "TERM",
  "JAVA_HOME",
  "ANDROID_HOME",
  "ANDROID_SDK_ROOT",
  "GRADLE_USER_HOME",
  "GRADLE_OPTS",
  "JAVA_OPTS",
  "XDG_CACHE_HOME",
  "XDG_CONFIG_HOME",
];
const ADDRESSES = [
  "ANDROID_ENV",
  "PROD_SUPABASE_URL",
  "PROD_SUPABASE_ANON_KEY",
  "PROD_WEB_URL",
  "PROD_AI_URL",
  "PROD_ANDROID_MAPS_KEY",
  "ANDROID_MAPS_KEY",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_AI_URL",
  "ANDROID_DEV_WEB_URL",
  "FCM_PROJECT_ID",
  "ANDROID_FCM_APP_ID",
  "ANDROID_FCM_API_KEY",
  "ANDROID_FCM_SENDER_ID",
];
const SIGNING = ["ANDROID_KEYSTORE_PASSWORD", "ANDROID_KEY_ALIAS"];
const scoped = (names, extra = {}) => ({
  ...Object.fromEntries(
    names.flatMap((n) => (process.env[n] === undefined ? [] : [[n, process.env[n]]])),
  ),
  ...extra,
});

const run = (command, args, env) =>
  execFileSync(command, args, { cwd: here, stdio: "inherit", env });

const dir = mkdtempSync(join(tmpdir(), "ws-upload-"));
chmodSync(dir, 0o700);
const keystore = join(dir, "upload.jks");
try {
  writeFileSync(keystore, Buffer.from(process.env.ANDROID_KEYSTORE_BASE64, "base64"), {
    mode: 0o600,
  });
  run("node", ["scripts/env.mjs", "--production"], scoped([...TOOLCHAIN, ...ADDRESSES]));
  // No configuration cache, so the key's password is never stored with it.
  run(
    "./gradlew",
    ["--quiet", "--no-configuration-cache", "bundleRelease"],
    scoped([...TOOLCHAIN, ...SIGNING], { ANDROID_KEYSTORE_FILE: keystore }),
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
  run("node", ["scripts/env.mjs"], scoped([...TOOLCHAIN, ...ADDRESSES]));
}
const bundle = join(here, "app/build/outputs/bundle/release/app-release.aab");
if (!existsSync(bundle)) {
  console.error("android bundle: the build finished without a bundle");
  process.exit(1);
}
console.log(`android bundle: ${bundle}`);
