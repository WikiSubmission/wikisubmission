"use client";

import { SearchField, Table, TableRow, VStack } from "@ws/ui";
import { useState } from "react";
import { count } from "../../../lib/format";
import { type Order, ranked, useOrder } from "./use-order";

/** A named thing with one figure, as a found table lists it. */
export interface FoundRow {
  id: string;
  href: string;
  name: string;
  /** How many it holds: the figure, and what the figure's head orders by. */
  figure: number;
}

/** Beyond this many rows a list is found in, not read through. */
const WORTH_FINDING = 12;

/*
 * The list opens by name, A to Z, marked on its head. The figure's first press puts the fewest
 * first, which is where the empty ones are.
 */
const LEADS = { name: "ascending", figure: "ascending" } as const;
const OWN: Order<keyof typeof LEADS> = { key: "name", direction: "ascending" };
const BY = { name: (row: FoundRow) => row.name, figure: (row: FoundRow) => row.figure };
// Equal figures keep to name order, whichever way the figures run.
const byName = (a: FoundRow, b: FoundRow) => a.name.localeCompare(b.name);

/**
 * A long list of named things, each with one figure and opening its own sheet (the Library's
 * topics, its authors): past a dozen rows a field above it finds one by its name, in place, so
 * a list of hundreds is not scrolled through to reach one. Both heads order the rows in memory,
 * and the field's words stay while the order changes.
 */
export function FoundTable({
  label,
  name,
  figure,
  rows,
  empty,
}: {
  /** What the list is, for assistive technology and the field: "Topics". */
  label: string;
  /** The heads of its two columns. */
  name: string;
  figure: string;
  rows: FoundRow[];
  empty: string;
}) {
  const [query, setQuery] = useState("");
  const { order, sort } = useOrder(LEADS, OWN);
  const words = query.trim().toLowerCase();
  const found = words ? rows.filter((row) => row.name.toLowerCase().includes(words)) : rows;
  const shown = ranked(found, order, BY, byName);
  return (
    <Table
      label={label}
      columns={[
        { key: "name", header: name, name: true, sort: sort("name") },
        {
          key: "figure",
          header: figure,
          kind: "mono",
          alignment: "trailing",
          sort: sort("figure"),
        },
      ]}
      toolbar={
        rows.length > WORTH_FINDING ? (
          <VStack width="sheet" className="w-full">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder={`Find among ${count(rows.length)}`}
              aria-label={`Find in ${label}`}
            />
          </VStack>
        ) : undefined
      }
      empty={rows.length ? "None by that name." : empty}
    >
      {shown.map((row) => (
        <TableRow
          key={row.id}
          href={row.href}
          cells={{ name: row.name, figure: count(row.figure) }}
        />
      ))}
    </Table>
  );
}
