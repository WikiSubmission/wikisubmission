import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { reportOnlyPolicy, sentryReportUri } from "./browser-policy.ts";

const SCRIPTS = "script-src 'self' 'unsafe-inline'; script-src-attr 'none'";
const production = {
  supabaseUrl: "https://api.example.org",
  aiUrl: "https://ai.example.org/v1",
  sentryDsn: "https://abc123@o1.ingest.example.io/42",
  scripts: SCRIPTS,
  development: false,
};
const directive = (policy: string, name: string) =>
  policy.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";

describe("reportOnlyPolicy", () => {
  test("everything falls back to the site itself, and scripts match the enforced policy", () => {
    const policy = reportOnlyPolicy(production);
    assert.ok(policy.startsWith("default-src 'self'; "));
    assert.ok(policy.includes(SCRIPTS));
    assert.equal(directive(policy, "object-src"), "object-src 'none'");
  });

  test("the gateway serves the API, its socket, pictures and recordings by origin alone", () => {
    const policy = reportOnlyPolicy(production);
    const connect = directive(policy, "connect-src").split(" ");
    assert.ok(connect.includes("https://api.example.org"));
    assert.ok(connect.includes("wss://api.example.org"));
    assert.ok(connect.includes("https://ai.example.org"));
    assert.ok(!policy.includes("/v1"));
    assert.ok(directive(policy, "img-src").includes("https://api.example.org"));
    assert.ok(directive(policy, "media-src").includes("https://api.example.org"));
  });

  test("the pictures content links to today are named, and no picture from just anywhere", () => {
    const img = directive(reportOnlyPolicy(production), "img-src").split(" ");
    for (const host of [
      "https://images.unsplash.com",
      "https://i.ytimg.com",
      "https://flagcdn.com",
    ])
      assert.ok(img.includes(host), host);
    assert.ok(!img.includes("https:"));
    assert.ok(!img.includes("*"));
  });

  test("with Sentry, the browser may reach it and reports go to the project's endpoint", () => {
    const policy = reportOnlyPolicy(production);
    assert.ok(directive(policy, "connect-src").includes("https://o1.ingest.example.io"));
    assert.equal(
      directive(policy, "report-uri"),
      "report-uri https://o1.ingest.example.io/api/42/security/?sentry_key=abc123",
    );
  });

  test("a private page reaches Sentry for errors but sends it no policy report", () => {
    const policy = reportOnlyPolicy({ ...production, reports: false });
    assert.equal(directive(policy, "report-uri"), "");
    assert.match(directive(policy, "connect-src"), /ingest\.example\.io/);
  });

  test("without Sentry, nothing is reported anywhere and no empty source is written", () => {
    const policy = reportOnlyPolicy({ ...production, sentryDsn: "" });
    assert.equal(directive(policy, "report-uri"), "");
    assert.ok(!policy.includes("  "));
    assert.ok(!policy.endsWith("; "));
  });

  test("an address that is not one adds no source", () => {
    const policy = reportOnlyPolicy({ ...production, supabaseUrl: "", aiUrl: "not a url" });
    assert.equal(directive(policy, "media-src"), "media-src 'self' blob:");
    assert.ok(!policy.includes("not"));
  });

  test("only development may open any socket, for the dev server's own", () => {
    assert.ok(!directive(reportOnlyPolicy(production), "connect-src").split(" ").includes("ws:"));
    const dev = reportOnlyPolicy({ ...production, development: true });
    assert.ok(directive(dev, "connect-src").split(" ").includes("ws:"));
  });
});

describe("sentryReportUri", () => {
  test("a DSN without a key or a project names no endpoint", () => {
    assert.equal(sentryReportUri("https://o1.ingest.example.io/42"), "");
    assert.equal(sentryReportUri("https://abc123@o1.ingest.example.io/"), "");
    assert.equal(sentryReportUri(""), "");
  });
});
