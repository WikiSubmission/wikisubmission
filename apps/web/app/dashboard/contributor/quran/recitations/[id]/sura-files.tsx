"use client";

import { Chip, ChipGroup, Meter, Table, TableRow } from "@ws/ui";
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
 * A recitation's files by sura, read for what is still to add: each sura with a meter and its
 * count, the missing ones saying how many are left in the same quiet ink as the rest, since files
 * still to add are routine work and no exception, and one chip that narrows the list to the suras
 * not whole, with how many there are, gone once every sura is.
 */
export function SuraFiles({ suras }: { suras: SuraHeld[] }) {
  const [narrowed, setNarrowed] = useState(false);
  const short = suras.filter((s) => s.held < s.verses);
  const only = narrowed && short.length > 0;
  return (
    <Table
      label="Files by sura"
      columns={[
        { key: "sura", header: "Sura" },
        { key: "progress", header: "Files", size: "flex", wide: true },
        { key: "files", header: "", kind: "mono", alignment: "trailing" },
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
              Missing files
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
            sura: `${s.number}. ${s.title}`,
            progress: (
              <span className="block w-full">
                <Meter
                  label={`Sura ${s.number}, verses with a file`}
                  value={s.held}
                  max={s.verses}
                  surface="page"
                />
              </span>
            ),
            files:
              s.held >= s.verses ? `All ${count(s.verses)}` : `${count(s.verses - s.held)} to add`,
          }}
        />
      ))}
    </Table>
  );
}
