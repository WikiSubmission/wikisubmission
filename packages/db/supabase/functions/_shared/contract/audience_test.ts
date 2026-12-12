import { assertEquals } from "@std/assert";
import { describeAudience, inAudience, readAudience, versionWithin } from "./audience.ts";

Deno.test("an audience's versions are kept where iPhones are taken, and checked", () => {
  assertEquals(readAudience({ platforms: ["ios"], versions: { max: " 4.5 ", min: "" } }), {
    audience: { platforms: ["ios"], versions: { max: "4.5" } },
  });
  assertEquals(readAudience({ versions: { min: "4.2" } }), {
    audience: { versions: { min: "4.2" } },
  });
  assertEquals(readAudience({ platforms: ["web"], versions: { max: "4.5" } }), {
    audience: { platforms: ["web"] },
  });
  assertEquals(readAudience({ versions: { min: "", max: "" } }), { audience: {} });
  assertEquals(readAudience({ versions: { max: "4.x" } }), {
    problem: "A version is numbers between dots, as 4.5.",
  });
  assertEquals(readAudience({ versions: { min: "4.6", max: "4.5" } }), {
    problem: "The least version is above the greatest.",
  });
});

Deno.test("a version is within a range by its leading numbers, both ends kept", () => {
  assertEquals(versionWithin("4.5 (2998)", { max: "4.5" }), true);
  assertEquals(versionWithin("4.5.9", { max: "4.5" }), true);
  assertEquals(versionWithin("4.6", { max: "4.5" }), false);
  assertEquals(versionWithin("4.6", { min: "4.6" }), true);
  assertEquals(versionWithin("", { min: "4.0" }), false);
});

Deno.test("an audience names its versions", () => {
  assertEquals(
    describeAudience({ platforms: ["ios"], versions: { max: "4.5" } }),
    "Everyone, iPhone app, app 4.5 and earlier",
  );
});

Deno.test("an Android phone takes an announcement for every device or for Android, not one for iPhones or browsers", () => {
  const android = { user: null, member: false, role: null, kind: "fcm" as const, zone: null };
  assertEquals(inAudience({}, android), true);
  assertEquals(inAudience({ platforms: ["ios"] }, android), false);
  assertEquals(inAudience({ platforms: ["web"] }, android), false);
  assertEquals(inAudience({ versions: { max: "4.5" } }, android), true);
  assertEquals(inAudience({ platforms: ["android"] }, android), true);
  const iphone = { ...android, kind: "apns" as const, version: "4.5" };
  assertEquals(inAudience({ platforms: ["android"] }, iphone), false);
});
