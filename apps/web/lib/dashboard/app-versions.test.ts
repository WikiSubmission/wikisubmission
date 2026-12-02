import assert from "node:assert/strict";
import { test } from "node:test";
import { appVersions } from "./app-versions.ts";

test("reads each platform's version in platform order", () => {
  assert.deepEqual(appVersions({ android: "2.1", ios: " 4.5 " }), [
    { platform: "ios", version: "4.5" },
    { platform: "android", version: "2.1" },
  ]);
});

test("ignores unknown platforms, blanks and anything that is not a version string", () => {
  assert.deepEqual(appVersions({ web: "9", ios: "", android: 3 }), []);
  assert.deepEqual(appVersions(null), []);
  assert.deepEqual(appVersions("4.5"), []);
  assert.deepEqual(appVersions(["ios"]), []);
});
