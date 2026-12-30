"use client";

import {
  Artwork,
  BookmarkGlyph,
  Button,
  ButtonLink,
  Card,
  CardTab,
  CardTabAdd,
  CardTabs,
  HStack,
  otherGeometry,
  PlusGlyph,
  RefreshGlyph,
  TrashGlyph,
  Waveform,
} from "@ws/ui";
import { useRef, useState } from "react";
import { EditOnly } from "../../_frame/edit-access";
import {
  Flow,
  FlowBody,
  FlowChosen,
  FlowHead,
  FlowName,
  FlowPart,
  FlowPicture,
  FlowProgress,
  FlowText,
  useFlow,
  useRecording,
} from "../../_frame/flow";
import { RemoveRecord } from "../../_frame/remove-record";
import { SectionAdd } from "../../_frame/section-add";
import {
  addSound,
  bringSample,
  draftSound,
  judgeSample,
  moreSamples,
  removeSound,
  setSound,
  setSoundDrawing,
  setSoundPicture,
} from "./actions";
import { useBringPicture } from "./bring-picture";
import { musicHome, soundPage, trackIn } from "./links";
import {
  failedOf,
  isLive,
  type Month,
  makingOf,
  stagesOf,
  TAKES_BUCKET,
  trainedBy,
  variantName,
} from "./music";
import type { SoundRecord, TrackLine } from "./reads";
import { TrackRows } from "./rows";
import { accepting, RECORDINGS, recordingLength, refusal, sendFile } from "./upload";
import { useFailure } from "./use-failure";
import { TakeWave } from "./wave";

interface SoundProps {
  sound: SoundRecord;
  month: Month;
}

/**
 * An artist whose work tracks may follow, and the sounds after them, one for their work overall or
 * for each work chosen. The cards go between them at once, since the page holds them all, and the
 * one chosen keeps its place in the address. A sound is trained by ear: half-minute samples of it
 * are heard, those that are right are kept, and something said in the Line writes it again and records
 * two more. Its tracks take turns with the kept ones, so they are of one family and not one track.
 * Beneath stand its traits in words, which a person may set for themself.
 */
export function SoundPage({
  sounds,
  first,
  tracks,
  month,
}: {
  /** Every sound of one artist: never none. */
  sounds: SoundRecord[];
  /** The one the page opens on. */
  first: string;
  tracks: TrackLine[];
  month: Month;
}) {
  const [chosen, setChosen] = useState(first);
  // The one chosen may have been removed.
  const sound = sounds.find((s) => s.id === chosen) ?? (sounds[0] as SoundRecord);
  const choose = (id: string) => {
    setChosen(id);
    window.history.replaceState(
      null,
      "",
      `?${new URLSearchParams({ variant: sounds.find((s) => s.id === id)?.code ?? id })}`,
    );
  };
  const set = (fact: string) => (v: string) => setSound(sound.id, fact, v);
  const drafted = sound.wanted.length > 0;
  const sibling = sounds.find((s) => s.id !== sound.id);
  const made = tracks.filter((t) => t.sound === sound.id);
  const failed = failedOf(sound.jobs) as SoundRecord["jobs"][number] | null;
  // Preset words that could not be written are asked for again in the Line, as they were.
  const unwritten = failed?.kind === "sound" ? failed : null;
  const line = {
    label: "What to change in the preset",
    placeholder: "Say what to change",
    icon: unwritten ? <RefreshGlyph aria-hidden /> : <PlusGlyph aria-hidden />,
    whenEmpty: unwritten
      ? "Try again"
      : !drafted
        ? undefined
        : sound.samples.length
          ? "More samples"
          : "Make samples",
    send: (note: string) =>
      note || !drafted || unwritten
        ? draftSound(sound.id, note || (unwritten?.note ?? ""))
        : moreSamples(sound.id),
  };
  return (
    <Flow line={line} live={sounds.some((s) => s.jobs.some(isLive)) || tracks.some((t) => t.drawn)}>
      <FlowBody>
        <FlowHead
          compact
          picture={<Cover sound={sound} />}
          name={<FlowName label="Artist" value={sound.artist} save={set("artist")} />}
        />
        <Variants sounds={sounds} chosen={sound.id} choose={choose} month={month} />
        <FlowChosen
          key={sound.id}
          label="Work"
          name={variantName(sound)}
          save={sound.work ? set("work") : undefined}
          parts={[
            ...(sound.work ? [] : ["Follows all of their work. "]),
            ...(drafted
              ? [
                  {
                    key: "tempo",
                    text:
                      sound.tempo_low === sound.tempo_high
                        ? `${sound.tempo_low}`
                        : `${sound.tempo_low} to ${sound.tempo_high}`,
                    ask: { prompt: "How fast? Slow, or 60 to 80" },
                    save: set("tempo"),
                  },
                  " beats a minute.",
                ]
              : ["Being written."]),
          ]}
          acts={
            <>
              <EditOnly>
                <ButtonLink href={trackIn(sound)} size="large" variant="primary">
                  Make a track
                </ButtonLink>
                <Shuffle sound={sound} />
              </EditOnly>
              {made.length ? null : (
                <RemoveRecord
                  label={sibling ? "Remove variant" : "Remove preset"}
                  note="Its samples go with it. This cannot be undone."
                  remove={() => removeSound(sound.id)}
                  back={sibling ? soundPage(sibling) : musicHome}
                  size="large"
                />
              )}
            </>
          }
        >
          <Samples sound={sound} month={month} />
          <FlowText
            title="How it sounds"
            value={sound.description}
            save={set("description")}
            placeholder="What it is, in a few words"
          />
          <FlowText
            title="Always heard"
            value={sound.wanted.join("\n")}
            save={set("wanted")}
            placeholder="Instruments, rhythm and room, a line each"
          />
          <FlowText
            title="Never heard"
            value={sound.refused.join("\n")}
            save={set("refused")}
            placeholder="What would spoil it, a line each"
          />
          <TrackRows title="Made with it" tracks={made} />
        </FlowChosen>
      </FlowBody>
    </Flow>
  );
}

