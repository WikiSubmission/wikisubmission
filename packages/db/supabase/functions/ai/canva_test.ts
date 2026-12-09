import { assertEquals, assertNotEquals, assertRejects, assertThrows } from "@std/assert";
import { canvaFailure } from "./artwork.ts";
import {
  type CanvaTokens,
  canvaAccess,
  canvaAuthorizeUrl,
  connectCanva,
  forgetCanvaAccess,
  readAuthorizeInput,
  readConnectInput,
  seal,
  unseal,
} from "./canva.ts";
import { AiError } from "./errors.ts";

const CALLBACK = "https://wikisubmission.org/api/canva/callback";
const CHALLENGE = "c".repeat(43);
const STATE = "s".repeat(43);
const VERIFIER = "v".repeat(86);

Deno.test("the kept tokens open with the secret that sealed them and with no other", async () => {
  const tokens = { access: "a-token", until: 1_800_000_000_000, refresh: "r-token" };
  const sealed = await seal(tokens, "the client secret");
  assertEquals(sealed.includes("a-token"), false);
  assertEquals(sealed.includes("r-token"), false);
  assertEquals(await unseal(sealed, "the client secret"), tokens);
  assertEquals(await unseal(sealed, "another secret"), null);
  assertEquals(await unseal("not a sealed row", "the client secret"), null);
  // A nonce of its own each time, so the same tokens never seal to the same text.
  assertNotEquals(await seal(tokens, "the client secret"), sealed);
});

Deno.test("the authorize address carries the app, the challenge, the state and the callback", () => {
  Deno.env.set("CANVA_CLIENT_ID", "OC-test");
  Deno.env.set("CANVA_CLIENT_SECRET", "secret");
  try {
    const url = new URL(
      canvaAuthorizeUrl({ redirect: CALLBACK, challenge: CHALLENGE, state: STATE }).url,
    );
    assertEquals(url.origin + url.pathname, "https://www.canva.com/api/oauth/authorize");
    assertEquals(Object.fromEntries(url.searchParams), {
      code_challenge: CHALLENGE,
      code_challenge_method: "S256",
      scope: "asset:write",
      response_type: "code",
      client_id: "OC-test",
      state: STATE,
      redirect_uri: CALLBACK,
    });
    assertEquals(url.toString().includes("secret"), false);
  } finally {
    Deno.env.delete("CANVA_CLIENT_ID");
    Deno.env.delete("CANVA_CLIENT_SECRET");
  }
});

Deno.test("an app with no id or secret is a config refusal, not a broken address", () => {
  Deno.env.delete("CANVA_CLIENT_ID");
  Deno.env.delete("CANVA_CLIENT_SECRET");
  const refusal = assertThrows(
    () => canvaAuthorizeUrl({ redirect: CALLBACK, challenge: CHALLENGE, state: STATE }),
    AiError,
  );
  assertEquals(refusal.kind, "config");
});

Deno.test("the sign-in's inputs are the site's callback and tokens within Canva's bounds", () => {
  const start = { redirect: CALLBACK, challenge: CHALLENGE, state: STATE };
  assertEquals(readAuthorizeInput(start), start);
  assertEquals(
    readAuthorizeInput({ ...start, redirect: "http://127.0.0.1:3000/api/canva/callback" }).redirect,
    "http://127.0.0.1:3000/api/canva/callback",
  );
  for (const redirect of [
    "https://wikisubmission.org/elsewhere",
    "https://wikisubmission.org/api/canva/callback?next=/x",
    "http://example.com/api/canva/callback",
    "javascript:alert(1)",
    7,
    undefined,
  ])
    assertThrows(() => readAuthorizeInput({ ...start, redirect }), AiError);
  assertThrows(() => readAuthorizeInput({ ...start, challenge: "short" }), AiError);
  assertThrows(
    () => readAuthorizeInput({ ...start, state: "has a space in it, and more" }),
    AiError,
  );
  assertThrows(() => readAuthorizeInput(null), AiError);

  const finish = { redirect: CALLBACK, code: "a-code", verifier: VERIFIER };
  assertEquals(readConnectInput(finish), finish);
  assertThrows(() => readConnectInput({ ...finish, code: "" }), AiError);
  assertThrows(() => readConnectInput({ ...finish, verifier: "short" }), AiError);
});

Deno.test("a Canva refusal says whose it is: the allowance, the connection, the prompt", () => {
  assertEquals(canvaFailure(402, '{"code":"credit_quota_exceeded"}').kind, "limit");
  assertEquals(canvaFailure(429, '{"code":"too_many_requests"}').kind, "limit");
  assertEquals(canvaFailure(401, '{"code":"revoked_access_token"}').kind, "config");
  assertEquals(canvaFailure(403, '{"code":"missing_scope"}').kind, "config");
  assertEquals(canvaFailure(502, "the job failed: unsafe_input").kind, "declined");
  assertEquals(canvaFailure(500, "internal_error").kind, "upstream");
});

const SECRET = "the client secret";

/**
 * Canva's token endpoint and the one row, in place of the network: a refresh token is good once,
 * as Canva's is, and every answer carries the next. `row` is what the database holds, sealed.
 */
