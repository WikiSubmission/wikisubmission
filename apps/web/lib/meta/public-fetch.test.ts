import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { publicAddress, publicBytes } from "./public-fetch.ts";

describe("a file fetched for the dashboard's address", () => {
  test("public addresses are public", () => {
    for (const address of ["151.101.1.1", "8.8.8.8", "2606:4700::6810:84e5", "::ffff:8.8.8.8"])
      assert.equal(publicAddress(address), true, address);
  });

  test("private, local and reserved addresses are not", () => {
    for (const address of [
      "127.0.0.1",
      "10.0.1.5",
      "172.17.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "::",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
      "64:ff9b::7f00:1",
      "not an address",
    ])
      assert.equal(publicAddress(address), false, address);
  });

  test("only a name over https on its own port is asked at all", async () => {
    const bounds = { ms: 1000, bytes: 1000 };
    for (const address of [
      "http://example.com/a.jpg",
      "https://127.0.0.1/a.jpg",
      "https://[::1]/a.jpg",
      "https://example.com:8443/a.jpg",
      "https://user:word@example.com/a.jpg",
      "not an address",
    ])
      assert.equal(await publicBytes(address, bounds), undefined, address);
  });

  test("a name that resolves to this machine is refused", async () => {
    assert.equal(
      await publicBytes("https://localhost/a.jpg", { ms: 2000, bytes: 1000 }),
      undefined,
    );
  });
});
