// pnpm db signin <role>   an address that signs a browser in to the local site as an account of
//                         that role, <role>@example.test, made if it is not there. For looking at
//                         the dashboard as each role without a passkey or a provider. Local only:
//                         it takes the key and the address from the running local stack.
import { execFileSync } from "node:child_process";

const ROLES = ["member", "contributor", "developer", "admin", "board"];
const role = process.argv[2];
const stop = (why) => {
  console.error(why);
  process.exit(1);
};
if (!ROLES.includes(role)) stop(`usage: pnpm db signin <${ROLES.join("|")}>`);

let status;
try {
  status = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }),
  );
} catch {
  stop("The local stack is not running. Start it with pnpm db start.");
}
const { API_URL: api, SERVICE_ROLE_KEY: key } = status;
if (!["127.0.0.1", "localhost"].includes(new URL(api).hostname))
  stop(`${api} is not the local stack.`);

const admin = (path, body) =>
  fetch(`${api}/auth/v1/admin/${path}`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const email = `${role}@example.test`;
const made = await admin("users", { email, email_confirm: true });
// 422 is an account made by an earlier run.
if (!made.ok && made.status !== 422) stop(`The account was not made: ${await made.text()}`);
execFileSync("sh", ["scripts/role.sh", email, role], { stdio: ["ignore", "ignore", "inherit"] });
const link = await admin("generate_link", { type: "magiclink", email });
if (!link.ok) stop(`The link was not made: ${await link.text()}`);
const { hashed_token: token } = await link.json();
const query = new URLSearchParams({ token_hash: token, type: "magiclink", next: "/dashboard" });
// The site as `pnpm dev` serves it.
console.log(`Open once, within the hour:\nhttp://localhost:3000/auth/callback?${query}`);
