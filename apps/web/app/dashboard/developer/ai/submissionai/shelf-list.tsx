"use client";

import { HStack, Pill, Select, Switch, Table, TableRow, Text, VStack } from "@ws/ui";
import { useState, useTransition } from "react";
import { Failure } from "../../../../../components/failure";
import { tried } from "../../../../../lib/dashboard/refusals";
import { count } from "../../../../../lib/format";
import { setShelfAi } from "../actions";
import type { AiShelf } from "../reads";
import { WEIGHTS } from "../state";
import { MarkedName } from "./marked-name";

/**
 * The Library as the assistant reads it: each section with its series as the Shelves board has
 * them, each row what the AI library holds of the shelf (its works and passages, and a pill
 * beside the name for works that could not be indexed), whether it is in answers, and how much
 * it counts. The switches and weights are the shelves' own, so what the Library is arranged by
 * is what answers are weighed by; a series without a weight counts as its section does.
 */
export function ShelfList({ shelves, editable }: { shelves: AiShelf[]; editable: boolean }) {
  const sections = shelves.filter((s) => !s.parent_id);
  return (
    <VStack spacing="lg">
      {sections.map((section) => {
        const series = shelves.filter((s) => s.parent_id === section.id);
        const rows = series.length ? series : [section];
        const off = !section.ai_enabled;
        return (
          <VStack
            key={section.id}
            as="section"
            aria-labelledby={`shelves-${section.slug}`}
            spacing="sm"
          >
            <HStack wrap>
              <Text as="h2" id={`shelves-${section.slug}`} font="heading">
                {section.title}
              </Text>
              {series.length ? (
                // The section's own switch and weight, at its heading's trailing end, where the
                // Shelves board keeps a section's controls; each series has its own in its row.
                <HStack spacing="sm" className="ms-auto">
                  <Answers
                    id={section.id}
                    title={section.title}
                    enabled={section.ai_enabled}
                    editable={editable}
                  />
                  <Weight
                    id={section.id}
                    title={section.title}
                    weight={section.ai_weight === null ? null : Number(section.ai_weight)}
                    editable={editable}
                    section
                  />
                </HStack>
              ) : null}
            </HStack>
            <Table
              label={section.title}
              columns={[
                { key: "shelf", header: series.length ? "Series" : "Shelf", name: true },
                { key: "works", header: "Works", kind: "mono", alignment: "trailing", wide: true },
                {
                  key: "passages",
                  header: "Passages",
                  kind: "mono",
                  alignment: "trailing",
                  wide: true,
                },
                { key: "weight", header: "Weight", kind: "control", size: "fit" },
                {
                  key: "answers",
                  header: "In answers",
                  kind: "control",
                  size: "fit",
                  alignment: "trailing",
                },
              ]}
              empty="No works yet."
            >
              {rows.map((s) => (
                <TableRow
                  key={s.id}
                  {...(off ? { className: "opacity-disabled" } : {})}
                  cells={{
                    shelf: (
                      <MarkedName name={s.title}>
                        {Number(s.failed) ? (
                          <Pill size="small" tone="danger" className="shrink-0">
                            {count(Number(s.failed))} not indexed
                          </Pill>
                        ) : null}
                      </MarkedName>
                    ),
                    works: count(Number(s.documents)),
                    passages: count(Number(s.passages)),
                    answers: (
                      <Answers
                        id={s.id}
                        title={s.title}
                        enabled={s.ai_enabled}
                        editable={editable}
                      />
                    ),
                    weight: (
                      <Weight
                        id={s.id}
                        title={s.title}
                        weight={s.ai_weight === null ? null : Number(s.ai_weight)}
                        editable={editable}
                        section={s.id === section.id}
                      />
                    ),
                  }}
                />
              ))}
            </Table>
          </VStack>
        );
      })}
    </VStack>
  );
}

/** Whether a shelf's works are in answers: the system's switch, saving at once. */
function Answers({
  id,
  title,
  enabled,
  editable,
  className,
}: {
  id: string;
  title: string;
  enabled: boolean;
  editable: boolean;
  className?: string;
}) {
  const [shown, setShown] = useState(enabled);
  const [why, setWhy] = useState("");
  const [pending, start] = useTransition();
  return (
    <HStack spacing="xs" className={className ? `${className} justify-end` : "justify-end"}>
      {why ? <Failure why={why} /> : null}
      <Switch
        aria-label={`${title} in answers`}
        checked={shown}
        disabled={!editable || pending}
        onChange={(next) => {
          const prior = shown;
          setShown(next);
          setWhy("");
          start(async () => {
            const refused = await tried(setShelfAi(id, { enabled: next }));
            if (refused) {
              setShown(prior);
              setWhy(refused);
            }
          });
        }}
      />
    </HStack>
  );
}

const INHERIT = "section";

/**
 * How much a shelf counts in answers, chosen from the named weights; a series may count as its
 * section does, which is the default.
 */
function Weight({
  id,
  title,
  weight,
  editable,
  section,
}: {
  id: string;
  title: string;
  /** Null: a series counting as its section does. */
  weight: number | null;
  editable: boolean;
  /** The row is a section itself, which has nothing to inherit from. */
  section: boolean;
}) {
  const [shown, setShown] = useState<number | null>(weight);
  const [why, setWhy] = useState("");
  const [pending, start] = useTransition();
  const current = shown ?? (section ? 1 : null);
  const weights =
    current === null || WEIGHTS.some((w) => w.value === current)
      ? WEIGHTS
      : [...WEIGHTS, { value: current, label: String(current) }].sort((a, b) => a.value - b.value);
  const choose = (raw: string) => {
    const next = raw === INHERIT ? null : Number(raw);
    const prior = shown;
    setShown(next);
    setWhy("");
    start(async () => {
      const refused = await tried(
        setShelfAi(id, next === null ? { inherit: true } : { weight: next }),
      );
      if (refused) {
        setShown(prior);
        setWhy(refused);
      }
    });
  };
  return (
    <HStack spacing="xs">
      {why ? <Failure why={why} /> : null}
      <Select
        aria-label={`${title} weight in answers`}
        value={shown === null ? (section ? "1" : INHERIT) : String(shown)}
        disabled={!editable || pending}
        onChange={(e) => choose(e.target.value)}
      >
        {section ? null : <option value={INHERIT}>As the section</option>}
        {weights.map((w) => (
          <option key={w.value} value={String(w.value)}>
            {w.label}
          </option>
        ))}
      </Select>
    </HStack>
  );
}
