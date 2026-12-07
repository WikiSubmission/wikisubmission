"use client";

import { HStack, Pill, Table, TableRow, Text, VStack } from "@ws/ui";
import { useState } from "react";
import { passageLabel } from "../../../../lib/daily";
import { dayOf } from "../../../../lib/format";
import { targetHref } from "./links";
import type { DayLine } from "./reads";
import { RegenerateButton, RegenerateDialog, type RegenerateTarget } from "./regenerate";
import { type JobStatus, KIND_LABELS, STATUS_LABELS } from "./writers";

/** A day of the window as the list draws it: the day as written, or null, and its live job. */
export interface WindowDay extends RegenerateTarget {
  day: DayLine | null;
}

/** A job's state as a badge: running in the accent, as a live state is; failed in danger. */
export const JobPill = ({ status }: { status: JobStatus }) => (
  <Pill
    size="small"
    tone={status === "running" ? "live" : status === "failed" ? "danger" : "quiet"}
  >
    {STATUS_LABELS[status]}
  </Pill>
);

/**
 * The Daily reading's days from yesterday to the window's end: each its day, its title or Not
 * written with Edited where a person changed it and its live job beneath, its kind and passage
 * (dropped on a phone), and Regenerate. A row opens
 * the day's sheet. The one dialog stands after the table, so a press in it never reaches a row.
 */
export function DayList({ writer, days }: { writer: string; days: WindowDay[] }) {
  // The day chosen by its date, so a refresh beneath the dialog shows its newest standing.
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <>
      <Table
        label="Days"
        columns={[
          { key: "date", header: "Day", kind: "mono", size: "fit" },
          { key: "title", header: "Title", name: true },
          { key: "kind", header: "Kind", size: "fit", wide: true },
          { key: "passage", header: "Passage", kind: "mono", size: "fit", wide: true },
          { key: "act", header: "", kind: "control", size: "fit" },
        ]}
      >
        {days.map((d) => (
          <TableRow
            key={d.target}
            href={targetHref(writer, d.target)}
            cells={{
              date: dayOf(d.target),
              // The marks stand under the title, so a phone's row leaves the title its width.
              title: (
                <VStack spacing="xs" alignment="leading">
                  {d.day ? (
                    <span className="text-pretty">{d.day.title}</span>
                  ) : (
                    <Text as="span" font="subhead" color="secondary">
                      Not written
                    </Text>
                  )}
                  {d.edited || d.status ? (
                    <HStack spacing="xs" wrap>
                      {d.edited ? <Pill size="small">Edited</Pill> : null}
                      {d.status ? <JobPill status={d.status} /> : null}
                    </HStack>
                  ) : null}
                </VStack>
              ),
              kind: d.day?.kind ? (KIND_LABELS[d.day.kind] ?? d.day.kind) : "",
              passage: d.day ? (passageLabel(d.day.from, d.day.to) ?? "") : "",
              act: <RegenerateButton day={d} size="small" onPress={() => setChosen(d.target)} />,
            }}
          />
        ))}
      </Table>
      <RegenerateDialog
        writer={writer}
        day={days.find((d) => d.target === chosen) ?? null}
        onClose={() => setChosen(null)}
      />
    </>
  );
}
