import assert from "node:assert/strict";
import { test } from "node:test";
import { privateAddress, publicFetch, publicTarget } from "./public-fetch.ts";

test("privateAddress refuses inward addresses", () => {
  for (const a of [
    "127.0.0.1",
    "10.1.2.3",
    "192.168.0.1",
    "172.20.0.1",
    "169.254.169.254",
    "100.64.0.1",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:10.0.0.1",
    "0.0.0.0",
  ])
    assert.equal(privateAddress(a), true, a);
});

test("privateAddress allows public addresses", () => {
  for (const a of ["8.8.8.8", "93.184.216.34", "2606:4700::1111"])
    assert.equal(privateAddress(a), false, a);
});

test("publicFetch refuses other schemes, ports and logins before connecting", async () => {
  for (const u of [
    "http://example.com/a.pdf",
    "https://example.com:8443/a.pdf",
    "https://u:p@example.com/a.pdf",
    "file:///etc/passwd",
  ])
    await assert.rejects(publicFetch(u, { timeout: 1000 }), u);
});

test("publicFetch refuses a name that resolves to loopback", async () => {
  await assert.rejects(publicFetch("https://localhost/a.pdf", { timeout: 3000 }));
});

test("publicTarget refuses an inward address written as a number, however it is spelled", () => {
  for (const u of [
    "https://127.0.0.1/a.pdf",
    "https://127.1/a.pdf",
    "https://2130706433/a.pdf",
    "https://0x7f000001/a.pdf",
    "https://10.0.0.5/a.pdf",
    "https://169.254.169.254/latest/meta-data",
    "https://[::1]/a.pdf",
    "https://[fd00::1]/a.pdf",
    "https://[::ffff:10.0.0.1]/a.pdf",
  ])
    assert.throws(() => publicTarget(u), /refused/, u);
  assert.equal(publicTarget("https://8.8.8.8/a.pdf").hostname, "8.8.8.8");
  assert.equal(publicTarget("https://example.com/a.pdf").hostname, "example.com");
});

test("a redirect to an inward address is refused before any connection", async () => {
  // A redirect re-enters publicFetch with the Location resolved against the page, so the hop
  // meets publicTarget first; Node would skip the name lookup for these.
  for (const location of ["https://10.0.0.5/x", "https://[::1]/x", "//192.168.1.1/x"]) {
    const next = new URL(location, "https://example.com/a.pdf").toString();
    await assert.rejects(publicFetch(next, { timeout: 1000, hops: 1 }), /refused/, location);
  }
});
