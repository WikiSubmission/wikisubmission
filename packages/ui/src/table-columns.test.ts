import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nameIndex, type TableColumn, widthOf } from "./table-columns.ts";

const column = (key: string, rest: Partial<TableColumn> = {}): TableColumn => ({
  key,
  header: key,
  ...rest,
});

describe("nameIndex", () => {
  it("is the marked column, else the first", () => {
    assert.equal(nameIndex([column("a"), column("b")]), 0);
    assert.equal(nameIndex([column("a"), column("b", { name: true })]), 1);
    assert.equal(nameIndex([]), 0);
  });

  it("passes over a leading control, as a drag grip is, so it fits its glyph", () => {
    const columns = [
      column("grip", { kind: "control" }),
      column("name"),
      column("reach", { size: "flex" }),
    ];
    assert.equal(nameIndex(columns), 1);
    assert.deepEqual(
      columns.map((c) => widthOf(columns, c)),
      [undefined, "75%", "25%"],
    );
  });
});

describe("widthOf", () => {
  it("fits a number that leads the row, and gives its room to the name after it", () => {
    const columns = [column("number", { kind: "mono" }), column("title")];
    assert.deepEqual(
      columns.map((c) => widthOf(columns, c)),
      [undefined, "100%"],
    );
  });

  it("gives a flex column a quarter and the naming column the rest", () => {
    const columns = [column("name"), column("email"), column("joined", { kind: "mono" })];
    assert.deepEqual(
      columns.map((c) => widthOf(columns, c)),
      ["75%", "25%", undefined],
    );
  });

  it("lets a fitted column take no share: figures and controls fit their content", () => {
    const columns = [
      column("name"),
      column("count", { kind: "mono" }),
      column("x", { kind: "control" }),
    ];
    assert.deepEqual(
      columns.map((c) => widthOf(columns, c)),
      ["100%", undefined, undefined],
    );
  });

  it("never squeezes the naming column below 40", () => {
    const columns = [column("name"), column("a"), column("b"), column("c")];
    assert.equal(widthOf(columns, columns[0] as TableColumn), "40%");
  });

  it("reads the marked naming column and a size the column names", () => {
    const columns = [
      column("when", { kind: "mono" }),
      column("title", { name: true }),
      column("note", { size: "fit" }),
    ];
    assert.deepEqual(
      columns.map((c) => widthOf(columns, c)),
      [undefined, "100%", undefined],
    );
  });
});