/** The artist, pressed to bring a picture, which every one of their sounds then has. */
function Cover({ sound }: { sound: SoundRecord }) {
  const { choose, field } = useBringPicture({
    folder: sound.id,
    bucket: TAKES_BUCKET,
    save: (path) => setSoundPicture(sound.id, path),
  });
  return (
    <>
      <FlowPicture label={sound.picture ? "Change the picture" : "Add picture"} onPress={choose}>
        <Artwork src={sound.picture} seed={sound.id} size="fill" drawing={sound.drawing} portrait />
      </FlowPicture>
      {field}
    </>
  );
}

/** Another drawing at random, on its card and on its tracks without a cover. */
function Shuffle({ sound }: { sound: SoundRecord }) {
  const { run } = useFlow();
  const was = sound.drawing;
  return (
    <Button
      size="large"
      onClick={() =>
        void run(setSoundDrawing(sound.id, otherGeometry(was)), "New cover", () =>
          setSoundDrawing(sound.id, was),
        )
      }
    >
      Shuffle cover
    </Button>
  );
}

/** The Line's question while a variant is being added. */
const ADDING = "variant";

/** The works of its artist a track may follow, a sound each, and the way to another. */
function Variants({
  sounds,
  chosen,
  choose,
  month,
}: {
  sounds: SoundRecord[];
  chosen: string;
  choose: (id: string) => void;
  month: Month;
}) {
  const { editable, open, close, ask } = useFlow();
  const { stop } = useRecording(null);
  if (!editable && sounds.length < 2) return null;
  const go = (id: string) => {
    stop();
    close();
    if (id !== chosen) choose(id);
  };
  const add = () =>
    ask({
      key: ADDING,
      text: "Add variant",
      ask: { prompt: "Which work of theirs? A film, an album or a song" },
      save: async (work) => {
        const made = await addSound({ artist: sounds[0]?.artist ?? "", work });
        if ("error" in made) return made.error;
        choose(made.id);
        return null;
      },
    });
  return (
    <CardTabs label="Variant">
      {sounds.map((s) => (
        <CardTab
          key={s.id}
          href={soundPage(s)}
          picture={<Artwork seed={s.id} drawing={s.drawing} />}
          label={variantName(s)}
          note={makingOf(s.jobs, month) ?? trainedBy(s.samples)}
          selected={s.id === chosen}
          onClick={(e) => {
            // Asked for in another tab, it opens there and this page stays on its own.
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            go(s.id);
          }}
        />
      ))}
      {editable ? (
        <CardTabAdd
          label="Add variant"
          asking={open === ADDING}
          onSelect={open === ADDING ? close : add}
        />
      ) : null}
    </CardTabs>
  );
}

