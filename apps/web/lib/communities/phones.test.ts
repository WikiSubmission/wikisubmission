import assert from "node:assert/strict";
import { test } from "node:test";
import { phoneCountry, phoneKept, phoneShown, phoneStart, phoneTyping } from "./phones.ts";

test("a community's country reads as a phone country, or as none", () => {
  assert.equal(phoneCountry("us"), "US");
  assert.equal(phoneCountry("AE"), "AE");
  assert.equal(phoneCountry(""), undefined);
  assert.equal(phoneCountry("ZZ"), undefined);
});

test("a field starts with the country's calling code", () => {
  assert.equal(phoneStart("US"), "+1 ");
  assert.equal(phoneStart("GB"), "+44 ");
  assert.equal(phoneStart(undefined), "");
});

test("a number formats as it is typed", () => {
  assert.equal(phoneTyping("+18018503875", "US"), "+1 801 850 3875");
  assert.equal(phoneTyping("8018503875", "US"), "(801) 850-3875");
});

test("a number is kept international, its code the country's where none was typed", () => {
  assert.equal(phoneKept("(801) 850-3875", "US"), "+1 801 850 3875");
  assert.equal(phoneKept("+44 20 7946 0958", "US"), "+44 20 7946 0958");
  assert.equal(phoneKept("801", "US"), null);
  assert.equal(phoneKept("8018503875", undefined), null);
  // What the app's editor sends: the digits as typed, with their code and no country beside them.
  assert.equal(phoneKept("+18018503875", undefined), "+1 801 850 3875");
});

test("a number stored as bare digits is shown spaced, and a non-number as written", () => {
  assert.equal(phoneShown("+14084224279"), "+1 408 422 4279");
  assert.equal(phoneShown("+1 801 850 3875"), "+1 801 850 3875");
  assert.equal(phoneShown("ask at the door"), "ask at the door");
});
