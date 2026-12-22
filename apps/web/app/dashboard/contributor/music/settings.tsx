"use client";

import {
  Button,
  Card,
  Chip,
  ComposeGlyph,
  Geometry,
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
  Unfold,
  VStack,
} from "@ws/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useFlow, useRecording } from "../../_frame/flow";
import { remake } from "./actions";
import { FREESTYLE, lengthsWith, passageOf, type Settings, voiceName } from "./music";
import type { Piece, SoundLine, Take, TrackRecord } from "./reads";

/**
 * Freestyle, which is the line alone and stands until a sound is chosen, then the sounds by their
 * drawings, each heard as it is picked; `children` is the way to add one.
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
  return (
    <PickTiles label="Sound">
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
      {sounds.map((s) => (
        <SoundPick key={s.id} sound={s} selected={s.id === value} onChange={() => onChange(s.id)} />
      ))}
      {children}
    </PickTiles>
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
  return (
    <PickTile
      label={sound.name}
      picture={<SoundPicture sound={sound} />}
      selected={selected}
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

export const SoundPicture = ({ sound }: { sound: Pick<SoundLine, "id" | "drawing"> }) => (
  <Geometry intensity="fill" seed={sound.id} kind={sound.drawing.kind} tone={sound.drawing.tone} />
);

const VOCALS = [
  { value: "sung", label: "Vocals" },
  { value: "plain", label: "Instrumental" },
] as const;
const TAKES = [1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }));

/** A voice as one of several to choose from; one without a name goes by its place. */
const voicesOf = (sound: SoundLine, standing: string) =>
  [...new Set([...sound.voices, ...(standing ? [standing] : [])])].map((v, i) => ({
    value: v,
    label: voiceName(v) ?? `Voice ${i + 1}`,
  }));

/** The kept samples a track may follow, each heard as it is picked. */
function SampleChoice({
  sound,
  value,
  onChange,
}: {
  sound: SoundLine;
  value: string | null;
  onChange: (sample: string | null) => void;
}) {
  const { stop } = useRecording(null);
  return (
    <SetupRow label="Sample">
      <SetupNames label="Sample">
        <Chip
          selected={value === null}
          onClick={() => {
            stop();
            onChange(null);
          }}
        >
          Varies
        </Chip>
        {sound.kept.map((k) => (
          <SampleChip
            key={k.id}
            sample={k}
            selected={k.id === value}
            onChange={() => onChange(k.id)}
          />
        ))}
      </SetupNames>
    </SetupRow>
  );
}

function SampleChip({
  sample: { id, name, src },
  selected,
  onChange,
}: {
  sample: SoundLine["kept"][number];
  selected: boolean;
  onChange: () => void;
}) {
  const { on, toggle } = useRecording(src ? { id, src } : null);
  return (
    <Chip
      selected={selected}
      icon={src ? on ? <PauseGlyph /> : <PlayGlyph /> : undefined}
      onClick={() => {
        if (selected || !on) toggle();
        if (!selected) onChange();
      }}
    >
      {name}
    </Chip>
  );
}

/** What a track is made with, the same rows for a new one and for another take of one there is. */
export function MakeSettings({
  sound,
  value,
  onChange,
  title = true,
  mayBeSung = true,
  many = false,
  children,
}: {
  /** The sound it is played in; none is Freestyle. */
  sound: SoundLine | undefined;
  value: Settings;
  onChange: (change: Partial<Settings>) => void;
  /** Whether it is still to be named. */
  title?: boolean;
  /** Its genre may have words. */
  mayBeSung?: boolean;
  /** Several tracks at once, which share neither a title nor their words. */
  many?: boolean;
  /** Rows of its own, before the rest. */
  children?: ReactNode;
}) {
  return (
    <Setup label="How it is made">
      {children}
      <Unfold open={title && !many}>
        <SetupText
          label="Title"
          value={value.title}
          onChange={(v) => onChange({ title: v })}
          placeholder="Named from the prompt"
        />
      </Unfold>
      {mayBeSung ? (
        <SetupChoice
          label="Voice"
          value={value.sung ? "sung" : "plain"}
          options={VOCALS}
          onChange={(v) => onChange({ sung: v === "sung" })}
        />
      ) : null}
      {/* One voice, or one sample, leaves nothing to choose. */}
      <Unfold open={mayBeSung && value.sung && (sound?.voices.length ?? 0) > 1}>
        {sound ? (
          <SetupChoice
            label="Singer"
            names
            value={value.voice}
            options={[{ value: "", label: "Varies" }, ...voicesOf(sound, value.voice)]}
            onChange={(voice) => onChange({ voice })}
          />
        ) : null}
      </Unfold>
      <Unfold open={(sound?.kept.length ?? 0) > 1}>
        {sound ? (
          <SampleChoice
            sound={sound}
            value={value.sample}
            onChange={(sample) => onChange({ sample })}
          />
        ) : null}
      </Unfold>
      <Unfold open={mayBeSung && value.sung && !many}>
        <SetupText
          label="Words"
          lines
          value={value.words}
          onChange={(v) => onChange({ words: v })}
          placeholder="Written for you, or type exactly what to sing"
        />
      </Unfold>
      <SetupChoice<number | "auto">
        label="Minutes"
        value={value.seconds ?? "auto"}
        options={[{ value: "auto", label: "Auto" }, ...lengthsWith(value.seconds)]}
        onChange={(v) => onChange({ seconds: v === "auto" ? null : v })}
      />
      <SetupChoice
        label="Takes"
        value={value.takes}
        options={TAKES}
        onChange={(takes) => onChange({ takes })}
      />
    </Setup>
  );
}

/**
 * A take opened to be changed: the settings it was made with, and what should be different in a few
 * words. Making it adds a take and leaves this one as it is.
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
  /** The track's own voice and sample stand while its sound does. */
  const standing = (id: string | null) => {
    const kept = sounds.find((s) => s.id === id)?.kept ?? [];
    const own = id !== null && id === piece.sound?.id;
    return {
      voice: own ? piece.voice : "",
      sample: own && kept.some((k) => k.id === piece.sample) ? piece.sample : null,
    };
  };
  const [settings, setSettings] = useState<Settings>({
    title: "",
    ...standing(piece.sound?.id ?? null),
    sung: take ? take.words !== "" : piece.sung === true,
    words: take?.words || piece.given,
    // One left to the piece stays so; a length someone set is the take's own.
    seconds:
      piece.seconds && take ? take.parts.reduce((all, p) => all + p.seconds, 0) : piece.seconds,
    takes: 1,
  });
  return (
    <Card>
      <form
        ref={form}
        aria-label="Make another take"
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
          <SoundPicks
            sounds={sounds}
            value={sound}
            onChange={(id) => {
              setSound(id);
              if (id !== sound) setSettings((s) => ({ ...s, ...standing(id) }));
            }}
          />
          <MakeSettings
            sound={sounds.find((s) => s.id === sound)}
            title={false}
            mayBeSung={piece.mayBeSung}
            value={settings}
            onChange={(change) => setSettings((s) => ({ ...s, ...change }))}
          >
            <SetupText
              label="Change"
              lines
              value={note}
              onChange={setNote}
              placeholder="Anything else to change, such as slower or fewer drums"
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
              {settings.takes === 1 ? "Make new take" : `Make ${settings.takes} takes`}
            </Button>
          </HStack>
        </VStack>
      </form>
    </Card>
  );
}
