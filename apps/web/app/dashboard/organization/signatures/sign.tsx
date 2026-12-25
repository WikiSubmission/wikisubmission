"use client";

import { Button, FieldDialog, HStack, Input, Text, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { type PointerEvent, useId, useRef, useState, useTransition } from "react";
import { MARK_BOX } from "../../../../components/signature-mark";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { MoreMenu } from "../../_frame/more-menu";
import { clearSignatures, signDocument } from "./actions";

type Point = readonly [x: number, y: number];

/** A stroke as path words, to one decimal: a move to its first point, then lines. */
const words = (stroke: readonly Point[]) =>
  stroke.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
/** A dot has one point; a line to itself draws it with the round cap. */
const path = (strokes: readonly (readonly Point[])[]) =>
  strokes.map((s) => (s.length === 1 ? words([...s, ...s]) : words(s))).join(" ");

const today = () => {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
};

/**
 * Where a signature is drawn, with a pointer, a finger or a pen: each stroke a line in the ink of
 * the page, measured in the mark's own box whatever size the pad stands at.
 */
function Pad({
  strokes,
  onChange,
  disabled,
}: {
  strokes: readonly (readonly Point[])[];
  onChange: (strokes: readonly (readonly Point[])[]) => void;
  disabled: boolean;
}) {
  const drawing = useRef(false);
  const at = (e: PointerEvent<SVGSVGElement>): Point => {
    const box = e.currentTarget.getBoundingClientRect();
    const clamp = (n: number, most: number) => Math.min(most, Math.max(0, n));
    return [
      clamp(((e.clientX - box.left) / box.width) * MARK_BOX.width, MARK_BOX.width),
      clamp(((e.clientY - box.top) / box.height) * MARK_BOX.height, MARK_BOX.height),
    ];
  };
  return (
    <svg
      role="img"
      aria-label="Signature"
      viewBox={`0 0 ${MARK_BOX.width} ${MARK_BOX.height}`}
      className="w-full touch-none rounded-row border border-hairline-2 bg-inset"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      onPointerDown={(e) => {
        if (disabled) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drawing.current = true;
        onChange([...strokes, [at(e)]]);
      }}
      onPointerMove={(e) => {
        if (!drawing.current) return;
        const last = strokes.at(-1) ?? [];
        onChange([...strokes.slice(0, -1), [...last, at(e)]]);
      }}
      onPointerUp={() => {
        drawing.current = false;
      }}
      onPointerCancel={() => {
        drawing.current = false;
      }}
    >
      <path d={path(strokes)} />
    </svg>
  );
}

/**
 * The director's own signature on a document's text as it stands: Sign opens a card to draw the
 * signature and give its day, today unless changed. One who has signed may sign again, which
 * replaces theirs. A refusal is said in the card.
 */
export function Sign({
  document,
  title,
  signed,
}: {
  document: string;
  title: string;
  signed: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [strokes, setStrokes] = useState<readonly (readonly Point[])[]>([]);
  const [day, setDay] = useState(today);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dayField = useId();
  const begin = () => {
    setStrokes([]);
    setDay(today());
    setWhy(null);
    setOpen(true);
  };
  const save = () =>
    start(async () => {
      const failed = await signDocument(document, path(strokes), day).catch(() => NOT_SAVED_SHORT);
      setWhy(failed);
      if (!failed) {
        setOpen(false);
        router.refresh();
      }
    });
  return (
    <>
      <Button
        variant={signed ? "glass" : "primary"}
        onClick={begin}
        aria-label={`Sign the ${title}`}
      >
        {signed ? "Sign again" : "Sign"}
      </Button>
      <FieldDialog
        open={open}
        onClose={() => {
          if (!pending) setOpen(false);
        }}
        title={`Sign the ${title}`}
        note="Draw your signature, and give the day you sign."
        onSave={save}
        canSave={strokes.length > 0 && day !== ""}
        busy={pending}
        error={why}
        saveLabel="Sign"
      >
        <VStack spacing="sm">
          <Pad strokes={strokes} onChange={setStrokes} disabled={pending} />
          <HStack spacing="sm" className="justify-between">
            <HStack spacing="sm">
              <Text as="label" htmlFor={dayField} font="label-sm">
                Date
              </Text>
              <Input
                id={dayField}
                type="date"
                value={day}
                disabled={pending}
                onChange={(e) => setDay(e.target.value)}
              />
            </HStack>
            <Button
              variant="glass"
              size="small"
              disabled={pending || strokes.length === 0}
              onClick={() => setStrokes([])}
            >
              Clear
            </Button>
          </HStack>
        </VStack>
      </FieldDialog>
    </>
  );
}

/** Clears every signature of a document, after asking: the directors then sign afresh. */
export function RemoveAll({ document, title }: { document: string; title: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const remove = () =>
    start(async () => {
      const failed = await clearSignatures(document).catch(() => NOT_SAVED_SHORT);
      setWhy(failed);
      if (!failed) {
        setOpen(false);
        router.refresh();
      }
    });
  return (
    <>
      <MoreMenu
        variant="glass"
        label={`More for the ${title}`}
        items={[
          {
            title: "Remove all signatures",
            destructive: true,
            onSelect: () => {
              setWhy(null);
              setOpen(true);
            },
          },
        ]}
      />
      <FieldDialog
        open={open}
        onClose={() => {
          if (!pending) setOpen(false);
        }}
        title="Remove all signatures"
        note={`Every director's signature of the ${title} is removed, and each signs again.`}
        onSave={remove}
        destructive
        busy={pending}
        error={why}
        saveLabel="Remove all"
      />
    </>
  );
}
