#!/usr/bin/env node
// The one seam between this repository and the operations files, which live apart from it and
// are laid over a checkout by whoever runs production. A command that needs them is run through
// here, so it exists for everyone and says plainly why it does nothing without them.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const COMMANDS = {
  "dev:prod": "deployment/scripts/dev-prod.mjs",
  secrets: "deployment/scripts/secrets.mjs",
  "auth:apple-secret": "deployment/scripts/apple-secret.mjs",
  "restore:drill": "deployment/scripts/restore-drill.mjs",
  "release:export": "deployment/release/export.mjs",
};

const [name, ...rest] = process.argv.slice(2);
const script = COMMANDS[name];
if (!script) {
  console.error(`ops: the command is one of ${Object.keys(COMMANDS).join(", ")}`);
  process.exit(2);
}
const path = join(import.meta.dirname, "..", script);
if (!existsSync(path)) {
  console.error(
    `ops: ${name} needs the operations files, which are not part of this repository. Nothing was run.`,
  );
  process.exit(1);
}
const run = spawnSync(process.execPath, [path, ...rest], { stdio: "inherit" });
process.exit(run.status ?? 1);
