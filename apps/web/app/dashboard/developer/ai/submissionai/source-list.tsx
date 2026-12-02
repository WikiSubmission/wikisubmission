"use client";

import { HStack, Pill, Segmented, SegmentedItem, Select, Table, TableRow } from "@ws/ui";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../../../components/failure";
import { tried } from "../../../../../lib/dashboard/refusals";
import { count } from "../../../../../lib/format";
import { type Order, ranked, useOrder } from "../../../_frame/use-order";
import { type SourceState, setSourceState } from "../actions";
import { sourceHref } from "../links";
import type { LibrarySource } from "../reads";
import { STATES, stateOf } from "../state";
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
 * stand fullest first, the headings of Source, Works and Passages choose another order, and a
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
        { key: "source", header: "Source", sort: sort("source") },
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
        { key: "reaches", header: "Reading", kind: "control", alignment: "trailing" },
      ]}
      empty="No files yet. Text, Markdown, subtitles or PDF go in."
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
            reaches: <Reach id={s.id} title={named(s)} state={stateOf(s)} editable={editable} />,
          }}
        />
      ))}
    </Table>
  );
}

/** The indexing switch, with a refusal shown if the save fails. */
function Reach({
  id,
  title,
  state,
  editable,
}: {
  id: string;
  title: string;
  state: SourceState;
  editable: boolean;
}) {
  const [shown, setShown] = useState(state);
  const [why, setWhy] = useState("");
  const [pending, start] = useTransition();
  const choose = (next: SourceState) => {
    if (next === shown) return;
    const prior = shown;
    setShown(next);
    setWhy("");
    start(async () => {
      const refused = await tried(setSourceState(id, next));
      if (refused) {
        setShown(prior);
        setWhy(refused);
      }
    });
  };
  return (
    <HStack spacing="xs" className="justify-end">
      {why ? <Failure why={why} /> : null}
      <Segmented
        aria-label={`${title} indexing`}
        disabled={!editable || pending}
        className="hidden md:inline-flex"
      >
        {STATES.map((s) => (
          <SegmentedItem
            key={s.id}
            as="button"
            title={s.note}
            selected={shown === s.id}
            disabled={!editable || pending}
            onClick={() => choose(s.id)}
          >
            {s.label}
          </SegmentedItem>
        ))}
      </Segmented>
      <Select
        aria-label={`${title} indexing`}
        value={shown}
        disabled={!editable || pending}
        onChange={(e) => choose(e.target.value as SourceState)}
        className="md:hidden"
      >
        {STATES.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </Select>
    </HStack>
  );
}