function canva(start: CanvaTokens | null) {
  const real = globalThis.fetch;
  const state = { row: null as string | null, grants: [] as URLSearchParams[], good: "" };
  let issued = 1;
  const next = () => {
    issued += 1;
    state.good = `refresh-${issued}`;
    return Response.json({
      access_token: `access-${issued}`,
      refresh_token: state.good,
      token_type: "Bearer",
      expires_in: 14400,
    });
  };
  Deno.env.set("SUPABASE_URL", "http://127.0.0.1:9");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service");
  Deno.env.set("CANVA_CLIENT_ID", "OC-test");
  Deno.env.set("CANVA_CLIENT_SECRET", SECRET);
  forgetCanvaAccess();
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    if (req.url === "https://api.canva.com/rest/v1/oauth/token") {
      const body = new URLSearchParams(await req.text());
      state.grants.push(body);
      if (req.headers.get("authorization") !== `Basic ${btoa(`OC-test:${SECRET}`)}`)
        return Response.json({ code: "invalid_client", message: "no" }, { status: 401 });
      if (body.get("grant_type") === "authorization_code")
        return body.get("code") === "a-code" && body.get("code_verifier") === VERIFIER
          ? next()
          : Response.json({ code: "invalid_grant", message: "bad code" }, { status: 400 });
      if (body.get("refresh_token") !== state.good)
        return Response.json(
          { code: "invalid_grant", message: "Invalid refresh token" },
          { status: 400 },
        );
      return next();
    }
    if (req.url.includes("/rest/v1/canva_connection")) {
      if (req.method === "GET") {
        const one = req.headers.get("accept")?.includes("pgrst.object");
        if (!state.row)
          return one
            ? Response.json(
                { code: "PGRST116", details: "0 rows", message: "none" },
                { status: 406 },
              )
            : Response.json([]);
        return Response.json(one ? { sealed: state.row } : [{ sealed: state.row }]);
      }
      state.row = ((await req.json()) as { sealed: string }).sealed;
      return new Response(null, { status: req.method === "POST" ? 201 : 204 });
    }
    throw new Error(`unexpected request to ${req.url}`);
  }) as typeof fetch;
  const ready = start
    ? seal(start, SECRET).then((sealed) => {
        state.row = sealed;
        state.good = start.refresh;
      })
    : Promise.resolve();
  return {
    state,
    ready,
    kept: async () => (state.row ? await unseal(state.row, SECRET) : null),
    restore: () => {
      globalThis.fetch = real;
      forgetCanvaAccess();
      for (const name of ["CANVA_CLIENT_ID", "CANVA_CLIENT_SECRET"]) Deno.env.delete(name);
    },
  };
}

Deno.test("a lapsed token is refreshed once for every drawing waiting, and the next one is kept", async () => {
  const c = canva({ access: "access-1", until: Date.now() - 1000, refresh: "refresh-1" });
  await c.ready;
  try {
    assertEquals(await Promise.all([canvaAccess(), canvaAccess(), canvaAccess()]), [
      "access-2",
      "access-2",
      "access-2",
    ]);
    assertEquals(c.state.grants.length, 1);
    assertEquals(c.state.grants[0]?.get("grant_type"), "refresh_token");
    assertEquals(c.state.grants[0]?.get("refresh_token"), "refresh-1");
    // The spent refresh token is gone from the row; the one Canva answered with is there.
    assertEquals((await c.kept())?.refresh, "refresh-2");
    assertEquals((await c.kept())?.access, "access-2");
    // A token with hours left asks nobody.
    assertEquals(await canvaAccess(), "access-2");
    assertEquals(c.state.grants.length, 1);
  } finally {
    c.restore();
  }
});

Deno.test("a token another instance already refreshed is read from the row, not asked for again", async () => {
  const c = canva({ access: "access-9", until: Date.now() + 3_600_000, refresh: "refresh-9" });
  await c.ready;
  try {
    assertEquals(await canvaAccess(), "access-9");
    assertEquals(c.state.grants.length, 0);
  } finally {
    c.restore();
  }
});

Deno.test("no connection, or one Canva revoked, is a config refusal that says to connect", async () => {
  const none = canva(null);
  try {
    const refusal = await assertRejects(() => canvaAccess(), AiError);
    assertEquals(refusal.kind, "config");
    assertEquals(refusal.message.includes("/api/canva/connect"), true);
    assertEquals(none.state.grants.length, 0);
  } finally {
    none.restore();
  }
  const revoked = canva({ access: "access-1", until: Date.now() - 1000, refresh: "refresh-1" });
  await revoked.ready;
  revoked.state.good = "";
  try {
    const refusal = await assertRejects(() => canvaAccess(), AiError);
    assertEquals(refusal.kind, "config");
    assertEquals(refusal.message.includes("connect again"), true);
  } finally {
    revoked.restore();
  }
});

Deno.test("connecting trades the code and the verifier for tokens, keeps them sealed and uses them", async () => {
  const c = canva(null);
  try {
    assertEquals(
      await connectCanva({ redirect: CALLBACK, code: "a-code", verifier: VERIFIER }, "user-1"),
      { connected: true },
    );
    const sent = c.state.grants[0];
    assertEquals(sent?.get("grant_type"), "authorization_code");
    assertEquals(sent?.get("redirect_uri"), CALLBACK);
    assertEquals(c.state.row?.includes("access-2"), false);
    assertEquals((await c.kept())?.refresh, "refresh-2");
    assertEquals(await canvaAccess(), "access-2");
    // A code Canva refuses is the developer's to start again, and replaces nothing.
    const refusal = await assertRejects(
      () => connectCanva({ redirect: CALLBACK, code: "stale", verifier: VERIFIER }, "user-1"),
      AiError,
    );
    assertEquals(refusal.kind, "input");
    assertEquals((await c.kept())?.refresh, "refresh-2");
  } finally {
    c.restore();
  }
});
