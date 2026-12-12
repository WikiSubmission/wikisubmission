// Navigation and streamed data can name the destination even when the page itself failed.
import { readFileSync } from "node:fs";

const [, , file, target] = process.argv;
const html = readFileSync(file, "utf8").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? "";
const links = main.matchAll(/<a\b[^>]*?\shref="([^"]+)"/gi);
if (
  ![...links].some(([, href]) => (target.endsWith("/") ? href.startsWith(target) : href === target))
)
  process.exitCode = 1;
