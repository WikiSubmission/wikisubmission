"use client";

import {
  followedBy,
  isResung,
  keptOf,
  LEAST_SECONDS,
  playedAlike,
  singsAlike,
} from "@ws/db/contract";
import { Button, Chip, clock, HStack, InPlaceText, PlayButton, Text, Unfold, VStack } from "@ws/ui";
import { useState } from "react";
import { tried } from "../../../../lib/dashboard/refusals";
import { useFlow, useRecording } from "../../_frame/flow";
import { followPart, keepRecorded, recordAgain, recordFrom, setTakePart } from "./actions";
import { directionOf, type Field, fitOf, type Section, stretchOf } from "./music";
import type { Piece, Take, TrackRecord } from "./reads";

/** Hears one part of a take alone, wherever its words stand. */
export function PlayPart({ take, at }: { take: Take; at: number }) {
  const { from, to } = stretchOf(take.parts, at, take.seconds);
  const { on, until, stretch } = useRecording(take.src ? { id: take.id, src: take.src } : null);
  const name = take.parts[at]?.name ?? "";
  if (!take.src) return null;
  return (
    <PlayButton
      playing={on && until === to}
      onClick={() => stretch(from, to)}
      label={`${name} as recorded`}
      variant="ink"
    />
  );
}

/**
 * Records the part being heard again from the place it is at, keeping what comes before. It stands
 * where it is as a take plays, and can be pressed only where there is enough on either side.
 */
export function AgainFrom({
  take,
  at,
  busy = false,
  onFrom,
}: {
  take: Take;
  /** The one part it is for, or whichever is heard. */
  at?: number;
  busy?: boolean;
  /** So many seconds into that part. */
  onFrom: (part: number, seconds: number) => void;
}) {
  const { at: now } = useRecording(take.src ? { id: take.id, src: take.src } : null);
  const heard = take.parts.findIndex((_, i) => {
    const { from, to } = stretchOf(take.parts, i, take.seconds);
    return now >= from + LEAST_SECONDS && now <= to - LEAST_SECONDS;
  });
  const part = at === undefined || at === heard ? take.parts[heard] : undefined;
  return (
    <Button
      size="small"
      className="tabular-nums"
      disabled={busy || !part}
      aria-label={`Re-record ${part?.name ?? "a part"} from ${clock(now)}`}
      onClick={() => onFrom(heard, now - stretchOf(take.parts, heard, take.seconds).from)}
    >
      Re-record from {clock(now)}
    </Button>
  );
}

/** Where a part is recorded again from, and the line it is sung from there, a line at a time. */
export function KeptStart({
  part,
  take,
  at,
  busy = false,
  onLines,
}: {
  part: Section;
  take: Take;
  at: number;
  busy?: boolean;
  onLines?: ((seconds: number, lines: number) => void) | undefined;
}) {
  const was = take.parts[at];
  const kept = was && take.changes?.includes(at) ? keptOf(was, part) : null;
  if (!was || !kept) return null;
  const place = clock(stretchOf(take.parts, at, take.seconds).from + kept.seconds);
  const line = part.words[kept.lines];
  // A line kept has to be sung as it was recorded.
  const later = keptOf(was, { ...part, kept: { ...kept, lines: kept.lines + 1 } });
  return (
    <HStack spacing="xs" wrap>
      <Text as="span" font="subhead" color="secondary" className="min-w-1/2 flex-1">
        {line ? `Kept to ${place}, then sung from \u201c${line}\u201d` : `Kept to ${place}`}
      </Text>
      {onLines && part.words.length > 0 ? (
        <HStack spacing="xs">
          <Button
            size="small"
            disabled={busy || kept.lines === 0}
            onClick={() => onLines(kept.seconds, kept.lines - 1)}
          >
            Line before
          </Button>
          <Button
            size="small"
            disabled={busy || !later}
            onClick={() => onLines(kept.seconds, kept.lines + 1)}
          >
            Line after
          </Button>
        </HStack>
      ) : null}
    </HStack>
  );
}

/**
 * The part one is played like, offered where it is to be recorded again: its own lines describe a
 * rhythm, and a recording is one.
 */
export function Follows({
  part,
  take,
  at,
  busy = false,
  onFollow,
}: {
  part: Section;
  take: Take;
  at: number;
  busy?: boolean;
  onFollow?: ((other: number | null) => void) | undefined;
}) {
  const [open, setOpen] = useState(false);
  const other = take.parts[followedBy(part, at, take.parts.length) ?? -1];
  if (other)
    return (
      <HStack spacing="xs" wrap>
        <Text as="span" font="subhead" color="secondary" className="min-w-1/2 flex-1">
          Follows {other.name}
        </Text>
        {onFollow ? (
          <Button
            size="small"
            disabled={busy}
            onClick={() => {
              setOpen(false);
              onFollow(null);
            }}
          >
            Stop following
          </Button>
        ) : null}
      </HStack>
    );
  if (!onFollow || !take.keeps || !take.changes?.includes(at)) return null;
  return (
    <div>
      <Button size="small" disabled={busy} aria-expanded={open} onClick={() => setOpen(!open)}>
        Follow another part
      </Button>
      <Unfold open={open}>
        <HStack spacing="xs" wrap className="pt-sm">
          {take.parts.map((p, i) =>
            i === at ? null : (
              // biome-ignore lint/suspicious/noArrayIndexKey: a part is its place, and two may share a name
              <Chip key={i} disabled={busy} onClick={() => onFollow(i)}>
                {p.name}
              </Chip>
            ),
          )}
        </HStack>
      </Unfold>
    </div>
  );
}

/**
 * How long a part is to run, changed where it stands. With more lyrics or fewer than it was recorded
 * with, it offers the length that keeps their pace.
 */
