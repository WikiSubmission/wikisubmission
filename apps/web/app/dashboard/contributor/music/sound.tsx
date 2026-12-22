"use client";

import { Artwork, ButtonLink } from "@ws/ui";
import {
  Flow,
  FlowBody,
  FlowHead,
  FlowName,
  FlowText,
  type FlowWord,
  Making,
  namesOf,
} from "../../_frame/flow";
import { RemoveRecord } from "../../_frame/remove-record";
import { draftSound, removeSound, setSound } from "./actions";
import { musicHome, trackIn } from "./links";
import { isLive, isRunning } from "./music";
import type { SoundRecord, TrackLine } from "./reads";
import { TrackRows } from "./rows";

/**
 * One sound: what it reminds the team of, what is heard in it and what never is, how fast, and how
 * its covers look, with every track made in it. Saying what to change has SubmissionAI draft it
 * again; a word pressed changes that alone.
 */
export function SoundPage({ sound, tracks }: { sound: SoundRecord; tracks: TrackLine[] }) {
  const set = (fact: string) => (v: string) => setSound(sound.id, fact, v);
  const drafting = sound.jobs.some(isLive);
  const running = sound.jobs.some(isRunning);
  const asks = (key: string, text: string, prompt: string, value = text): FlowWord => ({
    key,
    text,
    ask: { prompt, value },
    save: set(key),
  });
  const said = (list: string[]) => namesOf(list.length ? list : ["nothing yet"]);
  const live = tracks.filter((t) => t.live && t.drawing);
  const model = live.find((t) => t.id === sound.model_track);
  const drafted = sound.description !== "" || sound.wanted.length > 0;
  const heard = asks(
    "wanted",
    said(sound.wanted),
    "What should be heard in it?",
    sound.wanted.join(", "),
  );
  const never = asks(
    "refused",
    said(sound.refused),
    "What should never be in it?",
    sound.refused.join(", "),
  );
  const pace = asks(
    "tempo",
    sound.tempo_low === sound.tempo_high
      ? `${sound.tempo_low}`
      : `${sound.tempo_low} to ${sound.tempo_high}`,
    "How fast? Slow, or 60 to 80",
  );
  // What a person wrote may close with a full stop, which the sentence brings itself.
  const plain = (v: string) => v.replace(/[.\s]+$/u, "");
  const reminds = asks(
    "inspiration",
    plain(sound.inspiration) || "what",
    "What should it remind you of?",
    sound.inspiration,
  );
  const line = {
    label: "What to change in the sound",
    placeholder: running
      ? "Being drafted"
      : drafting
        ? "Waiting to be drafted"
        : "Say what to change",
    send: (note: string) => draftSound(sound.id, note),
  };
  return (
    <Flow line={line} live={drafting || tracks.some((t) => t.drawn)}>
      <FlowBody>
        <FlowHead
          picture={
            <Making on={running}>
              <Artwork seed={sound.id} size="fill" drawing={sound.drawing} />
            </Making>
          }
          name={<FlowName label="Name" value={sound.name} save={set("name")} />}
          parts={[
            "Inspired by ",
            reminds,
            ".",
            ...(drafted
              ? [" With ", heard, ", never ", never, ". ", pace, " beats a minute."]
              : []),
            ...(model
              ? [
                  " Held to ",
                  {
                    key: "model",
                    text: model.title,
                    value: model.id,
                    choices: live.map((t) => ({ value: t.id, label: t.title })),
                    save: set("model"),
                  } satisfies FlowWord,
                  ".",
                ]
              : []),
          ]}
          acts={
            <ButtonLink href={trackIn(sound.id)} size="large" variant="primary">
              Make a track
            </ButtonLink>
          }
        />
        <FlowText
          title="How it sounds"
          value={sound.description}
          save={set("description")}
          placeholder="What it is, in a few words"
        />
        <FlowText
          title="How its covers look"
          value={sound.look}
          save={set("look")}
          placeholder="Their colors, light and materials"
        />
        <FlowText
          title="Who sings it"
          value={sound.voice}
          save={set("voice")}
          placeholder="The voice of a sung track in it"
        />
        <TrackRows title="Made in it" tracks={tracks} />
        {tracks.length ? null : (
          <RemoveRecord
            label="Remove sound"
            note="This cannot be undone."
            remove={() => removeSound(sound.id)}
            back={musicHome}
          />
        )}
      </FlowBody>
    </Flow>
  );
}
