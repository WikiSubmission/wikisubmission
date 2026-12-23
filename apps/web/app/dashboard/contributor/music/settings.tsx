"use client";

import type { Voice } from "@ws/db/contract";
import {
  Artwork,
  Button,
  Card,
  Chip,
  ComposeGlyph,
  GlyphLink,
  HStack,
  PauseGlyph,
  PickTile,
  PickTiles,
  PlayGlyph,
  Setup,
  SetupChoice,
  SetupNames,
  SetupRow,
  SetupText,
  SlidersGlyph,
  Text,
  Unfold,
  VStack,
} from "@ws/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useFlow, useRecording } from "../../_frame/flow";
import { remake } from "./actions";
import { soundPage } from "./links";
import {
  FREESTYLE,
  lengthsWith,
  passageOf,
  type Settings,
  sungAlike,
  VOICE_NAMES,
  variantName,
} from "./music";
import type { Piece, SoundLine, Take, TrackRecord } from "./reads";

/** The sounds of one artist, itself among them. */
const variantsOf = (sounds: readonly SoundLine[], sound: SoundLine | undefined) =>
  sound ? sounds.filter((s) => s.artist === sound.artist) : [];

/**
 * Freestyle, which is the line alone and stands until a sound is chosen, then a tile an artist, heard
 * as it is picked. One with several works shows the one chosen, else the first there is something to
 * hear of; the works stand in the settings beneath. `children` is the way to add an artist.
 */
export function SoundPicks({
  sounds,
  value,
  onChange,
  children,
}: {
  sounds: SoundLine[];
  /** The sound chosen, null for Freestyle; undefined while neither is, as one is being added. */
  value: string | null | undefined;
  onChange: (id: string | null) => void;
  children?: ReactNode;
}) {
  const { stop } = useRecording(null);
  const artists = sounds
    .filter((s, i) => sounds.findIndex((o) => o.artist === s.artist) === i)
    .map((first) => {
      const theirs = variantsOf(sounds, first);
      return theirs.find((s) => s.id === value) ?? theirs.find((s) => s.preview) ?? first;
    });
  return (
    <VStack spacing="sm">
      <Text font="caption" color="tertiary" className="uppercase">
        Artist-inspired presets
      </Text>
      <PickTiles label="Preset">
        <PickTile
          label={FREESTYLE}
          picture={
            <span className="flex size-full items-center justify-center bg-fill-2">
              <ComposeGlyph color="primary" aria-hidden />
            </span>
          }
          selected={value === null}
          standing
          onSelect={() => {
            stop();
            onChange(null);
          }}
        />
        {artists.map((s) => (
          <SoundPick
            key={s.artist}
            sound={s}
            selected={s.id === value}
            onChange={() => onChange(s.id)}
          />
        ))}
        {children}
      </PickTiles>
    </VStack>
  );
}

/** One sound: picked, it is heard; pressed again, it is paused. One with nothing to hear is only picked. */
function SoundPick({
  sound,
  selected,
  onChange,
}: {
  sound: SoundLine;
  selected: boolean;
  onChange: () => void;
}) {
  const { on, toggle, stop } = useRecording(sound.preview);
  const { editable } = useFlow();
  return (
    <PickTile
      label={sound.artist}
      picture={<SoundPicture sound={sound} />}
      selected={selected}
      action={
        editable ? (
          <GlyphLink
            href={soundPage(sound.id)}
            variant="glass"
            aria-label={`Manage ${sound.artist}`}
            title="Manage preset"
          >
            <SlidersGlyph />
          </GlyphLink>
        ) : null
      }
      plays={sound.preview ? (on ? "playing" : "paused") : undefined}
      onSelect={() => {
        if (!sound.preview) stop();
        // Playing already as it is picked, it goes on.
        else if (selected || !on) toggle();
        if (!selected || !sound.preview) onChange();
      }}
    />
  );
}

