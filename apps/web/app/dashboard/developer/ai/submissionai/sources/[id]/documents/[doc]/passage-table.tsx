"use client";

import { SearchField, Table, TableRow, Text, VStack } from "@ws/ui";
import { useState } from "react";
import { count } from "../../../../../../../../../lib/format";

interface Passage {
  id: string;
  position: number;
  locator: string;
  body: string;
  quality: number;
}

/**
 * A document's passages in order, every one of them: where each is, its opening words, and its
 * quality. Words find a passage; a row opens to the whole of it.
 */
export function PassageTable({ passages }: { passages: Passage[] }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = passages.filter((p) => !needle || p.body.toLowerCase().includes(needle));
  return (
    <Table
      label="Passages"
      expandable
      columns={[
        { key: "at", header: "Where", kind: "mono" },
        { key: "body", header: "Passage", name: true },
        { key: "quality", header: "Quality", kind: "mono", alignment: "trailing", wide: true },
      ]}
      toolbar={
        passages.length > 8 ? (
          <VStack width="sheet" className="w-full">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Find words in a passage"
              aria-label="Find words in a passage"
            />
          </VStack>
        ) : null
      }
      {...(needle ? { footer: `${count(shown.length)} of ${count(passages.length)}` } : {})}
      empty={passages.length ? "No passage has those words." : "No passages yet."}
    >
      {shown.map((p) => (
        <TableRow
          key={p.id}
          cells={{
            at: p.locator || String(p.position + 1),
            body: (
              <Text as="span" font="subhead">
                {p.body}
              </Text>
            ),
            quality: p.quality,
          }}
          detail={
            <Text color="primary" className="whitespace-pre-line">
              {p.body}
            </Text>
          }
        />
      ))}
    </Table>
  );
}