export function PartLength({
  part,
  was,
  short = false,
  busy = false,
  onSave,
}: {
  part: Section;
  /** The part as it was recorded, where it was. */
  was: Section | Take["parts"][number] | undefined;
  /** Said as a clock does, where the name it follows needs the room. */
  short?: boolean;
  busy?: boolean;
  onSave: ((typed: string) => Promise<string | null>) | undefined;
}) {
  const fit = onSave ? fitOf(was, part) : null;
  return (
    <HStack as="span" spacing="sm" wrap>
      <InPlaceText
        label={`Length of ${part.name}`}
        font="subhead"
        color="secondary"
        among
        className="w-fit tabular-nums"
        value={short ? clock(part.seconds) : `${Math.round(part.seconds)} seconds`}
        onSave={onSave}
      />
      {fit ? (
        <Button
          size="small"
          disabled={busy}
          aria-label={`Fit ${part.name} to its lyrics, ${fit} seconds`}
          onClick={() => void onSave?.(String(fit))}
        >
          Fit to {clock(fit)}
        </Button>
      ) : null}
    </HStack>
  );
}

/**
 * The part pointed at on a take's timeline: that stretch to hear, what it sings and what it was told
 * to play. Either is changed where it stands, for this part alone, and waits in the draft; so does a
 * part to be recorded again as it is, where the recording strayed from what is written.
 */
export function TakePart({
  track,
  piece,
  take,
  at,
  onDrafted,
}: {
  track: TrackRecord;
  piece: Piece;
  take: Take;
  at: number;
  /** Opens the draft, as each change made here does, whether or not there was one before it. */
  onDrafted: () => void;
}) {
  const { run, say } = useFlow();
  // A draft of this take is what is being changed, so what it says of the part is what is shown.
  const part = piece.draft?.sections[at] ?? take.parts[at];
  if (!part) return null;
  const { from, to } = stretchOf(take.parts, at, take.seconds);
  const save = (field: Field) => async (typed: string) => {
    const refused = await tried(setTakePart(track.id, take.id, at, field, typed));
    if (refused) say(refused, "danger");
    else onDrafted();
    return refused;
  };
  const taken = take.parts[at];
  // Changed there and changed back there: the draft says the rest.
  const changed = (field: "words" | "sound") => {
    const { draft } = piece;
    if (!draft || !take.changes || !taken) return false;
    return field === "words"
      ? !singsAlike(taken, part)
      : (!playedAlike(taken, part) || taken.seconds !== part.seconds) && !isResung(take, draft);
  };
  const heading = (field: "words" | "sound", name: string) => (
    <HStack spacing="sm" className="min-h-hit-sm">
      <Text as="h4" font="label-sm" color="secondary" className="min-w-0 flex-1">
        {name}
      </Text>
      {changed(field) ? (
        <Button
          size="small"
          aria-label={`Keep the original ${name.toLowerCase()} of ${part.name}`}
          onClick={() => void run(keepRecorded(track.id, take.id, field, at), "As it was recorded")}
        >
          Keep original
        </Button>
      ) : null}
    </HStack>
  );
  const again = (seconds: number, lines: number | null) =>
    void run(recordFrom(track.id, take.id, at, seconds, lines)).then((kept) => {
      if (kept && lines === null) onDrafted();
    });
  const waits = piece.draft && take.changes?.includes(at);
  const sings = part.words.length > 0 || take.words !== "";
  return (
    <VStack as="section" aria-label={part.name} spacing="md" className="pt-md">
      <HStack spacing="sm">
        <PlayPart take={take} at={at} />
        {/* The time beneath, or beside the button it leaves the name a word a line on a phone. */}
        <div className="min-w-0 flex-1">
          <Text as="h3" font="heading">
            {part.name}
          </Text>
          <HStack spacing="sm" wrap>
            <Text as="span" font="subhead" color="tertiary" className="tabular-nums">
              {clock(from)} to {clock(to)}
            </Text>
            <PartLength part={{ verses: [], ...part }} was={taken} onSave={save("seconds")} />
          </HStack>
        </div>
        {waits ? (
          <Button size="small" onClick={onDrafted}>
            Review draft
          </Button>
        ) : take.keeps ? (
          <Button
            size="small"
            aria-label={`Re-record ${part.name}`}
            onClick={() =>
              void run(recordAgain(track.id, take.id, at)).then((kept) => {
                if (kept) onDrafted();
              })
            }
          >
            Re-record
          </Button>
        ) : null}
      </HStack>
      {take.keeps ? (
        <HStack spacing="xs">
          <AgainFrom take={take} at={at} onFrom={(_, seconds) => again(seconds, null)} />
        </HStack>
      ) : null}
      <KeptStart part={{ verses: [], ...part }} take={take} at={at} onLines={again} />
      <Follows
        part={{ verses: [], ...part }}
        take={take}
        at={at}
        onFollow={(other) => void run(followPart(track.id, take.id, at, other))}
      />
      {sings ? (
        <VStack spacing="xs">
          {heading("words", "Lyrics")}
          <InPlaceText
            key={`words${at}`}
            label={`Lyrics of ${part.name}`}
            font="body"
            multiline
            among
            value={part.words.join("\n")}
            placeholder="Add lyrics"
            onSave={save("words")}
          />
        </VStack>
      ) : null}
      <VStack spacing="xs">
        {heading("sound", "Music")}
        <InPlaceText
          key={`sound${at}`}
          label={`What is heard in ${part.name}`}
          font="subhead"
          color="secondary"
          multiline
          among
          value={directionOf(part.sound)}
          placeholder="Say what is heard"
          onSave={save("sound")}
        />
      </VStack>
    </VStack>
  );
}
