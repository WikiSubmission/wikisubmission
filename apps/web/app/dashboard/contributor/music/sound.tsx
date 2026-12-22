"use client";

import {
  Artwork,
  ButtonLink,
  Card,
  Chip,
  HStack,
  otherGeometry,
  PauseGlyph,
  PlayGlyph,
  ShuffleGlyph,
  Text,
  VStack,
  Waveform,
} from "@ws/ui";
import { useOptimistic, useRef, useState, useTransition } from "react";
import {
  Flow,
  FlowBody,
  FlowHead,
  FlowName,
  FlowPart,
  FlowPicture,
  FlowProgress,
  FlowText,
  type FlowWord,
  Making,
  useFlow,
  useRecording,
} from "../../_frame/flow";
import { RemoveRecord } from "../../_frame/remove-record";
import {
  bringSample,
  draftSound,
  hearVoice,
  judgeSample,
  moreSamples,
  removeSound,
  setSound,
  setSoundDrawing,
} from "./actions";
import { musicHome, trackIn } from "./links";
import { failedOf, isLive, isRunning, type Month, makingOf, stagesOf, TAKES_BUCKET } from "./music";
import type { Drawing, SoundRecord, TrackLine } from "./reads";
import { TrackRows } from "./rows";
import { accepting, RECORDINGS, recordingLength, refusal, sendFile } from "./upload";
import { TakeWave } from "./wave";

interface SoundProps {
  sound: SoundRecord;
  tracks: TrackLine[];
  month: Month;
}

/**
 * One sound, trained by ear: half-minute samples of it are heard, those that are right are kept, and
 * something said in the Line writes it again and records two more. Its tracks take turns with the
 * kept ones and with its voices, so they are of one family and not one track. Beneath stand its
 * traits in words, which a person may set for themself.
 */
export function SoundPage({ sound, tracks, month }: SoundProps) {
  const set = (fact: string) => (v: string) => setSound(sound.id, fact, v);
  const live = sound.jobs.some(isLive);
  const drafted = sound.wanted.length > 0;
  const asks = (key: string, text: string, prompt: string, value = text): FlowWord => ({
    key,
    text,
    ask: { prompt, value },
    save: set(key),
  });
  // What a person wrote may close with a full stop, which the sentence brings itself.
  const plain = (v: string) => v.replace(/[.\s]+$/u, "");
  const line = {
    label: "What to change in the sound",
    placeholder: "Say what to change",
    whenEmpty: !drafted ? undefined : sound.samples.length ? "More samples" : "Make samples",
    send: (note: string) => (note || !drafted ? draftSound(sound.id, note) : moreSamples(sound.id)),
  };
  return (
    <Flow line={line} live={live || tracks.some((t) => t.drawn)}>
      <FlowBody>
        <FlowHead
          picture={<Cover sound={sound} />}
          name={<FlowName label="Name" value={sound.name} save={set("name")} />}
          parts={[
            "Inspired by ",
            asks(
              "inspiration",
              plain(sound.inspiration) || "what",
              "What should it remind you of?",
              sound.inspiration,
            ),
            ".",
            ...(drafted
              ? [
                  " ",
                  asks(
                    "tempo",
                    sound.tempo_low === sound.tempo_high
                      ? `${sound.tempo_low}`
                      : `${sound.tempo_low} to ${sound.tempo_high}`,
                    "How fast? Slow, or 60 to 80",
                  ),
                  " beats a minute.",
                ]
              : []),
          ]}
          acts={
            <ButtonLink href={trackIn(sound.id)} size="large" variant="primary">
              Make a track
            </ButtonLink>
          }
        />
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
        <FlowText
          title="Who sings it"
          value={sound.voices.join("\n")}
          save={set("voices")}
          placeholder="Voices its tracks take turns with, a line each, such as Low baritone: weathered, close"
        >
          <Voices sound={sound} />
        </FlowText>
        <FlowText
          title="How its covers look"
          value={sound.look}
          save={set("look")}
          placeholder="Their colors, light and materials"
        />
        <TrackRows title="Made in it" tracks={tracks} />
        {tracks.length ? null : (
          <RemoveRecord
            label="Remove sound"
            note="Its samples go with it. This cannot be undone."
            remove={() => removeSound(sound.id)}
            back={musicHome}
          />
        )}
      </FlowBody>
    </Flow>
  );
}

/** Its drawing, pressed for another at random, which its tracks without a cover take too. */
function Cover({ sound }: { sound: SoundRecord }) {
  const { run } = useFlow();
  const [, start] = useTransition();
  const [drawing, show] = useOptimistic<Drawing>(sound.drawing);
  const change = (next: Drawing) =>
    start(async () => {
      show(next);
      await run(setSoundDrawing(sound.id, next), "New cover", () =>
        setSoundDrawing(sound.id, drawing),
      );
    });
  return (
    <FlowPicture
      label="Shuffle the cover"
      glyph={<ShuffleGlyph />}
      onPress={() => change(otherGeometry(drawing))}
    >
      <Making on={sound.jobs.some(isRunning)}>
        <Artwork seed={sound.id} size="fill" drawing={drawing} />
      </Making>
    </FlowPicture>
  );
}

