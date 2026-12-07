"use client";

import { Pill, Table, TableRow } from "@ws/ui";
import { usePathname } from "next/navigation";
import { count } from "../../../../../lib/format";
import { LiveSwitch } from "../../../_frame/live-switch";
import { type Order, ranked, useOrder } from "../../../_frame/use-order";
import { setSourceState } from "../actions";
import { sourceHref } from "../links";
import type { LibrarySource } from "../reads";
import { stateOf } from "../state";
import { MarkedName } from "./marked-name";

const named = (s: LibrarySource) => s.title ?? s.id;

const LEADS = { source: "ascending", works: "descending", passages: "descending" } as const;
const OWN: Order<keyof typeof LEADS> = { key: "passages", direction: "descending" };
// A reader the view has no count for ranks as having none.
const BY = {
  source: named,
  works: (s: LibrarySource) => s.documents ?? 0,
  passages: (s: LibrarySource) => s.passages ?? 0,
};

/**
 * The readers, each with what it has read in and its switch; what answers is the shelf's. They
 * stand fullest first, the headings of Reader, Works and Passages choose another order, and a
 * reader with documents that could not be indexed or are off says so beside its name, where a
 * phone, which drops the figures, still shows it.
 */
export function SourceList({
  sources,
  editable,
}: {
  sources: LibrarySource[];
  /** The viewer is an admin: the controls save, and files can be uploaded. */
  editable: boolean;
}) {
  const path = usePathname();
  const { order, sort } = useOrder(LEADS, OWN);
  // The connectors the indexer reads: what each has read in and whether it still reads. What
  // answers, and how much it counts, is the shelf's, above. Equal figures stand by name, whichever
  // way the figure runs.
  const listed = ranked(sources, order, BY, (a, b) => named(a).localeCompare(named(b)));
  return (
    <Table
      label="Readers"
      columns={[
        { key: "source", header: "Reader", sort: sort("source") },
        {
          key: "works",
          header: "Works",
          kind: "mono",
          alignment: "trailing",
          wide: true,
          sort: sort("works"),
        },
        {
          key: "passages",
          header: "Passages",
          kind: "mono",
          alignment: "trailing",
          wide: true,
          sort: sort("passages"),
        },
        { key: "on", header: "On", kind: "control", alignment: "trailing" },
      ]}
      empty="No readers yet."
    >
      {listed.map((s) => (
        <TableRow
          key={s.id}
          href={sourceHref(s.id)}
          selected={path === sourceHref(s.id)}
          cells={{
            source: (
              <MarkedName name={named(s)}>
                {s.documents_failed ? (
                  <Pill size="small" tone="danger" className="shrink-0">
                    {count(s.documents_failed)} not indexed
                  </Pill>
                ) : null}
                {s.documents_off ? (
                  <Pill size="small" className="shrink-0">
                    {count(s.documents_off)} off
                  </Pill>
                ) : null}
              </MarkedName>
            ),
            works: count(s.documents),
            passages: count(s.passages),
            on: (
              <ReaderSwitch
                id={s.id}
                title={named(s)}
                on={stateOf(s) === "on"}
                editable={editable}
              />
            ),
          }}
        />
      ))}
    </Table>
  );
}

/** Whether a reader still reads: the dashboard's switch that saves as it turns. */
export function ReaderSwitch({
  id,
  title,
  on,
  editable,
}: {
  id: string;
  title: string;
  on: boolean;
  editable: boolean;
}) {
  return (
    <LiveSwitch
      label={`${title} on`}
      value={on}
      editable={editable}
      save={(next) => setSourceState(id, next ? "on" : "off")}
    />
  );
}
