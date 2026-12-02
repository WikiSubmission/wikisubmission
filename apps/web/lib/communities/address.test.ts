import assert from "node:assert/strict";
import { test } from "node:test";
import { addressHead, addressLines } from "./address.ts";

test("an address reads as a postal address, line by line", () => {
  assert.deepEqual(addressLines("15235 Burbank Blvd, Sherman Oaks, CA 91411, USA"), [
    "15235 Burbank Blvd",
    "Sherman Oaks, CA 91411",
    "USA",
  ]);
  assert.deepEqual(addressLines("739 E 6th St, Suite 2, Tucson, AZ 85719, USA"), [
    "739 E 6th St, Suite 2",
    "Tucson, AZ 85719",
    "USA",
  ]);
  assert.deepEqual(addressLines("Unter den Linden 1, 10117 Berlin, Germany"), [
    "Unter den Linden 1",
    "10117 Berlin",
    "Germany",
  ]);
  assert.deepEqual(addressLines("10 Downing St, London SW1A 2AA, UK"), [
    "10 Downing St",
    "London SW1A 2AA",
    "UK",
  ]);
  assert.deepEqual(addressLines("Al Wasl Rd, Jumeirah, Dubai, United Arab Emirates"), [
    "Al Wasl Rd, Jumeirah",
    "Dubai",
    "United Arab Emirates",
  ]);
});

test("an address that does not split stays one line", () => {
  assert.deepEqual(addressLines("Dubai, United Arab Emirates"), ["Dubai, United Arab Emirates"]);
  assert.deepEqual(addressLines("The community center"), ["The community center"]);
  assert.deepEqual(addressLines("Sherman Oaks, CA 91411, USA"), ["Sherman Oaks, CA 91411", "USA"]);
  assert.deepEqual(addressLines(""), []);
  assert.deepEqual(addressLines("Burbank Blvd, Sherman Oaks, CA 91411"), [
    "Burbank Blvd",
    "Sherman Oaks, CA 91411",
  ]);
});

test("a location is named by its address's first line", () => {
  assert.equal(
    addressHead("15235 Burbank Blvd, Sherman Oaks, CA 91411, USA"),
    "15235 Burbank Blvd",
  );
  assert.equal(addressHead("Dubai, United Arab Emirates"), "Dubai, United Arab Emirates");
  assert.equal(addressHead(""), "");
});
