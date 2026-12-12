import assert from "node:assert/strict";
import { test } from "node:test";
import { GUEST_REGISTRATIONS_PER_HOUR, guestDevice, HourlyLimit } from "./guest.ts";

test("a phone's registration reads as the database takes it", () => {
  assert.deepEqual(
    guestDevice({
      kind: "apns",
      address: "ab12",
      label: " iPhone ",
      environment: "sandbox",
      app_version: "2.0",
      locale: "en_US",
      hour12: false,
      device: "0192f0c4-1c3e-7000-8000-000000000001",
      secret: "s3cret",
    }),
    {
      kind: "apns",
      address: "ab12",
      label: "iPhone",
      environment: "sandbox",
      appVersion: "2.0",
      locale: "en_US",
      hour12: false,
      id: "0192f0c4-1c3e-7000-8000-000000000001",
      secret: "s3cret",
    },
  );
});

test("what is not a device is refused, and a malformed id is dropped", () => {
  assert.ok("error" in guestDevice(null));
  assert.ok("error" in guestDevice({ kind: "gcm", address: "x" }));
  assert.ok("error" in guestDevice({ kind: "apns", address: "x" }));
  assert.ok(
    "error" in
      guestDevice({
        kind: "web",
        address: "https://evil.example/push",
        keys: { p256dh: "a", auth: "b" },
      }),
  );
  const web = guestDevice({
    kind: "web",
    address: "https://fcm.googleapis.com/fcm/send/abc",
    keys: { p256dh: "a", auth: "b" },
    device: "not-a-uuid",
  });
  if ("error" in web) throw new Error(web.error);
  assert.equal(web.label, "Browser");
  assert.equal(web.id, undefined);
});

test("a caller is held to the hour's registrations, then let in again", () => {
  const limit = new HourlyLimit(GUEST_REGISTRATIONS_PER_HOUR);
  for (let i = 0; i < GUEST_REGISTRATIONS_PER_HOUR; i++) assert.equal(limit.take("one", i), true);
  assert.equal(limit.take("one", 1000), false);
  assert.equal(limit.take("two", 1000), true);
  assert.equal(limit.take("one", 3_600_001), true);
});

test("the callers held stay within the limit's capacity, the least lately active going first", () => {
  const limit = new HourlyLimit(GUEST_REGISTRATIONS_PER_HOUR, 100);
  for (let i = 0; i < 20_000; i++) limit.take(`caller-${i}`, i);
  assert.equal(limit.size, 100);
  // The latest are the ones kept: the last caller is still held to the hour.
  for (let i = 1; i < GUEST_REGISTRATIONS_PER_HOUR; i++) limit.take("caller-19999", 20_000 + i);
  assert.equal(limit.take("caller-19999", 30_000), false);
});

test("callers with nothing in the hour are swept", () => {
  const limit = new HourlyLimit(GUEST_REGISTRATIONS_PER_HOUR);
  for (let i = 0; i < 50; i++) limit.take(`caller-${i}`, 0);
  limit.take("later", 3_600_001);
  assert.equal(limit.size, 1);
});

test("an Android phone registers by its token, with no environment", () => {
  const device = guestDevice({ kind: "fcm", address: "fcm-token", app_version: "1.0 (1)" });
  assert.ok(!("error" in device));
  assert.equal(device.label, "Android");
  assert.equal(device.environment, undefined);
});
