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

const run = (command, args, env = process.env) =>
  execFileSync(command, args, { cwd: here, stdio: "inherit", env });

const dir = mkdtempSync(join(tmpdir(), "ws-upload-"));
chmodSync(dir, 0o700);
const keystore = join(dir, "upload.jks");
try {
  writeFileSync(keystore, Buffer.from(process.env.ANDROID_KEYSTORE_BASE64, "base64"), {
    mode: 0o600,
  });
  run("node", ["scripts/env.mjs", "--production"]);
  // No configuration cache, so the key's password is never stored with it.
  run("./gradlew", ["--quiet", "--no-configuration-cache", "bundleRelease"], {
    ...process.env,
    ANDROID_KEYSTORE_FILE: keystore,
  });
} finally {
  rmSync(dir, { recursive: true, force: true });
  run("node", ["scripts/env.mjs"]);
}
const bundle = join(here, "app/build/outputs/bundle/release/app-release.aab");
if (!existsSync(bundle)) {
  console.error("android bundle: the build finished without a bundle");
  process.exit(1);
}
console.log(`android bundle: ${bundle}`);
