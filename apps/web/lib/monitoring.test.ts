import assert from "node:assert/strict";
import { test } from "node:test";
import type { ErrorEvent } from "@sentry/nextjs";
import { reportedPath, scrub, sentryOptions } from "./monitoring.ts";

const SHARE = "0193a4b2-7c1d-7e2f-8a3b-4c5d6e7f8a9b";

test("an id, an email address and a token are taken out of what a report says", () => {
  assert.equal(
    scrub(
      `no conversation ${SHARE} for reader@example.org, key eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9`,
    ),
    "no conversation <id> for <email>, key <token>",
  );
  assert.equal(scrub("Sura 2, verse 255 not found"), "Sura 2, verse 255 not found");
});

test("an address keeps its path alone, a shared chat's as its route", () => {
  assert.equal(
    reportedPath(`https://wikisubmission.org/chat/${SHARE}?from=app#end`),
    "/chat/:share",
  );
  assert.equal(reportedPath("/quran/2?q=mercy"), "/quran/2");
  assert.equal(reportedPath(`/dashboard/members/${SHARE}`), "/dashboard/members/<id>");
});

test("a serialized event carries no share, email, token or extra", () => {
  const event = {
    message: `share ${SHARE} failed`,
    transaction: `/chat/${SHARE}`,
    request: { url: `https://wikisubmission.org/chat/${SHARE}?q=x`, method: "GET", data: "body" },
    user: { email: "reader@example.org" },
    extra: { question: "a private question" },
    exception: { values: [{ type: "Error", value: `reader@example.org asked ${SHARE}` }] },
    breadcrumbs: [
      { category: "navigation", data: { from: "/", to: `/chat/${SHARE}` } },
      { category: "fetch", message: `GET /rest/v1/x?id=eq.${SHARE}`, data: { url: "/a?b=c" } },
      { category: "console", message: "a log line" },
    ],
  } as unknown as ErrorEvent;
  const sent = JSON.stringify(sentryOptions().beforeSend(event));
  for (const kept of [SHARE, "reader@example.org", "private question", "?q=", "a log line", "body"])
    assert.ok(!sent.includes(kept), `${kept} was sent`);
  assert.ok(sent.includes("/chat/:share"));
});
