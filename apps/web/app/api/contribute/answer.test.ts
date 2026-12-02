import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { answered, asCall } from "./answer.ts";

describe("what the contribute route tells the app", () => {
  test("a save is empty and a refusal keeps the dashboard's words", () => {
    assert.deepEqual(answered(null), { status: 200, body: {} });
    assert.deepEqual(answered("A name."), { status: 400, body: { error: "A name." } });
    assert.deepEqual(answered({ error: "A city." }), { status: 400, body: { error: "A city." } });
  });

  test("a new record is named by its id, the end of its page's address", () => {
    assert.deepEqual(
      answered({ href: "/dashboard/contributor/communities/physical/los-angeles" }),
      { status: 200, body: { id: "los-angeles" } },
    );
    assert.deepEqual(
      answered({ href: "/dashboard/contributor/communities/physical/la/gatherings/3f2a" }),
      { status: 200, body: { id: "3f2a" } },
    );
  });

  test("anything else is carried as it is", () => {
    const places = [{ value: "place:abc", label: "Tucson, AZ" }];
    assert.deepEqual(answered(places), { status: 200, body: { value: places } });
    assert.deepEqual(answered(true), { status: 200, body: { value: true } });
  });

  test("a call is an action's name and at most four arguments", () => {
    assert.deepEqual(asCall({ action: "setContact", args: ["a", "b", "c"] }), {
      action: "setContact",
      args: ["a", "b", "c"],
    });
    for (const body of [
      null,
      "x",
      {},
      { action: 1, args: [] },
      { action: "a" },
      { action: "a", args: [1, 2, 3, 4, 5] },
    ])
      assert.equal(asCall(body), null);
  });
});
