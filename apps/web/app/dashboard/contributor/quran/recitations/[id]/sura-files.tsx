"use client";

import { Chip, ChipGroup, Table, TableRow } from "@ws/ui";
import { useState } from "react";
import { count } from "../../../../../../lib/format";

/** A sura as a recitation holds it: how many of its verses have a file. */
export interface SuraHeld {
  number: number;
  /** Where its verses are managed one by one. */
  href: string;
  title: string;
  verses: number;
  held: number;
}

/**
 * A recitation's files by sura, read for what is still to add: each sura with how many of its
 * verses have a file, in the same quiet ink whole or not, since files still to add are routine work
 * and no exception, and one chip that narrows the list to the suras not whole, with how many there
 * are, gone once every sura is. A language's suras read the same way.
 */
export function SuraFiles({ suras }: { suras: SuraHeld[] }) {
  const [narrowed, setNarrowed] = useState(false);
  const short = suras.filter((s) => s.held < s.verses);
  const only = narrowed && short.length > 0;
  return (
    <Table
      label="Files by sura"
      columns={[
        { key: "n", header: "Sura", kind: "mono" },
        { key: "title", header: "Title", size: "flex" },
        { key: "verses", header: "Verses", kind: "mono", alignment: "trailing" },
      ]}
      toolbar={
        short.length ? (
          <ChipGroup label="Narrow the suras">
            <Chip
              selected={only}
              aria-pressed={only}
              count={short.length}
              onClick={() => setNarrowed(!only)}
            >
              Unfinished
            </Chip>
          </ChipGroup>
        ) : undefined
      }
    >
      {(only ? short : suras).map((s) => (
        <TableRow
          key={s.number}
          href={s.href}
          cells={{
            n: s.number,
            title: s.title,
            verses: s.held >= s.verses ? count(s.verses) : `${count(s.held)} of ${count(s.verses)}`,
          }}
        />
      ))}
    </Table>
  );
}
