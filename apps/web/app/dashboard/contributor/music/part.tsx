"use client";

import { isResung, playedAlike, singsAlike } from "@ws/db/contract";
import {
  Button,
  clock,
  GlyphButton,
  HStack,
  InPlaceText,
  PauseGlyph,
  PlayGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { tried } from "../../../../lib/dashboard/refusals";
import { useFlow, useRecording } from "../../_frame/flow";
import { keepRecorded, recordAgain, setTakePart } from "./actions";
import { directionOf, stretchOf } from "./music";
import type { Piece, Take, TrackRecord } from "./reads";

/** Hears one part of a take alone, wherever its words stand. */
export function PlayPart({ take, at }: { take: Take; at: number }) {
  const { from, to } = stretchOf(take.parts, at, take.seconds);
  const { on, until, stretch } = useRecording(take.src ? { id: take.id, src: take.src } : null);
  const name = take.parts[at]?.name ?? "";
  const playing = on && until === to;
  return (
    <GlyphButton
      aria-label={playing ? `Pause ${name}` : `Play ${name} as recorded`}
      onClick={() => stretch(from, to)}
      disabled={!take.src}
    >
      {playing ? <PauseGlyph aria-hidden /> : <PlayGlyph aria-hidden />}
    </GlyphButton>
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
  const save = (field: "words" | "sound") => async (typed: string) => {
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
      : !playedAlike(taken, part) && !isResung(take, draft);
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
          <Text font="subhead" color="tertiary" className="tabular-nums">
            {clock(from)} to {clock(to)}
          </Text>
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
