import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addressKey,
  callerKey,
  fromCloudflare,
  fromTunnel,
} from "../supabase/functions/_shared/contract/caller.ts";

const key = (hops, reader) =>
  callerKey(
    new Headers({
      ...(hops ? { "x-forwarded-for": hops } : {}),
      ...(reader ? { "cf-connecting-ip": reader } : {}),
    }),
  );

test("a caller is keyed by the last hop, which the caller cannot write", () => {
  assert.equal(key("1.1.1.1, 9.9.9.9"), "9.9.9.9");
  assert.equal(key("2.2.2.2, 9.9.9.9"), "9.9.9.9");
  assert.equal(key(), "unknown");
});

test("behind Cloudflare a caller is keyed by cf-connecting-ip, and only behind Cloudflare", () => {
  assert.equal(key("9.9.9.9, 172.70.1.2", "203.0.113.7"), "203.0.113.7");
  assert.equal(key("2a06:98c1::5", "2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(key("198.51.100.4", "203.0.113.7"), "198.51.100.4");
  assert.equal(key("172.70.1.2"), "172.70.1.2");
});

test("through the server's own tunnel a caller is keyed by cf-connecting-ip", () => {
  assert.equal(key("10.0.1.1", "203.0.113.7"), "203.0.113.7");
  assert.equal(key("172.18.0.1", "203.0.113.7"), "203.0.113.7");
  assert.equal(key("127.0.0.1", "2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(key("::1", "203.0.113.7"), "203.0.113.7");
  assert.equal(key("10.0.1.1"), "10.0.1.1");
  assert.equal(fromTunnel("172.32.0.1"), false);
  assert.equal(fromTunnel("::ffff:10.0.1.1"), true);
  // A container reaching the proxy directly, from its own address, is not the tunnel.
  assert.equal(fromTunnel("10.0.1.16"), false);
  assert.equal(fromTunnel("192.168.4.5"), false);
});

test("Cloudflare's ranges are recognized", () => {
  assert.equal(fromCloudflare("104.16.0.1"), true);
  assert.equal(fromCloudflare("104.32.0.1"), false);
  assert.equal(fromCloudflare("2606:4700::6810:84e5"), true);
  assert.equal(fromCloudflare("not an address"), false);
});

test("an IPv6 caller is counted by its /64", () => {
  assert.equal(addressKey("2001:db8:1:2:aaaa::1"), "2001:db8:1:2::/64");
  assert.equal(addressKey("2001:db8:1:2:ffff:ffff:ffff:ffff"), "2001:db8:1:2::/64");
  assert.equal(addressKey("fe80::1%eth0"), "fe80:0:0:0::/64");
  assert.equal(addressKey("::ffff:203.0.113.9"), "203.0.113.9");
  assert.equal(addressKey("203.0.113.9"), "203.0.113.9");
  assert.equal(addressKey("unknown"), "unknown");
});
