import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "./route.ts";

const request = (body: string, contentType = "application/json") =>
  new Request("https://example.org/api/practices/prayer-times", {
    method: "POST",
    headers: { "content-type": contentType },
    body,
  });
const valid = { latitude: 0, longitude: 0, timeZone: "Etc/UTC", date: "2026-10-12", days: 2 };

test("the public endpoint returns bounded schedules with no personal cache", async () => {
  const response = await POST(request(JSON.stringify(valid)));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.equal(body.days.length, 2);
  assert.equal(body.days[0].date, valid.date);
});

test("invalid input, malformed JSON, wrong media type, and oversized bodies are refused", async () => {
  assert.equal((await POST(request(JSON.stringify({ ...valid, days: 1000 })))).status, 400);
  assert.equal((await POST(request("{"))).status, 400);
  assert.equal((await POST(request("{}", "text/plain"))).status, 415);
  assert.equal((await POST(request(" ".repeat(2049)))).status, 413);
});
