#!/usr/bin/env node
// A key for one narrow database role: a JWT naming it, signed with the stack's HS256 secret as the
// anon and service keys are, for a server that may act as that role and no other.
// The gateway still takes the anon key as apikey; this goes as the bearer (createWsClient's
// `bearer`), and PostgREST switches to the role it names.
//
//   pnpm secrets run node scripts/role-key.mjs guest_registrar
//   node scripts/role-key.mjs guest_registrar --local >> .env
//
// Production's key is signed with PROD_JWT_SECRET and written to a file only this user can read,
// never printed, for 1Password's `production` item; the local one is printed as a line for the
// root .env, since the local stack signs with the CLI's public default secret.
import crypto from "node:crypto";
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** The roles a key may name, each with the variable the app reads it from and 1Password's name. */
const ROLES = {
  guest_registrar: { env: "GUEST_REGISTRAR_KEY", vault: "PROD_GUEST_REGISTRAR_KEY" },
};
/** The Supabase CLI's own secret for every local stack (packages/db/supabase/config.toml sets none). */
const LOCAL_SECRET = "super-secret-jwt-token-with-at-least-32-characters-long";

export function roleKey(role, secret, now = Date.now()) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const iat = Math.floor(now / 1000);
  const data = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ role, iss: "supabase", iat, exp: iat + 10 * 365 * 24 * 3600 })}`;
  return `${data}.${crypto.createHmac("sha256", secret).update(data).digest("base64url")}`;
}

if (process.argv[1] === import.meta.filename) {
  const [role, flag] = process.argv.slice(2);
  const spec = ROLES[role];
  if (!spec) {
    console.error(`role-key: the role is one of ${Object.keys(ROLES).join(", ")}`);
    process.exit(64);
  }
  if (flag === "--local") {
    console.log(`${spec.env}=${roleKey(role, LOCAL_SECRET)}`);
  } else {
    // By name, as env.mjs reads 1Password's values: an operator's run, not a build's input.
    const name = "PROD_JWT_SECRET";
    const secret = process.env[name];
    if (!secret) {
      console.error(`role-key: ${name} is not set: run under pnpm secrets run`);
      process.exit(1);
    }
    const out = join(homedir(), "Secrets/wikisubmission/new-role-key.env");
    writeFileSync(out, `${spec.vault}=${roleKey(role, secret)}\n`, { mode: 0o600 });
    console.log(`role-key: ${spec.vault} written to ${out}; add it to 1Password's production item`);
  }
}
