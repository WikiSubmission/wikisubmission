import assert from "node:assert/strict";
import { test } from "node:test";
import {
  permissionLabels,
  permissionSummaries,
  requestedSummary,
  shown,
} from "./permission-summary.ts";

test("groups permissions by scope, including mixed grants", () => {
  assert.deepEqual(
    permissionSummaries([
      { title: "Vancouver", manages: true },
      { title: "Communities, Turkey", manages: false },
      { title: "Quran translations, Turkish", manages: false },
    ]),
    [
      { label: "Manages Vancouver", fullText: "Manages Vancouver" },
      {
        label: "Edits Communities, Quran translations",
        fullText: "Edits Communities, Turkey, Quran translations, Turkish",
      },
    ],
  );
  assert.equal(
    permissionSummaries([{ title: "Communities, Australia", manages: false }])[0]?.label,
    "Edits Communities, Australia",
  );
  assert.deepEqual(permissionLabels([null, { title: "London", manages: true }, { title: "bad" }]), [
    { title: "London", manages: true },
  ]);
});

test("a long list stays one pill: three names whole, more as two and a count", () => {
  assert.equal(shown(["A", "B", "C"]), "A, B, C");
  assert.equal(shown(["A", "B", "C", "D"]), "A, B +2");
  const four = ["Tucson", "Vancouver", "London", "Paris"].map((title) => ({
    title,
    manages: true,
  }));
  const [pill] = permissionSummaries(four);
  assert.equal(pill?.label, "Manages Tucson, Vancouver +2");
  assert.equal(pill?.fullText, "Manages Tucson, Vancouver, London, Paris");
});

test("scopes of one concern count once", () => {
  const pills = permissionSummaries(
    ["Communities, Turkey", "Communities, Australia", "Communities, Japan", "Music"].map(
      (title) => ({ title, manages: false }),
    ),
  );
  assert.equal(pills[0]?.label, "Edits Communities, Music");
});

test("what is asked for reads as one pill, or none", () => {
  assert.equal(requestedSummary([]), null);
  assert.deepEqual(requestedSummary(["Tucson"]), {
    label: "Requested Tucson",
    fullText: "Requested Tucson",
  });
  assert.equal(requestedSummary(["A", "B", "C", "D", "E"])?.label, "Requested A, B +3");
});
