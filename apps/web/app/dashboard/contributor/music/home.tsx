"use client";

import {
  Artwork,
  Avatar,
  Button,
  Geometry,
  Line,
  MediaTile,
  PickAdd,
  PickTile,
  PickTiles,
  Shelf,
  TextLink,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { tried } from "../../../../lib/dashboard/refusals";
import {
  Flow,
  FlowBody,
  FlowPart,
  type FlowWord,
  FlowWords,
  Making,
  useFlow,
} from "../../_frame/flow";
import {
  addNamed,
  addSound,
  addTrack,
  removeTrack,
  setLimit,
  setTrackFile,
  startTracks,
} from "./actions";
import { artistPage, genrePage, soundPage, trackPage } from "./links";
import { heardAs, type Month } from "./music";
import type { ArtistLine, GenreLine, SoundLine, TrackLine } from "./reads";
import { TrackRows } from "./rows";
import { accepting, RECORDINGS, recordingLength, refusal, sendFile } from "./upload";

interface HomeProps {
  tracks: TrackLine[];
  sounds: SoundLine[];
  artists: ArtistLine[];
  genres: GenreLine[];
  month: Month;
  /** Whether the viewer sets the month's limits. */
  sets: boolean;
  /** The sound chosen as the page opens, from a sound's own page. */
  sound: string | null;
}

/**
 * Music: say what a track should be, or add a recording, and see it made; beneath, what is not
 * live yet and everything that is. What is typed also finds a live track, so there is no search
 * beside the Line.
 */
export function MusicHome(props: HomeProps) {
  return (
    <Flow live={props.tracks.some((t) => t.drawn) || props.sounds.some((s) => s.drafting)}>
      <Home {...props} />
    </Flow>
  );
}

/** A picture of a sound at a pick's size. */
const soundPicture = (s: SoundLine) => (
  <Geometry intensity="fill" seed={s.id} kind={s.drawing.kind} tone={s.drawing.tone} />
);

function Home({ tracks, sounds, artists, genres, month, sets, sound }: HomeProps) {
  const { editable } = useFlow();
  const router = useRouter();
  const [draft, setDraft] = useState("");
  // Only a line that is still one thing finds: a second line is a second track.
  const query = useDeferredValue(draft).trim().toLowerCase();
  const live = tracks.filter((t) => t.live);
  const found = query
    ? live.filter((t) => [t.title, ...t.by, t.under].join(" ").toLowerCase().includes(query))
    : live;
  const open = tracks.filter((t) => !t.live).sort((a, b) => b.created.localeCompare(a.created));

  const goes = (to: (id: string) => string) => async (id: string) => {
    router.push(to(id));
    return null;
  };
  const adds = (kind: "artist" | "genre", to: (id: string) => string) => async (name: string) => {
    const made = await addNamed(kind, name);
    if ("error" in made) return made.error;
    router.push(to(made.id));
    return null;
  };
  const browse: FlowWord[] = [
    {
      key: "genres",
      leads: true,
      text: `${genres.length} ${genres.length === 1 ? "genre" : "genres"}`,
      choices: genres.map((g) => ({ value: g.id, label: g.name })),
      ...(editable
        ? { ask: { prompt: "What should the new genre be called?", more: "Add genre" } }
        : {}),
      save: (v, said) => (said ? adds("genre", genrePage) : goes(genrePage))(v),
    },
    {
      key: "artists",
      leads: true,
      text: `${artists.length} ${artists.length === 1 ? "artist" : "artists"}`,
      choices: artists.map((a) => ({
        value: a.id,
        label: a.name,
        picture: <Avatar name={a.name} src={a.picture} size="fill" />,
      })),
      ...(editable
        ? { ask: { prompt: "What is the new artist's name?", more: "Add artist" } }
        : {}),
      save: (v, said) => (said ? adds("artist", artistPage) : goes(artistPage))(v),
    },
  ];
  const limits = { minutes: month.minutes, covers: month.covers, dollars: month.dollars };
  const limit = (key: keyof typeof limits, text: string, prompt: string): string | FlowWord =>
    sets
      ? {
          key,
          text,
          ask: { prompt, value: String(limits[key]) },
          save: (v) => setLimit(key, v, limits),
        }
      : text;
  const made = Math.round(month.used.seconds / 60);
  return (
    <FlowBody>
      {editable ? (
        <MakeLine draft={draft} setDraft={setDraft} sounds={sounds} first={sound} />
      ) : null}
      {open.length ? (
        <FlowPart title="In the making">
          <Shelf label="In the making" size="large">
            {open.map((t) => (
              <MediaTile
                key={t.id}
                href={trackPage(t.id)}
                artwork={
                  <Making on={t.making}>
                    <Artwork
                      src={t.artwork}
                      seed={t.id}
                      size="fill"
                      drawing={t.drawing}
                      glyph={!t.making}
                    />
                  </Making>
                }
                title={t.title}
                subtitle={t.standing}
              />
            ))}
          </Shelf>
        </FlowPart>
      ) : null}
      {/* A line that is not a track's name leaves the list as it was, since it is being written. */}
      <TrackRows title="Live" tracks={found.length ? found : live} />
      <FlowWords
        parts={[
          "Listeners browse ",
          browse[0] as FlowWord,
          " and ",
          browse[1] as FlowWord,
          ". At most ",
          limit("minutes", `${month.minutes} minutes`, "How many minutes a month, at most?"),
          " of music, ",
          limit("covers", `${month.covers} covers`, "How many covers a month, at most?"),
          " and ",
          limit("dollars", `$${month.dollars}`, "How many dollars a month, at most?"),
          ` of writing are made in a month. ${made} ${made === 1 ? "minute" : "minutes"} so far.`,
        ]}
      />
    </FlowBody>
  );
}

/** The Line at Music's head: a track a line, in a sound chosen by its drawing, or a recording. */
function MakeLine({
  draft,
  setDraft,
  sounds,
  first,
}: {
  draft: string;
  setDraft: (draft: string) => void;
  sounds: SoundLine[];
  first: string | null;
}) {
  const { run, say } = useFlow();
  const router = useRouter();
  const [sound, setSound] = useState(first);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  // Sent here from a sound's page to say what the track should be.
  useEffect(() => {
    if (first) field.current?.focus();
  }, [first]);

  const send = async () => {
    if (!draft.trim()) return say("Say what it should be.");
    setBusy(true);
    if (adding) {
      const made = await tried(addSound(draft));
      setBusy(false);
      if (typeof made === "string" || "error" in made)
        return say(typeof made === "string" ? made : made.error, "danger");
      setDraft("");
      setAdding(false);
      setSound(made.id);
      return say("The sound is added");
    }
    const started = await tried(startTracks(draft, sound));
    setBusy(false);
    if (typeof started === "string" || "error" in started)
      return say(typeof started === "string" ? started : started.error, "danger");
    setDraft("");
    setSound(null);
    const [one, ...more] = started.made;
    void run(
      Promise.resolve(null),
      more.length ? `${started.made.length} tracks are added` : `${one?.title} is added`,
      async () => {
        const gone = await Promise.all(started.made.map((t) => removeTrack(t.id)));
        return gone.find(Boolean) ?? null;
      },
    );
  };

  /** A recording brought: its track is made, the file sent to its folder, then its page opened. */
  const bring = async (brought: File) => {
    const why = refusal(brought, RECORDINGS);
    if (why) return say(why, "danger");
    setBusy(true);
    const kept = await run(
      (async () => {
        const seconds = await recordingLength(brought).catch(() => null);
        if (!seconds) return "This recording could not be read.";
        const track = await addTrack(brought.name.replace(/\.[^.]+$/u, "").replace(/_+/gu, " "));
        if ("error" in track) return track.error;
        const sent = await sendFile(`tracks/${track.id}`, brought, RECORDINGS);
        const failed =
          "error" in sent ? sent.error : await setTrackFile(track.id, sent.path, seconds);
        if (failed) {
          // A track with nothing to hear would stand in the shelf for no reason.
          await removeTrack(track.id);
          return failed;
        }
        router.push(trackPage(track.id));
        return null;
      })(),
    );
    if (!kept) setBusy(false);
  };

  const chosen = sounds.find((s) => s.id === sound);
  return (
    <Line
      label={adding ? "What the new sound should remind you of" : "What the track should be"}
      placeholder={
        adding ? "What should the new sound remind you of?" : "A verse, a moment, or a feeling"
      }
      value={draft}
      onChange={setDraft}
      onSend={() => void send()}
      action={adding ? "Draft it" : "Make it"}
      finds
      busy={busy}
      fieldRef={field}
      onEscape={() => {
        setAdding(false);
        setSound(null);
      }}
      note={
        adding ? null : draft.trim() ? (
          heardAs(draft, sounds, sound)
        ) : chosen ? (
          <TextLink href={soundPage(chosen.id)}>About {chosen.name}</TextLink>
        ) : null
      }
      accessory={
        <>
          <Button disabled={busy} onClick={() => file.current?.click()}>
            Add recording
          </Button>
          <input
            ref={file}
            type="file"
            hidden
            accept={accepting(RECORDINGS)}
            onChange={(e) => {
              const brought = e.target.files?.[0];
              e.target.value = "";
              if (brought) void bring(brought);
            }}
          />
        </>
      }
    >
      <PickTiles label="Sound">
        {sounds.map((s) => (
          <PickTile
            key={s.id}
            label={s.name}
            picture={soundPicture(s)}
            selected={s.id === sound}
            onSelect={() => {
              setAdding(false);
              setSound(s.id === sound ? null : s.id);
            }}
          />
        ))}
        <PickAdd
          label="Add sound"
          selected={adding}
          onSelect={() => {
            setSound(null);
            setAdding(!adding);
            field.current?.focus();
          }}
        />
      </PickTiles>
    </Line>
  );
}
