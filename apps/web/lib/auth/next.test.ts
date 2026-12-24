import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { site } from "@ws/site";
import { isSignInReason, safeNext, signInHref, WELCOME_PATH, welcomeHref } from "./next.ts";

describe("safeNext", () => {
  test("a path on this site passes whole", () => {
    assert.equal(safeNext("/quran/2?t=french#v4"), "/quran/2?t=french#v4");
    assert.equal(safeNext("/dashboard/people"), "/dashboard/people");
    assert.equal(safeNext("/authors"), "/authors");
  });

  test("anything that leaves the site falls back", () => {
    for (const value of [
      "//evil.example",
      "/\\evil.example",
      "/\tevil",
      "https://evil.example",
      "evil",
      "",
      null,
      undefined,
    ])
      assert.equal(safeNext(value), site.dashboard, String(value));
  });

  test("dot segments that fold into another host fall back", () => {
    for (const value of [
      "/.//evil.example",
      "/..//evil.example",
      "/%2e//evil.example",
      "/%2E%2e//evil.example",
      "/a/..//evil.example",
      "/.///evil.example",
      "/.//evil.example/quran?t=x#v4",
      "/.//",
      "/.//next.invalid",
      "/..//next.invalid/quran",
    ])
      assert.equal(safeNext(value), site.dashboard, value);
  });

  test("dot segments that stay on the site pass, folded", () => {
    assert.equal(safeNext("/quran/./2"), "/quran/2");
    assert.equal(safeNext("/library/../quran/2?t=french"), "/quran/2?t=french");
  });

  test("the pages that redirect on to next are never next", () => {
    for (const value of [
      site.signIn,
      `${site.signIn}/`,
      `${site.signIn}?next=/dashboard`,
      "/%73ignin",
      "/auth",
      "/auth/callback?code=x",
      "/auth/signout",
    ])
      assert.equal(safeNext(value), site.dashboard, value);
  });

  test("the fallback is the caller's", () => {
    assert.equal(safeNext(null, "/quran"), "/quran");
  });
});

describe("welcomeHref", () => {
  test("carries next, and a step where one is named", () => {
    assert.equal(welcomeHref("/quran/2?t=x"), `${WELCOME_PATH}?next=%2Fquran%2F2%3Ft%3Dx`);
    assert.equal(welcomeHref("/", "community"), `${WELCOME_PATH}?step=community&next=%2F`);
  });

  test("is never a destination itself, so it cannot loop", () => {
    assert.equal(safeNext(welcomeHref("/music")), site.dashboard);
  });
});

describe("signInHref", () => {
  test("names where to come back to, and why where there is a reason", () => {
    assert.equal(signInHref("/communities/tucson"), `${site.signIn}?next=%2Fcommunities%2Ftucson`);
    assert.equal(
      signInHref("/communities/tucson", "suggest"),
      `${site.signIn}?next=%2Fcommunities%2Ftucson&for=suggest`,
    );
  });

  test("a reason is one of the closed set, never words from the address", () => {
    assert.equal(isSignInReason("manage"), true);
    assert.equal(isSignInReason("Sign in to win"), false);
    assert.equal(isSignInReason(undefined), false);
  });
});
