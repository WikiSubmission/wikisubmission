"use client";

import { Sheet, Table, TableRow, TextButton } from "@ws/ui";
import { useState } from "react";

/** One day of a provider's bill, each figure already written for its cell. */
export interface DayRow {
  day: string;
  requests: string | null;
  input: string;
  cached: string;
  output: string;
  cost: string;
}

/**
 * The day by day figures behind the bars, a sheet away: Detailed usage, inline after the bars'
 * caption, opens the days as a table, the newest first, with the requests where the provider
 * counts them.
 */
export function DaysSheet({ maker, rows }: { maker: string; rows: DayRow[] }) {
  const [open, setOpen] = useState(false);
  const requests = rows.some((r) => r.requests !== null);
  return (
    <>
      <TextButton font="caption" onClick={() => setOpen(true)}>
        Detailed usage
      </TextButton>
      <Sheet open={open} onClose={() => setOpen(false)} title={`${maker} by day`} dismiss="close">
        <Table
          label={`${maker} by day`}
          columns={[
            { key: "day", header: "Day", kind: "primary" },
            ...(requests
              ? [
                  {
                    key: "requests",
                    header: "Requests",
                    kind: "mono" as const,
                    alignment: "trailing" as const,
                    wide: true,
                  },
                ]
              : []),
            { key: "input", header: "Input", kind: "mono", alignment: "trailing", wide: true },
            { key: "cached", header: "Cached", kind: "mono", alignment: "trailing" },
            { key: "output", header: "Output", kind: "mono", alignment: "trailing" },
            { key: "cost", header: "Cost", kind: "mono", alignment: "trailing" },
          ]}
          footer="Each day in UTC, the newest first. Today is still being counted."
        >
          {rows.map((r) => (
            <TableRow
              key={r.day}
              cells={{
                day: r.day,
                requests: r.requests ?? "",
                input: r.input,
                cached: r.cached,
                output: r.output,
                cost: r.cost,
              }}
            />
          ))}
        </Table>
      </Sheet>
    </>
  );
}
