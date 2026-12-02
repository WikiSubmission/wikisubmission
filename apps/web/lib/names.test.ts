import assert from "node:assert/strict";
import { test } from "node:test";
import { firstName, shortName } from "./names.ts";

test("a name shows as its first word and the last word's initial", () => {
  assert.equal(shortName("John Smith"), "John S.");
  assert.equal(shortName("Mary Ann Smith"), "Mary S.");
  assert.equal(shortName("  sarim  al-khan "), "sarim A.");
  assert.equal(shortName("John S."), "John S.");
  assert.equal(shortName("Amina"), "Amina");
  assert.equal(shortName(""), "");
});

test("a title stays with the name it goes before, and a suffix is never the family name", () => {
  assert.equal(shortName("Dr. Hesham Tawfik"), "Dr. Hesham T.");
  assert.equal(shortName("dr hesham tawfik"), "dr hesham T.");
  assert.equal(shortName("Imam Sheikh Ahmad Ali"), "Imam Sheikh Ahmad A.");
  assert.equal(shortName("John Smith Jr."), "John S.");
  assert.equal(shortName("Sr. Amina Yusuf"), "Sr. Amina Y.");
  assert.equal(shortName("Dr. Hesham"), "Dr. Hesham");
  assert.equal(shortName("Dr."), "Dr.");
  assert.equal(shortName("Sean O'Brien"), "Sean O.");
});

test("a first name keeps its title", () => {
  assert.equal(firstName("Dr. Hesham Tawfik"), "Dr. Hesham");
  assert.equal(firstName("Sarim A."), "Sarim");
  assert.equal(firstName("WikiSubmission Contact"), "WikiSubmission");
});
