"use client";

import { CheckGlyph, Chip, ChipGroup, EmptyState, Grid, ThinkingStar, VStack } from "@ws/ui";
import { useState } from "react";
import { count, plural } from "../../../../../../lib/format";
import { DashboardSearch } from "../../../../_frame/dashboard-search";
import { FlowRow } from "../../../../_frame/flow";
import { Letters } from "../../letters";

/** A sura as a recitation holds it: how many of its verses have a file. */
export interface SuraHeld {
  number: number;
  /** Where its verses are managed one by one. */
  href: string;
  title: string;
  verses: number;
  held: number;
  /** Its file in Studio is being made now. */
  making: boolean;
}

/** Accents and case set aside, so a title is found however it is typed. */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

type Standing = "whole" | "begun" | "empty";
const LABELS: Record<Standing, string> = {
  whole: "Complete",
  begun: "In progress",
  empty: "No verses",
};
const standing = (s: SuraHeld): Standing =>
  s.held >= s.verses ? "whole" : s.held ? "begun" : "empty";

/**
 * A recitation's suras in the book's order, side by side so the whole of it is taken in at once,
 * each saying where it stands: a check once every verse has a file, a bar while some have, and
 * neither before the first. The chips count each standing and narrow to it, shown while there is more
 * than one, and a field finds a sura by its number or title.
 */
export function SuraFiles({ suras }: { suras: SuraHeld[] }) {
  const [only, setOnly] = useState<Standing | null>(null);
  const [sought, setSought] = useState("");
  const words = plain(sought);
  const kinds = (Object.keys(LABELS) as Standing[])
    .map((kind) => ({ kind, held: suras.filter((s) => standing(s) === kind).length }))
    .filter((k) => k.held);
  // Its last one may have been finished while the list was narrowed to it.
  const narrowed = kinds.length > 1 && kinds.some((k) => k.kind === only) ? only : null;
  const shown = suras.filter(
    (s) =>
      (!narrowed || standing(s) === narrowed) &&
      (/^\d+$/.test(words) ? String(s.number).startsWith(words) : plain(s.title).includes(words)),
  );
  return (
    <VStack spacing="md">
      <VStack spacing="sm">
        <DashboardSearch
          aria-label="Find a sura"
          placeholder="Find a sura"
          value={sought}
          onChange={setSought}
        />
        {kinds.length > 1 ? (
          <ChipGroup label="Narrow the suras">
            {kinds.map(({ kind, held }) => (
              <Chip
                key={kind}
                selected={narrowed === kind}
                aria-pressed={narrowed === kind}
                count={held}
                onClick={() => setOnly(narrowed === kind ? null : kind)}
              >
                {LABELS[kind]}
              </Chip>
            ))}
          </ChipGroup>
        ) : null}
      </VStack>
      {shown.length ? (
        <Grid as="ul" cols={3} base={1} spacing="xs">
          {shown.map((s) => {
            const at = standing(s);
            return (
              <FlowRow
                key={s.number}
                href={s.href}
                picture={<Letters>{s.number}</Letters>}
                title={s.title}
                note={
                  at === "whole"
                    ? plural(s.verses, "verse", "verses")
                    : at === "begun"
                      ? `${count(s.held)} of ${count(s.verses)}`
                      : `None of ${plural(s.verses, "verse", "verses")}`
                }
                {...(at === "begun" ? { progress: { value: s.held, max: s.verses } } : {})}
                actions={
                  s.making ? (
                    <ThinkingStar label={`Making sura ${s.number} for Studio`} />
                  ) : at === "whole" ? (
                    <CheckGlyph filled color="success" role="img" aria-label="Complete" />
                  ) : null
                }
              />
            );
          })}
        </Grid>
      ) : (
        <EmptyState>No sura by that name.</EmptyState>
      )}
    </VStack>
  );
}
