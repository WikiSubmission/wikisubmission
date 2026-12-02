import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { site } from "@ws/site";
import { publicOrigin } from "./origin.ts";

const request = (headers: Record<string, string>) =>
  new Request("http://0.0.0.0:8080/auth/callback", { headers });

const env = process.env.NODE_ENV;
const production = () => {
  (process.env as Record<string, string>).NODE_ENV = "production";
};

describe("publicOrigin", () => {
  afterEach(() => {
    // Assigning undefined would store the string "undefined", so an unset value is deleted.
    if (env === undefined) delete (process.env as Record<string, string | undefined>).NODE_ENV;
    else (process.env as Record<string, string>).NODE_ENV = env;
  });

  test("the forwarded host and scheme name the public origin", () => {
    assert.equal(
      publicOrigin(
        request({ "x-forwarded-host": "web.wikisubmission.org", "x-forwarded-proto": "https" }),
      ),
      "https://web.wikisubmission.org",
    );
  });

  test("the first of several forwarded values is used", () => {
    assert.equal(
      publicOrigin(
        request({
          "x-forwarded-host": "web.wikisubmission.org, other.example",
          "x-forwarded-proto": "https, http",
        }),
      ),
      "https://web.wikisubmission.org",
    );
  });

  test("a forwarded scheme that is not a scheme is not believed", () => {
    assert.equal(
      publicOrigin(
        request({
          "x-forwarded-host": "web.wikisubmission.org",
          "x-forwarded-proto": "https://evil.example#",
        }),
      ),
      "https://web.wikisubmission.org",
    );
  });

  test("a foreign host gives the site's address in production", () => {
    production();
    assert.equal(publicOrigin(request({ "x-forwarded-host": "evil.example" })), site.url);
    assert.equal(
      publicOrigin(request({ "x-forwarded-host": "evil.example#.wikisubmission.org" })),
      site.url,
    );
    assert.equal(
      publicOrigin(request({ "x-forwarded-host": "evil.example/.wikisubmission.org" })),
      site.url,
    );
    assert.equal(
      publicOrigin(request({ "x-forwarded-host": "backend.wikisubmission.org" })),
      site.url,
    );
    assert.equal(publicOrigin(request({ host: "localhost:3000" })), site.url);
  });

  test("the bare domain and www. are the site's own", () => {
    for (const host of ["wikisubmission.org", "www.wikisubmission.org"])
      assert.equal(publicOrigin(request({ "x-forwarded-host": host })), `https://${host}`);
  });

  test("a developer's machine is http unless it says otherwise", () => {
    assert.equal(publicOrigin(request({ host: "localhost:3000" })), "http://localhost:3000");
  });
});
