"use client";

import {
  Button,
  Card,
  Geometry,
  HStack,
  PickTile,
  PickTiles,
  Setup,
  SetupChoice,
  SetupText,
  VStack,
} from "@ws/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useFlow } from "../../_frame/flow";
import { remake } from "./actions";
import { lengthsWith, passageOf, type Settings } from "./music";
import type { Piece, SoundLine, Take, TrackRecord } from "./reads";

/** The sounds, chosen by their drawings; `children` is the way to add one. */
export function SoundPicks({
  sounds,
  value,
  onChange,
  children,
}: {
  sounds: SoundLine[];
  value: string | null;
  onChange: (id: string) => void;
  children?: ReactNode;
}) {
  return (
    <PickTiles label="Sound">
      {sounds.map((s) => (
        <PickTile
          key={s.id}
          label={s.name}
          picture={<SoundPicture sound={s} />}
          selected={s.id === value}
          onSelect={() => onChange(s.id)}
        />
      ))}
      {children}
    </PickTiles>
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

/** What a track is made with, the same rows for a new one and for another take of one there is. */
export function MakeSettings({
  value,
  onChange,
  title = true,
  mayBeSung = true,
  many = false,
  children,
}: {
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
      {title && !many ? (
        <SetupText
          label="Title"
          value={value.title}
          onChange={(v) => onChange({ title: v })}
          placeholder="Named for you"
        />
      ) : null}
      {mayBeSung ? (
        <SetupChoice
          label="Voice"
          value={value.sung ? "sung" : "plain"}
          options={VOCALS}
          onChange={(v) => onChange({ sung: v === "sung" })}
        />
      ) : null}
      {mayBeSung && value.sung && !many ? (
        <SetupText
          label="Words"
          lines
          value={value.words}
          onChange={(v) => onChange({ words: v })}
          placeholder="Written for you, or type exactly what to sing"
        />
      ) : null}
      <SetupChoice
        label="Minutes"
        value={value.seconds}
        options={lengthsWith(value.seconds)}
        onChange={(seconds) => onChange({ seconds })}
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
  const [settings, setSettings] = useState<Settings>({
    title: "",
    sung: take ? take.words !== "" : piece.sung === true,
    words: take?.words || piece.given,
    seconds: take ? take.parts.reduce((all, p) => all + p.seconds, 0) : (piece.seconds ?? 180),
    takes: 1,
  });
  return (
    <Card>
      <form
        ref={form}
        aria-label="Make another take"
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
