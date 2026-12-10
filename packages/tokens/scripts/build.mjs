// Writes generated/tokens.css, swift/Sources/WSTokens/Tokens.swift and
// kotlin/org/wikisubmission/tokens/Tokens.kt from tokens.json. All are committed, so nothing has to build before a typecheck, a test, or the dev server.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateCss, generateKotlin, generateSwift } from "./generate.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const t = JSON.parse(readFileSync(join(root, "tokens.json"), "utf8"));
mkdirSync(join(root, "generated"), { recursive: true });
writeFileSync(join(root, "generated/tokens.css"), generateCss(t));
writeFileSync(join(root, "swift/Sources/WSTokens/Tokens.swift"), generateSwift(t));
mkdirSync(join(root, "kotlin/org/wikisubmission/tokens"), { recursive: true });
writeFileSync(join(root, "kotlin/org/wikisubmission/tokens/Tokens.kt"), generateKotlin(t));
console.log("tokens: wrote the CSS, the Swift and the Kotlin from tokens.json");
