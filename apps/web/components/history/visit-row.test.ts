import assert from "node:assert/strict";
import { test } from "node:test";
import places from "../../../../packages/site/src/resume-places.json" with { type: "json" };
import type { Visit } from "../../lib/history/index.ts";
import { plainState } from "../../lib/reader/href.ts";
import { visitRow } from "./visit-row.ts";

const none = {
  sura: () => undefined,
  appendix: () => undefined,
  verse: () => undefined,
  work: () => undefined,
};

test("a visit's row opens where the shared list says, as the app's route does", () => {
  assert.ok(places.visits.length > 0);
  for (const p of places.visits) {
    const visit = { ...p, began: null } as unknown as Visit;
    assert.equal(
      visitRow(visit, plainState, none).href,
      p.opens,
      `${p.kind} ${p.ref} ${p.reached}`,
    );
  }
});
