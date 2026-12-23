"use client";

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
import { recordAgain, setTakePart } from "./actions";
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
}: {
  track: TrackRecord;
  piece: Piece;
  take: Take;
  at: number;
}) {
  const { run, say } = useFlow();
  // A draft of this take is what is being changed, so what it says of the part is what is shown.
  const part = piece.draft?.sections[at] ?? take.parts[at];
  if (!part) return null;
  const { from, to } = stretchOf(take.parts, at, take.seconds);
  const save = (field: "words" | "sound") => async (typed: string) => {
    const refused = await tried(setTakePart(track.id, take.id, at, field, typed));
    if (refused) say(refused, "danger");
    return refused;
  };
  const waits = piece.draft && take.changes?.includes(at);
  const sings = part.words.length > 0 || take.words !== "";
  return (
    <VStack as="section" aria-label={part.name} spacing="md" className="pt-md">
      <HStack spacing="sm">
        <PlayPart take={take} at={at} />
        <Text as="h3" font="heading" className="min-w-0 flex-1">
          {part.name}
        </Text>
        <Text as="span" font="subhead" color="tertiary" className="tabular-nums">
          {clock(from)} to {clock(to)}
        </Text>
        {take.keeps && !waits ? (
          <Button
            size="small"
            aria-label={`Re-record ${part.name}`}
            onClick={() =>
              // A draft opens as it is made; one already there only gains a part.
              void run(
                recordAgain(track.id, take.id, at),
                piece.draft ? "Added to the draft" : undefined,
              )
            }
          >
            Re-record
          </Button>
        ) : null}
      </HStack>
      {sings ? (
        <VStack spacing="xs">
          <Text as="h4" font="label-sm" color="secondary">
            Lyrics
          </Text>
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
        <Text as="h4" font="label-sm" color="secondary">
          Music
        </Text>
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
