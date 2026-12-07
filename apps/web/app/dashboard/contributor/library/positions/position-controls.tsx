"use client";

import type { Row } from "@ws/db";
import {
  Button,
  EmptyState,
  FieldDialog,
  HStack,
  Input,
  Pill,
  PlusGlyph,
  Select,
  Table,
  TableRow,
  Text,
  TextArea,
  TextLink,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { EditOnly } from "../../../_frame/edit-access";
import { RecordFacts, type RecordField } from "../../../_frame/record-facts";
import { SegmentedFact } from "../../../_frame/segmented-fact";
import {
  addEvidence,
  addPosition,
  removeEvidence,
  savePosition,
  setPositionState,
} from "../actions/positions";
import { partHref, positionHref } from "../links";
import { STATE_LABELS, STATES, VOICE_LABELS, VOICES, type Voice } from "./filters";

type Position = Row<"ai_positions">;

const FIELDS: Array<RecordField<Position & { workTitle: string }>> = [
  {
    key: "statement",
    label: "Statement",
    value: (p) => p.statement,
    edit: { field: { kind: "paragraph", maxLength: 600 } },
  },
  {
    key: "voice",
    label: "Voice",
    value: (p) => p.voice,
    shown: (p) => VOICE_LABELS[p.voice as Voice] ?? p.voice,
    edit: {
      field: { kind: "choice", options: VOICES.map((v) => ({ value: v, label: VOICE_LABELS[v] })) },
    },
  },
  { key: "state", label: "State", value: (p) => p.state },
  { key: "work", label: "Work", value: (p) => p.workTitle },
  {
    key: "model",
    label: "Drafted by",
    value: (p) => p.model,
    shown: (p) => (p.model ? p.model : "A person"),
  },
];

/**
 * A position's facts: the statement and its voice, which a contributor changes in the dialog;
 * the state, which an admin sets in the row and which needs a quote the text holds to approve;
 * the work and who drafted it.
 */
export function PositionFacts({
  position,
  workTitle,
  admin,
}: {
  position: Position;
  workTitle: string;
  admin: boolean;
}) {
  const router = useRouter();
  return (
    <RecordFacts
      label="Position"
      fields={FIELDS}
      record={{ ...position, workTitle }}
      editable
      save={async (key, next) => {
        const why = await savePosition(position.id, position.revision, key, next);
        if (!why) router.refresh();
        return why;
      }}
      custom={{
        state: (
          <SegmentedFact
            label="State"
            value={position.state}
            options={STATES.map((s) => ({ value: s, label: STATE_LABELS[s] }))}
            editable={admin}
            save={async (next) => {
              const why = await setPositionState(position.id, position.revision, next);
              if (!why) router.refresh();
              return why;
            }}
          />
        ),
      }}
    />
  );
}

/** What a quote's state says beside it: nothing while the text holds it. */
function evidenceMark(state: string) {
  if (state === "valid") return null;
  return (
    <Pill size="small" tone={state === "invalid" ? "danger" : "quiet"}>
      {state === "invalid" ? "Not in the text" : "Checking"}
    </Pill>
  );
}

/**
 * The quotes that support a position, each with where it sits in the work (a link to the part,
 * for a work with its own text), its voice as a quiet pill where it is not his, whether the text
 * still holds it, and Remove, which asks first.
 */
export function EvidenceList({
  position,
  work,
  evidence,
}: {
  position: string;
  work: { id: string; document: boolean } | null;
  evidence: ReadonlyArray<Row<"ai_position_evidence">>;
}) {
  const router = useRouter();
  const [removing, setRemoving] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!evidence.length)
    return (
      <EmptyState action={<AddEvidence position={position} />}>
        No quote supports it yet, so it cannot be approved.
      </EmptyState>
    );
  return (
    <VStack spacing="xs">
      <Table
        label="Evidence"
        head={false}
        columns={[
          // The quote takes the room, on a phone too; its place is short enough to stay beside it.
          { key: "quote", header: "Quote", size: "grow", wrap: true },
          { key: "where", header: "Where", size: "fit" },
          { key: "state", header: "", kind: "control", size: "fit" },
          { key: "remove", header: "", kind: "control", size: "fit" },
        ]}
      >
        {evidence.map((e) => (
          <TableRow
            key={e.id}
            cells={{
              quote: (
                <HStack as="span" spacing="xs" wrap>
                  <Text as="span">{`“${e.quote}”`}</Text>
                  {e.voice !== "khalifa" ? (
                    <Pill size="small">{VOICE_LABELS[e.voice as Voice] ?? e.voice}</Pill>
                  ) : null}
                </HStack>
              ),
              where:
                work && !work.document ? (
                  <TextLink href={partHref(work.id, e.part)}>{e.location}</TextLink>
                ) : (
                  e.location
                ),
              state: evidenceMark(e.state),
              remove: (
                <EditOnly>
                  <Button
                    size="small"
                    destructive
                    aria-label={`Remove the quote at ${e.location}`}
                    onClick={() => {
                      setWhy(null);
                      setRemoving(e.id);
                    }}
                  >
                    Remove
                  </Button>
                </EditOnly>
              ),
            }}
          />
        ))}
      </Table>
      <FieldDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Remove quote"
        note="The quote no longer supports the position."
        saveLabel="Remove"
        destructive
        busy={pending}
        error={why}
        onSave={() =>
          start(async () => {
            if (!removing) return;
            const refused = await removeEvidence(removing).catch(() => "Not removed.");
            setWhy(refused);
            if (!refused) {
              setRemoving(null);
              router.refresh();
            }
          })
        }
      />
    </VStack>
  );
}

