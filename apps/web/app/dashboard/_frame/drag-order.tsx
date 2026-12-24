"use client";

import { ArrowGlyph, GlyphButton, GripGlyph } from "@ws/ui";
import {
  type DragEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { tried } from "../../../lib/dashboard/refusals";
import { useEditAccess } from "./edit-access";

/**
 * One run of records dragged into place: a grip starts the drag, the row in hand fades, the one
 * it is over takes the fill as the place it will land, and the order is saved as it lands, going
 * back with the reason if the save fails. `rows` come in their saved order; `shape` names what
 * makes them differ (an id, a place, a name), so the order is taken afresh when the records
 * themselves change rather than whenever a caller hands over a new array. From the keyboard, the
 * arrow keys on a grip move its row one place up or down and save as a drop does; the grip keeps
 * the focus and says where the row now stands. A finger drags too: the browser's own drag never
 * starts from a touch, so the grip follows the pointer itself, the row under the finger the place
 * it will land, and lets go where the finger lifts. A record too tall to drag, a section with a list
 * of its own, takes `arrows` at the end of its heading in place of a grip. Every order set by hand in
 * the dashboard takes it, and a grip shows on a record that is alone too, so lists beside each other
 * line up.
 */
export function useDragOrder<T extends { id: string }>(
  rows: T[],
  {
    shape,
    name,
    save,
  }: {
    shape: string;
    /** What the grip's label calls a record: "Drag Nasheed into place". */
    name: (row: T) => string;
    /** Saves the whole order, answering with why it was not saved, or null. */
    save: (ids: string[]) => Promise<string | null>;
  },
) {
  // Where the viewer may only read (`EditGate`), the rows keep their order and no grip shows.
  const access = useEditAccess();
  const [ordered, setOrdered] = useState(rows);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const [pending, start] = useTransition();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `shape` stands for `rows`
  useEffect(() => {
    if (!pending) setOrdered(rows);
  }, [shape, pending]);
  // The grip the arrow keys moved, focused again once its row has been put in its new place.
  const held = useRef<HTMLElement | null>(null);
  const [said, setSaid] = useState<{ id: string; words: string } | null>(null);
  // A drag by touch or pen, held by the grip while the finger is down, so the browser's own drag
  // (which Safari starts from a long press) does not begin over it.
  const touching = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs as the order changes
  useEffect(() => {
    const grip = held.current;
    held.current = null;
    if (!grip) return;
    if (document.activeElement !== grip) grip.focus();
    // A section moved past a long one is followed to where it now stands.
    grip.scrollIntoView({ block: "nearest" });
  }, [ordered]);
  /** Shows the new order at once and saves it, going back with the reason if the save fails. */
  const settle = (next: T[]) => {
    const prior = ordered;
    setOrdered(next);
    setDragging(null);
    setOver(null);
    setWhy("");
    start(async () => {
      const refused = await tried(save(next.map((r) => r.id)));
      if (refused) {
        setOrdered(prior);
        setWhy(refused);
        setSaid(null);
      }
    });
  };
  const dropOn = (target: string) => {
    if (!dragging || dragging === target) return;
    const next = [...ordered];
    const from = next.findIndex((r) => r.id === dragging);
    const to = next.findIndex((r) => r.id === target);
    const [moved] = next.splice(from, 1);
    if (!moved) return;
    next.splice(to, 0, moved);
    setSaid(null);
    settle(next);
  };
  /** One place up or down, from the arrow keys on a grip or from `arrows`. */
  const step = (row: T, by: -1 | 1, grip: HTMLElement) => {
    const from = ordered.findIndex((r) => r.id === row.id);
    const to = from + by;
    if (from < 0 || to < 0 || to >= ordered.length) return;
    const next = [...ordered];
    next.splice(from, 1);
    next.splice(to, 0, row);
    held.current = grip;
    setSaid({ id: row.id, words: `${name(row)}, ${to + 1} of ${next.length}` });
    settle(next);
  };
  /** The row under a finger, by the mark `target` leaves on each row; null between rows. */
  const under = (e: PointerEvent<HTMLElement>) =>
    document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-order-id]")
      ?.dataset.orderId ?? null;
  const grip = (row: T) =>
    access ? (
      <>
        <GlyphButton
          aria-label={`Drag ${name(row)} into place`}
          aria-keyshortcuts="ArrowUp ArrowDown"
          draggable
          // The page must not scroll under a finger on the grip, or no drag could start.
          className="cursor-grab touch-none"
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            step(row, e.key === "ArrowUp" ? -1 : 1, e.currentTarget);
          }}
          onPointerDown={(e) => {
            if (e.pointerType === "mouse") return;
            touching.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(row.id);
            setOver(null);
          }}
          onPointerMove={(e) => {
            if (!touching.current) return;
            const id = under(e);
            if (id !== over) setOver(id);
          }}
          onPointerUp={(e) => {
            if (!touching.current) return;
            touching.current = false;
            const id = under(e);
            if (id && id !== row.id) dropOn(id);
            else {
              setDragging(null);
              setOver(null);
            }
          }}
          onPointerCancel={() => {
            // A mouse's pointer is cancelled as the browser's own drag begins, which is the drag
            // starting, not ending: cleared here, the row in hand was forgotten and nothing landed.
            if (!touching.current) return;
            touching.current = false;
            setDragging(null);
            setOver(null);
          }}
          onDragStart={(e) => {
            if (touching.current) {
              e.preventDefault();
              return;
            }
            e.dataTransfer.effectAllowed = "move";
            // Firefox starts no drag without data set.
            e.dataTransfer.setData("text/plain", row.id);
            setDragging(row.id);
          }}
          onDragEnd={() => {
            setDragging(null);
            setOver(null);
          }}
        >
          <GripGlyph color="tertiary" />
        </GlyphButton>
        <span className="sr-only" aria-live="polite">
          {said?.id === row.id ? said.words : ""}
        </span>
      </>
    ) : null;
  /** Up and down, for a section, at the end of its heading. Nothing where there is one section. */
  const arrows = (row: T) => {
    if (!access || ordered.length < 2) return null;
    const at = ordered.findIndex((r) => r.id === row.id);
    const arrow = (by: -1 | 1) => {
      const word = by < 0 ? "up" : "down";
      return (
        <GlyphButton
          variant="glass"
          aria-label={`Move ${name(row)} ${word}`}
          title={`Move ${word}`}
          disabled={at + by < 0 || at + by >= ordered.length}
          className="disabled:pointer-events-none disabled:opacity-disabled"
          onClick={(e) => {
            const pressed = e.currentTarget;
            // At either end the arrow pressed has nowhere left to go, so the other takes the focus.
            const beyond = at + by * 2;
            const other = by < 0 ? pressed.nextElementSibling : pressed.previousElementSibling;
            const ends = beyond < 0 || beyond >= ordered.length;
            step(row, by, ends && other instanceof HTMLElement ? other : pressed);
          }}
        >
          <ArrowGlyph aria-hidden className={by < 0 ? "-rotate-90" : "rotate-90"} />
        </GlyphButton>
      );
    };
    return (
      <>
        {arrow(-1)}
        {arrow(1)}
        <span className="sr-only" aria-live="polite">
          {said?.id === row.id ? said.words : ""}
        </span>
      </>
    );
  };
  const target = (id: string) => ({
    "data-order-id": id,
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (!dragging) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (over !== id) setOver(id);
    },
    onDragLeave: () => {
      if (over === id) setOver(null);
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      e.preventDefault();
      dropOn(id);
    },
  });
  /** Whether a row is the place a drag will land. */
  const landing = (id: string) => over === id && dragging !== id;
  return { ordered, dragging, over, why, grip, arrows, target, landing };
}