/** What it is trained on: what is being recorded, then the samples to judge, then those kept. */
function Samples({ sound, month }: SoundProps) {
  const { editable, run } = useFlow();
  const kept = sound.samples.filter((s) => s.kept);
  const samples = [...sound.samples.filter((s) => !s.kept), ...kept];
  const { jobs } = sound;
  const making = makingOf(jobs, month);
  const stages = stagesOf(jobs);
  useFailure(jobs);
  const verdict = (id: string, said: "kept" | "gone") => {
    const was = kept.some((s) => s.id === id) ? "kept" : "open";
    void run(judgeSample(id, said), said === "kept" ? "Kept" : "Let go", () =>
      judgeSample(id, was),
    );
  };
  if (!editable && !samples.length) return null;
  return (
    <FlowPart
      title="Samples"
      add={editable && samples.length ? <BringRecording sound={sound.id} glyph /> : null}
      action={editable && !samples.length ? <BringRecording sound={sound.id} /> : null}
    >
      {making && stages ? (
        <FlowProgress
          title={stages.title ?? making}
          note={
            sound.stalled
              ? "Nothing has started: the studio may not be running."
              : jobs.find(isLive)?.note
          }
          since={stages.since}
          stages={stages.stages}
        >
          {stages.since ? <Waveform peaks={[]} duration={0} label={making} making /> : null}
        </FlowProgress>
      ) : null}
      {samples.map((s) => {
        const wave = { title: s.name, take: { ...s, parts: [] } };
        return s.kept ? (
          <Card key={s.id}>
            <TakeWave
              {...wave}
              large
              standing={`${s.name}. ${kept.length === 1 ? "Every track with this preset follows it" : `Tracks take turns with the ${kept.length} kept`}`}
            >
              {editable ? <LetGo onPress={() => verdict(s.id, "gone")} /> : null}
            </TakeWave>
          </Card>
        ) : (
          <TakeWave key={s.id} {...wave}>
            {editable ? (
              <HStack spacing="xs">
                {s.keeps ? (
                  <Button onClick={() => verdict(s.id, "kept")}>
                    <BookmarkGlyph aria-hidden />
                    Keep
                  </Button>
                ) : null}
                <LetGo onPress={() => verdict(s.id, "gone")} />
              </HStack>
            ) : null}
          </TakeWave>
        );
      })}
    </FlowPart>
  );
}

/** The longest recording ElevenLabs listens to, in seconds. */
const LONGEST = 600;

/** A recording of ours brought for the sound to be written from. */
function BringRecording({ sound, glyph = false }: { sound: string; glyph?: boolean }) {
  const { run, say } = useFlow();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const bring = async (recording: File) => {
    const why = refusal(recording, RECORDINGS);
    if (why) return say(why, "danger");
    setBusy(true);
    await run(
      (async () => {
        const seconds = await recordingLength(recording).catch(() => null);
        if (!seconds) return "This recording could not be read.";
        if (seconds > LONGEST) return "At most 10 minutes.";
        const sent = await sendFile(sound, recording, RECORDINGS, TAKES_BUCKET);
        return "error" in sent ? sent.error : bringSample(sound, sent.path);
      })(),
    );
    setBusy(false);
  };
  return (
    <div>
      {glyph ? (
        <SectionAdd
          label="Add our own recording"
          disabled={busy}
          onClick={() => file.current?.click()}
        />
      ) : (
        <Button disabled={busy} onClick={() => file.current?.click()}>
          <PlusGlyph aria-hidden />
          Add our own recording
        </Button>
      )}
      <input
        ref={file}
        type="file"
        hidden
        accept={accepting(RECORDINGS)}
        onChange={(e) => {
          const recording = e.target.files?.[0];
          e.target.value = "";
          if (recording) void bring(recording);
        }}
      />
    </div>
  );
}

/** A sample not wanted; Undo in the toast brings it back. */
const LetGo = ({ onPress }: { onPress: () => void }) => (
  <Button destructive onClick={onPress}>
    <TrashGlyph aria-hidden />
    Let go
  </Button>
);