/** What it is trained on: what is being recorded, then the samples to judge, then those kept. */
function Samples({ sound, month }: Omit<SoundProps, "tracks">) {
  const { editable, run } = useFlow();
  const kept = sound.samples.filter((s) => s.kept);
  const samples = [...sound.samples.filter((s) => !s.kept), ...kept];
  // A voice says how it goes beside its own name.
  const jobs = sound.jobs.filter((j) => j.kind !== "voice");
  const making = makingOf(jobs, month);
  const stages = stagesOf(jobs);
  const failed = making ? null : (failedOf(jobs) as SoundRecord["jobs"][number] | null);
  const verdict = (id: string, said: "kept" | "gone") => {
    const was = kept.some((s) => s.id === id) ? "kept" : "open";
    void run(judgeSample(id, said), said === "kept" ? "Kept" : "Let go", () =>
      judgeSample(id, was),
    );
  };
  if (!editable && !samples.length) return null;
  return (
    <FlowPart title="Samples">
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
      {failed ? (
        <HStack spacing="sm" wrap className="min-h-hit">
          <Text color="danger" className="min-w-0 flex-1">
            {failed.detail || "It was not made."}
          </Text>
          {editable && failed.kind !== "hear" ? (
            <Chip
              onClick={() =>
                void run(
                  failed.kind === "sample"
                    ? moreSamples(sound.id)
                    : draftSound(sound.id, failed.note),
                )
              }
            >
              Try again
            </Chip>
          ) : null}
        </HStack>
      ) : null}
      {samples.map((s) => {
        const wave = { title: s.name, take: { ...s, parts: [] } };
        return s.kept ? (
          <Card key={s.id}>
            <TakeWave
              {...wave}
              large
              standing={`${s.name}. ${kept.length === 1 ? "Every track in this sound follows it" : `Tracks take turns with the ${kept.length} kept`}`}
            >
              {editable ? <Chip onClick={() => verdict(s.id, "gone")}>Let go</Chip> : null}
            </TakeWave>
          </Card>
        ) : (
          <TakeWave key={s.id} {...wave}>
            {editable ? (
              <HStack spacing="xs">
                {s.keeps ? <Chip onClick={() => verdict(s.id, "kept")}>Keep</Chip> : null}
                <Chip onClick={() => verdict(s.id, "gone")}>Let go</Chip>
              </HStack>
            ) : null}
          </TakeWave>
        );
      })}
      {editable ? <BringRecording sound={sound.id} /> : null}
    </FlowPart>
  );
}

/** Each voice, sung by the model in the same few words once it is asked for, so they can be told apart. */
function Voices({ sound }: { sound: SoundRecord }) {
  const { editable } = useFlow();
  // A sound not written yet has nothing for a voice to sing over.
  if (!sound.wanted.length || !(editable || sound.sung.some((v) => v.plays))) return null;
  return (
    <VStack spacing="xs" width="reading">
      {sound.sung.map((v) => (
        <Voice key={v.voice} sound={sound} voice={v} />
      ))}
    </VStack>
  );
}

function Voice({ sound, voice }: { sound: SoundRecord; voice: SoundRecord["sung"][number] }) {
  const { editable, run } = useFlow();
  const { on, toggle } = useRecording(voice.plays);
  const jobs = sound.jobs.filter((j) => j.kind === "voice" && j.note === voice.voice);
  const live = jobs.find(isLive);
  const failed = failedOf(jobs);
  return (
    <HStack spacing="sm" className="min-h-hit">
      <div className="min-w-0 flex-1">
        <Text>{voice.name}</Text>
        {failed ? (
          <Text font="subhead" color="danger">
            {failed.detail || "It was not made."}
          </Text>
        ) : null}
      </div>
      {live ? (
        <Text font="subhead" color="tertiary">
          {isRunning(live)
            ? "Being sung"
            : sound.stalled
              ? "The studio may not be running"
              : "Waiting to be sung"}
        </Text>
      ) : null}
      {voice.plays ? (
        <Chip icon={on ? <PauseGlyph /> : <PlayGlyph />} onClick={toggle}>
          {on ? "Pause" : "Play"}
        </Chip>
      ) : null}
      {editable && !live ? (
        <Chip onClick={() => void run(hearVoice(sound.id, voice.voice))}>
          {failed ? "Try again" : voice.plays ? "Sing again" : "Hear it"}
        </Chip>
      ) : null}
    </HStack>
  );
}

/** The longest recording ElevenLabs listens to, in seconds. */
const LONGEST = 600;

/** A recording of ours brought for the sound to be written from. */
function BringRecording({ sound }: { sound: string }) {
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
      <Chip disabled={busy} onClick={() => file.current?.click()}>
        Add our own recording
      </Chip>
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
