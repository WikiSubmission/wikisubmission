// Fails when a generated file no longer matches tokens.json. The design and voice rules live in
// scripts/lint-design.mjs at the repository root.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { generateCss, generateKotlin, generateSwift } from "./generate.mjs";

const pkg = resolve(join(import.meta.dirname, ".."));
const t = JSON.parse(readFileSync(join(pkg, "tokens.json"), "utf8"));
const stale = [
  ["generated/tokens.css", generateCss(t)],
  ["swift/Sources/WSTokens/Tokens.swift", generateSwift(t)],
  ["kotlin/org/wikisubmission/tokens/Tokens.kt", generateKotlin(t)],
].filter(([rel, expected]) => {
  const p = join(pkg, rel);
  return !existsSync(p) || readFileSync(p, "utf8") !== expected;
});

if (stale.length) {
  for (const [rel] of stale) console.error(`packages/tokens/${rel} is stale`);
  console.error("Run `pnpm tokens build` and commit the result.");
  process.exit(1);
}
console.log("tokens: generated files match tokens.json");
