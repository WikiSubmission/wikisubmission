"use client";

import { Chip, ChipGroup, CoverLink, Shelf, VStack } from "@ws/ui";
import { useState } from "react";
import { placedTone, SUBJECT_TILES } from "../lib/quran/chapter-tile";
import type { SubjectTile } from "./book-shelves";

/** Up to three rows, as the Chapters stand, while each holds at least this many. */
const ROWS = 3;
const LEAST_A_ROW = 6;

/**
 * Explore's subjects in rows that scroll as one: every kind drawn together in an order of chance,
 * with the kinds as chips after it, All chosen first. A kind's chip narrows the rows to that
 * kind's subjects. The tiles are the app's: wide (`large`, as its `tiles` shelf), at the tile's
 * shape, the name at the heading's size, which a long word (Homosexuality) fits whole only at
 * that width. Tones run by place in the rows (`placedTone`), All in the topics' turn and a kind
 * in its own, so no two neighbors match.
 */
export function SubjectChoice({
  kinds,
  lists,
}: {
  kinds: ReadonlyArray<{ kind: string; label: string }>;
  lists: Record<string, SubjectTile[]>;
}) {
  const [chosen, setChosen] = useState("all");
  const shown = lists[chosen] ?? lists.all ?? [];
  const label = kinds.find((k) => k.kind === chosen)?.label ?? "Explore";
  const rows = Math.max(1, Math.min(ROWS, Math.floor(shown.length / LEAST_A_ROW)));
  const cols = Math.ceil(shown.length / rows);
  const tones =
    chosen in SUBJECT_TILES
      ? SUBJECT_TILES[chosen as keyof typeof SUBJECT_TILES].tones
      : SUBJECT_TILES.topic.tones;
  return (
    <VStack spacing="md">
      {kinds.length > 1 ? (
        <ChipGroup label="Show">
          {[{ kind: "all", label: "All" }, ...kinds].map((k) => (
            <Chip
              key={k.kind}
              selected={chosen === k.kind}
              aria-pressed={chosen === k.kind}
              onClick={() => setChosen(k.kind)}
            >
              {k.label}
            </Chip>
          ))}
        </ChipGroup>
      ) : null}
      <Shelf key={chosen} label={label} size="large" rows={rows} fade>
        {shown.map((t, i) => (
          <CoverLink
            key={t.slug}
            href={t.href}
            title={t.title}
            seed={t.seed}
            kind={t.pattern}
            tone={placedTone(tones, i, cols)}
            shape="card"
            className="aspect-tile"
          />
        ))}
      </Shelf>
    </VStack>
  );
}