const SoundPicture = ({ sound }: { sound: Pick<SoundLine, "id" | "drawing" | "picture"> }) => (
  <Artwork src={sound.picture} seed={sound.id} drawing={sound.drawing} size="fill" portrait />
);

/** Who sings, for a track that is sung; Auto leaves it to the draft. */
const VOICES: ReadonlyArray<{ value: Voice | "auto"; label: string }> = [
  { value: "auto", label: "Auto" },
  { value: "female", label: VOICE_NAMES.female },
  { value: "male", label: VOICE_NAMES.male },
  { value: "both", label: VOICE_NAMES.both },
];
/** What an inspired prompt says of the lyrics, so it is plain whether any will be written. */
const WRITTEN = [
  { value: "sung", label: "Written for it" },
  { value: "plain", label: "Instrumental" },
] as const;

/** One work of the artist chosen, heard as it is picked where there is something to hear. */
function VariantChip({
  sound,
  selected,
  onChange,
}: {
  sound: SoundLine;
  selected: boolean;
  onChange: () => void;
}) {
  const { on, toggle, stop } = useRecording(sound.preview);
  return (
    <Chip
      selected={selected}
      icon={sound.preview ? on ? <PauseGlyph /> : <PlayGlyph /> : undefined}
      onClick={() => {
        if (!sound.preview) stop();
        else if (selected || !on) toggle();
        if (!selected) onChange();
      }}
    >
      {variantName(sound)}
    </Chip>
  );
}

/** What a track is made with, the same rows for a new one and for another take of one there is. */
export function MakeSettings({
  sound,
  sounds,
  onSound,
  value,
  onChange,
  from,
  writes = false,
  children,
}: {
  /** The sound it is played in; none is Freestyle. */
  sound: SoundLine | undefined;
  /** Every sound, for the others of its artist. */
  sounds: SoundLine[];
  onSound: (id: string) => void;
  value: Settings;
  onChange: (change: Partial<Settings>) => void;
  /**
   * What a new track starts from, which is what names it. Lyrics given are always sung, and a prompt
   * leaves them to be written. None is another take, whose title stands.
   */
  from?: "prompt" | "lyrics";
  /** Whether another take is given its lyrics here, where there are no parts yet to change them in. */
  writes?: boolean;
  /** Rows of its own, before the rest. */
  children?: ReactNode;
}) {
  const variants = variantsOf(sounds, sound);
  return (
    <Setup label="How it is made">
      {/* One work, or an artist overall, leaves nothing to choose. */}
      <Unfold open={variants.length > 1}>
        <SetupRow label="Variant">
          <SetupNames label="Variant">
            {variants.map((v) => (
              <VariantChip
                key={v.id}
                sound={v}
                selected={v.id === sound?.id}
                onChange={() => onSound(v.id)}
              />
            ))}
          </SetupNames>
        </SetupRow>
      </Unfold>
      {children}
      {from ? (
        <SetupText
          label="Title"
          settled
          value={value.title}
          onChange={(v) => onChange({ title: v })}
          placeholder={`Named from the ${from}`}
        />
      ) : null}
      <Unfold open={from === "prompt"}>
        <SetupChoice
          label="Lyrics"
          value={value.sung ? "sung" : "plain"}
          options={WRITTEN}
          onChange={(v) => onChange({ sung: v === "sung" })}
        />
      </Unfold>
      <Unfold open={!from || from === "lyrics" || value.sung}>
        <SetupChoice<Voice | "auto" | "none">
          label="Voice"
          value={from || value.sung ? (value.voice ?? "auto") : "none"}
          // A new track is made instrumental by its lyrics; a take there is, here.
          options={from ? VOICES : [...VOICES, { value: "none", label: "None" }]}
          onChange={(v) =>
            onChange({
              ...(from ? {} : { sung: v !== "none" }),
              voice: v === "auto" || v === "none" ? null : v,
            })
          }
        />
      </Unfold>
      <Unfold open={writes && value.sung}>
        <SetupText
          label="Lyrics"
          lines
          settled
          value={value.words}
          onChange={(v) => onChange({ words: v })}
          placeholder="Written for it"
        />
      </Unfold>
      <SetupChoice<number | "auto">
        label="Minutes"
        value={value.seconds ?? "auto"}
        options={[{ value: "auto", label: "Auto" }, ...lengthsWith(value.seconds)]}
        onChange={(v) => onChange({ seconds: v === "auto" ? null : v })}
      />
    </Setup>
  );
}

