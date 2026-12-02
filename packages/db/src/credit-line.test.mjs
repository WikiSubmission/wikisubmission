import assert from "node:assert/strict";
import { test } from "node:test";
import { creditLine, isCreditRole } from "../supabase/functions/_shared/contract/library.ts";

// The same cases check-library.sql asks of library_credit_line, so the catalog and the code agree.
test("authors read as a sentence, with no role said", () => {
  assert.equal(creditLine([{ name: "Dr. Rashad Khalifa" }]), "Dr. Rashad Khalifa");
  assert.equal(
    creditLine([{ name: "A", role: "author" }, { name: "B" }, { name: "C" }]),
    "A, B and C",
  );
});

test("another role is said after its names, plural for more than one", () => {
  assert.equal(
    creditLine([{ name: "Dr. Rashad Khalifa", role: "translator" }]),
    "Dr. Rashad Khalifa (Translator)",
  );
  assert.equal(
    creditLine([
      { name: "Dr. Rashad Khalifa", role: "speaker" },
      { name: "community members", role: "speaker" },
    ]),
    "Dr. Rashad Khalifa and community members (Speakers)",
  );
});

test("roles keep the order their first credit stands in", () => {
  assert.equal(
    creditLine([
      { name: "A", role: "author" },
      { name: "B", role: "editor" },
      { name: "C", role: "author" },
    ]),
    "A and C, B (Editor)",
  );
  assert.equal(creditLine([]), "");
});

test("a role the Library does not know reads as an author", () => {
  assert.equal(isCreditRole("narrator"), false);
  assert.equal(creditLine([{ name: "A", role: "narrator" }]), "A");
});
