"use client";

import { Chip, ChipGroup, Table, TableRow, VStack } from "@ws/ui";
import { useState } from "react";
import { count } from "../../../../../../lib/format";
import { DashboardSearch } from "../../../../_frame/dashboard-search";

/** A sura as a recitation holds it: how many of its verses have a file. */
export interface SuraHeld {
  number: number;
  /** Where its verses are managed one by one. */
  href: string;
  title: string;
  verses: number;
  held: number;
}

/** Accents and case set aside, so a title is found however it is typed. */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/**
 * A recitation's files by sura, read for what is still to add: each sura with how many of its
 * verses have a file, in the same quiet ink whole or not, since files still to add are routine work
 * and no exception, and one chip that narrows the list to the suras not whole, with how many there
 * are, gone once every sura is. A field finds a sura by its number or title. A language's suras read
 * the same way.
 */
export function SuraFiles({ suras }: { suras: SuraHeld[] }) {
  const [narrowed, setNarrowed] = useState(false);
  const short = suras.filter((s) => s.held < s.verses);
  const only = narrowed && short.length > 0;
  const [sought, setSought] = useState("");
  const words = plain(sought);
  const shown = (only ? short : suras).filter((s) =>
    /^\d+$/.test(words) ? String(s.number).startsWith(words) : plain(s.title).includes(words),
  );
  return (
    <Table
      label="Files by sura"
      empty="No sura by that name."
      columns={[
        { key: "n", header: "Sura", kind: "mono" },
        { key: "title", header: "Title" },
        { key: "verses", header: "Verses", kind: "mono", alignment: "trailing" },
      ]}
      toolbar={
        <VStack className="w-full" spacing="sm" alignment="leading">
          <DashboardSearch
            aria-label="Find a sura"
            placeholder="Find a sura"
            value={sought}
            onChange={setSought}
          />
          {short.length ? (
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
          ) : null}
        </VStack>
      }
    >
      {shown.map((s) => (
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