/**
 * Add a quote: the number of the part it is in, its words as the text has them, and whose voice
 * it is. Kept only if the part holds it word for word, which the save checks.
 */
export function AddEvidence({ position, glyph = false }: { position: string; glyph?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [part, setPart] = useState("");
  const [quote, setQuote] = useState("");
  const [voice, setVoice] = useState<Voice>("khalifa");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const begin = () => {
    setPart("");
    setQuote("");
    setVoice("khalifa");
    setWhy(null);
    setOpen(true);
  };
  // The number is the one the work's text lists a part by, which counts from one.
  const ready = /^[1-9]\d*$/.test(part.trim()) && quote.trim().length > 0;
  return (
    <EditOnly>
      {glyph ? (
        <Button size="small" onClick={begin}>
          <PlusGlyph aria-hidden />
          Add quote
        </Button>
      ) : (
        <Button onClick={begin}>Add a quote</Button>
      )}
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Add a quote"
        note="The part's number is beside it on the work's text (Part 12), and the words must be there as the text has them."
        saveLabel="Add"
        canSave={ready}
        busy={pending}
        error={why}
        onSave={() =>
          start(async () => {
            const refused = await addEvidence(position, Number(part) - 1, quote, voice).catch(
              () => "Not added.",
            );
            if (refused) setWhy(refused);
            else {
              setOpen(false);
              router.refresh();
            }
          })
        }
      >
        <Input
          aria-label="Part"
          placeholder="Part number"
          inputMode="numeric"
          data-autofocus
          value={part}
          disabled={pending}
          onChange={(e) => setPart(e.target.value)}
        />
        <TextArea
          aria-label="Quote"
          placeholder="The words, as the text has them"
          maxLength={1000}
          value={quote}
          disabled={pending}
          onChange={(e) => setQuote(e.target.value)}
        />
        <Select
          aria-label="Voice"
          className="self-start"
          value={voice}
          disabled={pending}
          onChange={(e) => setVoice(VOICES.find((v) => v === e.target.value) ?? "khalifa")}
        >
          {VOICES.map((v) => (
            <option key={v} value={v}>
              {VOICE_LABELS[v]}
            </option>
          ))}
        </Select>
      </FieldDialog>
    </EditOnly>
  );
}

/**
 * A work's positions, on its sheet: each statement with its state as a quiet pill where it is not
 * approved, opening the position; and the way to write one, which arrives proposed and takes its
 * quotes on its own sheet.
 */
export function WorkPositions({
  work,
  positions,
}: {
  work: string;
  positions: ReadonlyArray<Pick<Position, "id" | "statement" | "state">>;
}) {
  return positions.length ? (
    <Table
      label="Positions"
      head={false}
      columns={[
        { key: "statement", header: "Statement", name: true, wrap: true },
        { key: "state", header: "", kind: "control", size: "fit" },
      ]}
    >
      {positions.map((p) => (
        <TableRow
          key={p.id}
          href={positionHref(p.id)}
          cells={{
            statement: p.statement,
            state:
              p.state === "approved" ? null : (
                <Pill size="small">
                  {STATE_LABELS[p.state as (typeof STATES)[number]] ?? p.state}
                </Pill>
              ),
          }}
        />
      ))}
    </Table>
  ) : (
    <EmptyState action={<AddPosition work={work} />}>No position is drawn from it yet.</EmptyState>
  );
}

/** Write a position for a work: one statement, in plain words; the quotes come on its sheet. */
export function AddPosition({ work, glyph = false }: { work: string; glyph?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [statement, setStatement] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <EditOnly>
      {glyph ? (
        <Button
          size="small"
          onClick={() => {
            setStatement("");
            setWhy(null);
            setOpen(true);
          }}
        >
          <PlusGlyph aria-hidden />
          Write a position
        </Button>
      ) : (
        <Button
          onClick={() => {
            setStatement("");
            setWhy(null);
            setOpen(true);
          }}
        >
          Write a position
        </Button>
      )}
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Write a position"
        note="One sentence of what the work says is so, commands or teaches. Its quotes come next, on its sheet."
        saveLabel="Write"
        canSave={statement.trim().length > 0}
        busy={pending}
        error={why}
        onSave={() =>
          start(async () => {
            const result = await addPosition(work, statement).catch(() => ({
              error: "Not written.",
            }));
            if ("error" in result) setWhy(result.error ?? "Not written.");
            else {
              setOpen(false);
              router.push(result.href);
            }
          })
        }
      >
        <TextArea
          aria-label="Statement"
          placeholder="The Quran is the only source of religious law."
          data-autofocus
          maxLength={600}
          value={statement}
          disabled={pending}
          onChange={(e) => setStatement(e.target.value)}
        />
      </FieldDialog>
    </EditOnly>
  );
}
