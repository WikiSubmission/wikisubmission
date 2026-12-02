"use client";

import {
  QIBLA_METHODS,
  type QiblaMethod,
  qiblaFor,
  qiblaMethod,
  qiblaOff,
  qiblaTurn,
} from "@ws/practices";
import {
  ArrowGlyph,
  Button,
  Card,
  EmptyState,
  HStack,
  Segmented,
  SegmentedItem,
  Sheet,
  Text,
  VStack,
} from "@ws/ui";
import { QIBLA } from "../../content/practices";
import type { ReaderCity } from "../../lib/practices";
import { useCompass } from "../../lib/practices/use-compass";

/** Facing it: within five degrees, as the app's nearest zone. */
const ALIGNED = 5;
/** Past ten degrees off, the words say which way to turn and how far. */
const SAYS_TURN = 10;

/** How near a heading stands, in the app's words (`Qibla.status`). */
const status = (off: number) => (off < ALIGNED ? QIBLA.facing : off < 30 ? QIBLA.close : QIBLA.far);

/**
 * Prayer direction, as the app's `QiblaView` names it, in a sheet: the qibla from the city, where
 * it lies and the city beneath; the method as chips, Worldwide first, the reader's pick kept in
 * this browser (until one is, the city's region decides); then on a phone the compass, an arrow
 * pointing at the Kaaba from where the phone is held (in the accent while it faces it, turning the
 * short way round), beside the status and the heading or, past ten degrees, which way to turn and
 * how far. iOS asks before it shares the heading, so there the compass starts from a tap. The web
 * has no map of its own, so the sheet has none.
 */
export function QiblaSheet({
  open,
  onClose,
  city,
  chosen,
  onChoose,
}: {
  open: boolean;
  onClose: () => void;
  city: ReaderCity;
  chosen: QiblaMethod | null;
  onChoose: (method: QiblaMethod) => void;
}) {
  const method = qiblaMethod(city, chosen);
  const qibla = qiblaFor(city, method);
  return (
    <Sheet open={open} onClose={onClose} title={QIBLA.title}>
      <VStack spacing="md">
        <VStack spacing="sm">
          <div>
            <Text font="heading">{QIBLA.short(qibla)}</Text>
            <Text font="subhead" color="tertiary">
              {city.label}
            </Text>
          </div>
          <Segmented aria-label="Method" className="self-start">
            {QIBLA_METHODS.map((each) => (
              <SegmentedItem
                key={each}
                as="button"
                selected={method === each}
                onClick={() => onChoose(each)}
              >
                {QIBLA.methods[each]}
              </SegmentedItem>
            ))}
          </Segmented>
        </VStack>
        {open ? <Pointer qibla={qibla} /> : null}
      </VStack>
    </Sheet>
  );
}

/**
 * Where the phone stands against the qibla, read as one live line by a screen reader. Mounted only
 * while the sheet is open, so the compass listens only then.
 */
function Pointer({ qibla }: { qibla: number }) {
  const compass = useCompass();
  if (compass.state === "reading") return null;
  if (compass.state === "none") return <EmptyState>{QIBLA.noCompass}</EmptyState>;
  if (compass.state === "denied") return <EmptyState>{QIBLA.denied}</EmptyState>;
  if (compass.state === "ask")
    return (
      <EmptyState
        action={
          <Button variant="primary" onClick={() => void compass.start()}>
            {QIBLA.start}
          </Button>
        }
      >
        {QIBLA.short(qibla)}
      </EmptyState>
    );
  const { heading } = compass;
  const off = heading === null ? null : qiblaOff(heading, qibla);
  const aligned = off !== null && off < ALIGNED;
  const turn = heading === null ? null : qiblaTurn(heading, qibla);
  const words = off === null ? QIBLA.finding : status(off);
  const detail =
    heading === null || off === null
      ? null
      : Math.floor(off) > SAYS_TURN && turn
        ? QIBLA.turn(turn, Math.floor(off))
        : QIBLA.heading(Math.floor(heading));
  // The glyph points east at rest, so a quarter turn back stands it at north before it turns.
  const angle = (heading === null ? 0 : qibla - compass.turned) - 90;
  return (
    <Card aria-live="polite" aria-atomic>
      <HStack spacing="md">
        <ArrowGlyph
          aria-hidden
          color={aligned ? "accent" : "primary"}
          className="size-hit motion-safe:transition-transform motion-safe:duration-fast motion-safe:ease-linear"
          style={{ transform: `rotate(${angle}deg)` }}
        />
        <VStack spacing="xs">
          <Text font="heading" color={aligned ? "accent" : "primary"}>
            {words}
          </Text>
          {detail ? (
            <Text font="subhead" color="tertiary" className="tabular-nums">
              {detail}
            </Text>
          ) : null}
        </VStack>
      </HStack>
    </Card>
  );
}
