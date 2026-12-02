// Sessions for the smoke suite's signed-in probes (scripts/smoke.sh), on the local stack alone.
// An account is made with the Auth admin API and signed in through a generated magic link, which
// needs no email; the cookies are written by @supabase/ssr itself, as the site's own clients
// write them. Reads SMOKE_SUPABASE_URL, SMOKE_ANON_KEY, SMOKE_SERVICE_ROLE_KEY and, to sign an
// expired token, SMOKE_JWT_SECRET. Refuses any address but this machine's.
//
//   session <email>       makes the account and prints its id, access token and Cookie header
//   expire <cookie>       the same Cookie header with an access token that ran out an hour ago
//   renewed <cookie>      reads a response's headers on stdin; fails unless they set a new,
//                         unexpired session in place of the one the Cookie header held
import { createHmac } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
const {
  combineChunks,
  createChunks,
  createServerClient,
  parseCookieHeader,
  stringFromBase64URL,
  stringToBase64URL,
} = require("@supabase/ssr");

const {
  SMOKE_SUPABASE_URL: url = "",
  SMOKE_ANON_KEY: anon = "",
  SMOKE_SERVICE_ROLE_KEY: service = "",
  SMOKE_JWT_SECRET: secret,
} = process.env;

const fail = (message) => {
  console.error(`smoke-session: ${message}`);
  process.exit(1);
};

const { protocol, hostname } = URL.canParse(url) ? new URL(url) : {};
if (protocol !== "http:" || !["127.0.0.1", "localhost"].includes(hostname ?? ""))
  fail(
    `refusing ${url || "an empty Supabase URL"}: the signed-in probes run on the local stack only`,
  );

/** The cookie the session lives in, as @supabase/ssr names it from the project's address. */
const KEY = `sb-${hostname.split(".")[0]}-auth-token`;
const PREFIX = "base64-";

const admin = async (path, body) => {
  const response = await fetch(`${url}/auth/v1/admin/${path}`, {
    method: "POST",
    headers: {
      apikey: service,
      authorization: `Bearer ${service}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok)
    fail(`admin ${path} answered ${response.status}: ${json.msg ?? json.message ?? ""}`);
  return json;
};

const jarOf = (header) => new Map(parseCookieHeader(header).map((c) => [c.name, c.value ?? ""]));
const headerOf = (jar) => [...jar].map(([name, value]) => `${name}=${value}`).join("; ");

async function readSession(jar) {
  const value = await combineChunks(KEY, (name) => jar.get(name));
  if (!value?.startsWith(PREFIX)) return null;
  return JSON.parse(stringFromBase64URL(value.slice(PREFIX.length)));
}

function writeSession(jar, session) {
  for (const name of [...jar.keys()])
    if (name === KEY || name.startsWith(`${KEY}.`)) jar.delete(name);
  const value = PREFIX + stringToBase64URL(JSON.stringify(session));
  for (const chunk of createChunks(KEY, value)) jar.set(chunk.name, chunk.value);
}

const claims = (token) =>
  JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString());

const [command, arg] = process.argv.slice(2);

if (command === "session") {
  if (!arg) fail("session takes an email");
  const user = await admin("users", { email: arg, email_confirm: true });
  const link = await admin("generate_link", { type: "magiclink", email: arg });
  const jar = new Map();
  const db = createServerClient(url, anon, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => {
        for (const { name, value } of list) value ? jar.set(name, value) : jar.delete(name);
      },
    },
  });
  const { data, error } = await db.auth.verifyOtp({
    type: "magiclink",
    token_hash: link.hashed_token,
  });
  if (error || !data.session)
    fail(`the magic link did not sign in: ${error?.message ?? "no session"}`);
  if (!(await readSession(jar))) fail("@supabase/ssr wrote no session cookie");
  console.log(user.id);
  console.log(data.session.access_token);
  console.log(headerOf(jar));
} else if (command === "expire") {
  if (!arg || !secret) fail("expire takes a Cookie header, and SMOKE_JWT_SECRET");
  const jar = jarOf(arg);
  const session = await readSession(jar);
  if (!session) fail("no session in the Cookie header");
  const now = Math.floor(Date.now() / 1000);
  const payload = { ...claims(session.access_token), iat: now - 7200, exp: now - 3600 };
  const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${part({ alg: "HS256", typ: "JWT" })}.${part(payload)}`;
  const signature = createHmac("sha256", secret).update(unsigned).digest("base64url");
  writeSession(jar, {
    ...session,
    access_token: `${unsigned}.${signature}`,
    expires_at: payload.exp,
    expires_in: 0,
  });
  console.log(headerOf(jar));
} else if (command === "renewed") {
  if (!arg) fail("renewed takes the Cookie header the request sent");
  const jar = jarOf(arg);
  const before = await readSession(jar);
  let headers = "";
  for await (const chunk of process.stdin) headers += chunk;
  const set = headers
    .split(/\r?\n/)
    .filter((line) => /^set-cookie:/i.test(line))
    .map((line) => line.replace(/^set-cookie:\s*/i, "").split(";")[0] ?? "")
    .map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)])
    .filter(([name]) => name === KEY || name.startsWith(`${KEY}.`));
  if (!set.length) fail("the response set no session cookie");
  for (const [name, value] of set) value ? jar.set(name, value) : jar.delete(name);
  const after = await readSession(jar);
  if (!after) fail("the response cleared the session");
  if (after.access_token === before?.access_token) fail("the response kept the expired token");
  if (claims(after.access_token).exp <= Math.floor(Date.now() / 1000))
    fail("the new token has expired");
} else {
  fail("usage: smoke-session.mjs session <email> | expire <cookie> | renewed <cookie>");
}
