"use client";

import { CheckSeal, Meter, Table, TableRow } from "@ws/ui";
import { count } from "../../../../lib/format";
import { RequestEdit } from "../../_frame/request-edit";
import { ranked, useOrder } from "../../_frame/use-order";

/** A language as its table takes it, made ready on the server. */
export interface LanguageRow {
  id: string;
  href: string;
  /** The name as the row says it: "French, Français". */
  name: string;
  /** The English name alone, for the meter's reading and the request. */
  label: string;
  /** How much of each kind the language holds. */
  verses: number;
  subtitles: number;
  footnotes: number;
  titles: number;
  /** The viewer may write it: the check seal after its name. */
  writes: boolean;
  /** The viewer may ask to edit it, and whether they already have. */
  canAsk: boolean;
  asked: boolean;
}

/** A count against the whole, or the whole alone once the language has all of it. */
const of = (held: number, whole: number) =>
  held >= whole ? count(whole) : `${count(held)} of ${count(whole)}`;

/*
 * Both headings rank by the verses written, since the meter and the count say the same thing,
 * most first.
 */
const LEADS = { progress: "descending", verses: "descending" } as const;
const BY = { progress: (l: LanguageRow) => l.verses, verses: (l: LanguageRow) => l.verses };

/**
 * The languages' table, ranked in place: Written and Verses put the furthest along first, a
 * second press the least, a third the order the reader offers them. It stands apart from its
 * board because the board is read on the server, where a layout cannot hear a press.
 */
export function LanguagesTable({
  rows,
  whole,
  asking,
}: {
  rows: LanguageRow[];
  whole: { verses: number; subtitles: number; footnotes: number; titles: number };
  /** A contributor with no grant: each language they may not write has Request to edit at its end. */
  asking: boolean;
}) {
  const { order, sort } = useOrder(LEADS);
  return (
    <Table
      label="Languages"
      columns={[
        { key: "language", header: "Language" },
        { key: "progress", header: "Written", size: "flex", wide: true, sort: sort("progress") },
        {
          key: "verses",
          header: "Verses",
          kind: "mono",
          alignment: "trailing",
          sort: sort("verses"),
        },
        { key: "subtitles", header: "Subtitles", kind: "mono", alignment: "trailing", wide: true },
        { key: "footnotes", header: "Footnotes", kind: "mono", alignment: "trailing", wide: true },
        { key: "titles", header: "Sura titles", kind: "mono", alignment: "trailing", wide: true },
        ...(asking
          ? [
              {
                key: "access",
                header: "",
                kind: "control" as const,
                alignment: "trailing" as const,
              },
            ]
          : []),
      ]}
      footer="A new language is added by a developer once it is approved, and then written here."
    >
      {ranked(rows, order, BY).map((l) => (
        <TableRow
          key={l.id}
          href={l.href}
          cells={{
            language: (
              <span className="flex min-w-0 items-center gap-xs">
                <span className="truncate">{l.name}</span>
                {l.writes ? <CheckSeal label="You can write this language" /> : null}
              </span>
            ),
            progress: (
              <span className="block w-full">
                <Meter
                  label={`${l.label} verses written`}
                  value={l.verses}
                  max={whole.verses}
                  surface="page"
                />
              </span>
            ),
            verses: of(l.verses, whole.verses),
            subtitles: of(l.subtitles, whole.subtitles),
            footnotes: of(l.footnotes, whole.footnotes),
            titles: of(l.titles, whole.titles),
            access: l.canAsk ? (
              <RequestEdit
                concern="quran-translations"
                scope={l.id}
                what={`the ${l.label} translation`}
                asked={l.asked}
              />
            ) : null,
          }}
        />
      ))}
    </Table>
  );
}