/**
 * The lyrics as they stand: what a person wrote, else what the take sings or is to sing. A live
 * track's that are some take's own are that take's, and say nothing of another.
 */
export const lyricsOf = ({ live, lyrics, piece }: TrackRecord, chosen: Take | undefined) =>
  (live && chosen && piece?.takes.some((t) => sungAlike(t.words, lyrics)) ? "" : lyrics) ||
  chosen?.words ||
  piece?.words ||
  piece?.given ||
  "";

/** What a take was made with, for another beside it, singing the lyrics as they stand now. */
export const settingsOf = (track: TrackRecord, piece: Piece, take: Take | undefined): Settings => ({
  title: "",
  sung: piece.given !== "" || (take ? take.words !== "" : piece.sung === true),
  voice: take ? take.voice : piece.voice,
  words: lyricsOf(track, take),
  // One left to the piece stays so; a length someone set is the take's own.
  seconds:
    piece.seconds && take ? take.parts.reduce((all, p) => all + p.seconds, 0) : piece.seconds,
});

/**
 * A take opened to be changed: the settings it was made with, and what should be different in a few
 * words. What comes of it is a draft to read, and this take stays as it is.
 */
export function EditTake({
  track,
  piece,
  take,
  sounds,
  onDone,
}: {
  track: TrackRecord;
  piece: Piece;
  /** The take it starts from; none where nothing was made yet. */
  take: Take | undefined;
  sounds: SoundLine[];
  onDone: () => void;
}) {
  const { run } = useFlow();
  const form = useRef<HTMLFormElement>(null);
  // Opened from a word above, it may stand below the window.
  useEffect(() => {
    form.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const [busy, setBusy] = useState(false);
  const [sound, setSound] = useState(piece.sound?.id ?? null);
  const [verses, setVerses] = useState(piece.from ? passageOf(piece.from, piece.to) : "");
  const [note, setNote] = useState("");
  const [settings, setSettings] = useState(() => settingsOf(track, piece, take));
  return (
    <Card>
      <form
        ref={form}
        aria-label="Draft another take"
        className="enter"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          const kept = await run(
            remake(track.id, take?.id ?? null, { ...settings, sound, verses, note }),
          );
          setBusy(false);
          if (kept) onDone();
        }}
      >
        <VStack spacing="md">
          <SoundPicks sounds={sounds} value={sound} onChange={setSound} />
          <MakeSettings
            sound={sounds.find((s) => s.id === sound)}
            sounds={sounds}
            onSound={setSound}
            value={settings}
            onChange={(change) => setSettings((s) => ({ ...s, ...change }))}
            // Sung already, its lyrics are changed in its parts, where the rest stays as recorded.
            writes={!take?.words}
          >
            <SetupText
              label="Notes"
              lines
              value={note}
              onChange={setNote}
              placeholder="What else to change, such as slower, fewer drums"
            />
            {piece.from ? (
              <SetupText
                label="Verses"
                value={verses}
                onChange={setVerses}
                placeholder="Such as 12:4-20"
              />
            ) : null}
          </MakeSettings>
          <HStack spacing="sm" className="justify-end">
            <Button onClick={onDone}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>
              <ComposeGlyph aria-hidden />
              Draft new take
            </Button>
          </HStack>
        </VStack>
      </form>
    </Card>
  );
}
