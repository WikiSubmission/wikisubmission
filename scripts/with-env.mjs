// Runs a command with the repository .env in its environment: node scripts/with-env.mjs <cmd> [args]
// The file fills only what the host has not set, the same rule next.config.ts follows, so a value
// exported in the shell or by a CI runner wins. The command's exit code is this script's.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const file = new URL("../.env", import.meta.url);
if (existsSync(file)) process.loadEnvFile(file);

const [command, ...args] = process.argv.slice(2);
if (!command) {
  console.error("usage: node scripts/with-env.mjs <command> [args]");
  process.exit(2);
}
const result = spawnSync(command, args, { stdio: "inherit" });
if (result.error) {
  console.error(result.error.message);
  process.exit(127);
}
process.exit(result.status ?? 1);
