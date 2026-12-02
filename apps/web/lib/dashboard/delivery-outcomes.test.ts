import { strict as assert } from "node:assert";
import { test } from "node:test";
import { deliveryOutcomes } from "./delivery-outcomes.ts";

test("delivery failures are a share of completed outcomes", () => {
  assert.deepEqual(deliveryOutcomes({ sent: 97, failed: 1, missed: 2 }), {
    total: 100,
    failedShare: "1.0%",
  });
  assert.equal(deliveryOutcomes({ sent: 9999, failed: 1, missed: 0 }).failedShare, "<0.1%");
  assert.deepEqual(deliveryOutcomes({ sent: 0, failed: 0, missed: 0 }), {
    total: 0,
    failedShare: null,
  });
});
