// The Node this runs on against the one the repository is built and deployed with (`.nvmrc`), said
// before the checks rather than discovered in them: a result on another Node is not the release's.
// CI fails on a mismatch; a machine is warned, since its checks still give useful feedback.
import { readFileSync } from "node:fs";

const wanted = readFileSync(new URL("../.nvmrc", import.meta.url), "utf8")
  .trim()
  .replace(/^v/, "");
const running = process.versions.node;
if (running.split(".")[0] !== wanted.split(".")[0]) {
  const message = `Node ${running} is running; the repository uses Node ${wanted} (.nvmrc).`;
  if (process.env.CI) {
    console.error(`check-node: ${message}`);
    process.exit(1);
  }
  console.warn(
    `check-node: ${message} These results are not a release's; use \`nvm use\` for one.`,
  );
}
