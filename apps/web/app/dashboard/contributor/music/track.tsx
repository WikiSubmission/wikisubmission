"use client";

import { loudnessOf } from "@ws/db/contract";
import {
  Artwork,
  Avatar,
  Button,
  ButtonLink,
  Card,
  DownloadGlyph,
  PhotoGlyph,
  PlusGlyph,
  RefreshGlyph,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { tried } from "../../../../lib/dashboard/refusals";
import { longDay } from "../../../../lib/format";
import { needsNote, RIGHTS, saveHref, trackHref } from "../../../../lib/music";
import {
  Flow,
  FlowBody,
  FlowFeatured,
  FlowHead,
  FlowName,
  FlowPicture,
  FlowStanding,
  FlowText,
  type FlowWord,
  namesOf,
  StandingDot,
  UNLISTED_SAYS,
  useFlow,
} from "../../_frame/flow";
import { PublicPage } from "../../_frame/public-page";
import {
  drawCover,
  makeLive,
  removeCover,
  removeTrack,
  setBy,
  setFeatured,
  setHeard,
  setTrack,
  setTrackCover,
  setTrackFile,
  setTrackWords,
} from "./actions";
import { DrawnPictures, drawingLine } from "./drawn-pictures";
import { musicHome } from "./links";
import { gapOf } from "./music";
import type { ArtistLine, GenreLine, TrackRecord } from "./reads";
import { accepting, RECORDINGS, recordingLength, refusal, sendFile } from "./upload";
import { RecordingWave } from "./wave";

interface TrackProps {
  track: TrackRecord;
  artists: ArtistLine[];
  genres: GenreLine[];
}

/** A right as the sentence says it, after "filed under Reggae,". */
const RIGHT_SAID: Record<string, string> = {
  original: "their own work",
  permission: "shared with permission",
  licensed: "licensed",
  public_domain: "in the public domain",
};

/**
 * One track: its cover, name and what it is as a sentence, the act that makes it live, and beneath
 * them its recording and its lyrics. The Line comes only to ask or to draw its cover.
 */
export function TrackPage(props: TrackProps) {
  const { track } = props;
  const [covering, setCovering] = useState(false);
  return (
    <Flow
      line={
        covering
          ? drawingLine({
              drawn: track.covers,
              drawing: track.drawing,
              stalled: track.stalled,
              onClear: () => setCovering(false),
              send: (note) => drawCover(track.id, note),
            })
          : undefined
      }
      live={track.drawing}
    >
      <FlowBody>
        <Head {...props} covering={covering} setCovering={setCovering} />
        <Recording track={track} />
        <FlowText
          key={track.id}
          title="Lyrics"
          font="reading"
          value={track.lyrics}
          save={(v) => setTrackWords(track.id, v)}
          placeholder="Write the lyrics here"
        />
      </FlowBody>
    </Flow>
  );
}

/** The words of a track's sentence, each with its choices or its question. */
function wordsFor({ track, artists, genres }: TrackProps): Array<string | FlowWord> {
  const set = (fact: string) => (v: string) => setTrack(track.id, fact, v);
  const day = new Date();
  const ago = (days: number) => {
    const d = new Date(day.getTime() - days * 86_400_000);
    return d.toISOString().slice(0, 10);
  };

  const by: FlowWord = {
    key: "by",
    text: track.artists.length ? namesOf(track.artists.map((a) => a.name)) : "who is it by",
    missing: !track.artists.length,
    value: track.artists.length === 1 ? track.artists[0]?.id : undefined,
    choices: artists.map((a) => ({
      value: a.id,
      label: a.name,
      picture: <Avatar name={a.name} src={a.picture} size="fill" />,
    })),
    ask: { prompt: "Who is it by?", more: "Someone else" },
    // Several names said at once are credited in the order they are said.
    save: async (v, said) => {
      if (!said) return setBy(track.id, [v]);
      const names = v.split(/\s*(?:,|&|\band\b)\s*/iu).filter(Boolean);
      const known = names.map((n) => artists.find((a) => a.name.toLowerCase() === n.toLowerCase()));
      return known.length > 1 && known.every(Boolean)
        ? setBy(
            track.id,
            known.map((a) => (a as ArtistLine).id),
          )
        : setBy(track.id, { name: v });
    },
  };
  const genre: FlowWord = {
    key: "genre",
    text: track.genre?.name ?? "choose a genre",
    // Listeners browse by genre, so it is asked for, though a track may go live without one.
    missing: !track.genre,
    value: track.genre?.id,
    choices: genres.map((g) => ({ value: g.id, label: g.name })),
    save: set("genre"),
  };
  const date: FlowWord = {
    key: "date",
    text: track.released ? longDay(track.released) : "which day",
    value: track.released ?? undefined,
    choices: [
      { value: ago(0), label: "Today" },
      { value: ago(1), label: "Yesterday" },
    ],
    ask: {
      prompt: "Which day did it come out?",
      value: track.released ? longDay(track.released) : "",
      more: "Another day",
    },
    save: set("released"),
  };
  const out =
    track.live || track.released
      ? [track.live ? " Live, out since " : " Out since ", date, "."]
      : [" Not live yet."];

  const why: FlowWord = {
    key: "why",
    text: track.rights ? (RIGHT_SAID[track.rights] ?? "") : "why we may share it",
    missing: !track.rights,
    value: track.rights ?? undefined,
    choices: RIGHTS.map((r) => ({
      value: r.value,
      label: `${RIGHT_SAID[r.value]?.[0]?.toUpperCase()}${RIGHT_SAID[r.value]?.slice(1)}`,
    })),
    save: set("rights"),
  };
  const note: FlowWord = {
    key: "note",
    text: track.note || (track.rights === "licensed" ? "which license" : "who gave it"),
    missing: !track.note,
    ask: {
      prompt:
        track.rights === "licensed"
          ? "Which license, and whose?"
          : "Who gave permission, and when?",
      value: track.note,
    },
    save: set("note"),
  };
  return [
    "By ",
    by,
    track.genre ? ", filed under " : ", ",
    genre,
    ", ",
    why,
    ...(needsNote(track.rights) ? [" (", note, ")"] : []),
    ".",
    ...out,
  ];
}

function Head({
  covering,
  setCovering,
  ...props
}: TrackProps & {
  /** Whether its covers are open to be changed. */
  covering: boolean;
  setCovering: (to: boolean) => void;
}) {
  const { track } = props;
  const { editable, run, need, open, close, say, focusLine } = useFlow();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const gap = gapOf({
    heard: track.src !== null,
    artists: track.artists.length,
    rights: track.rights,
    note: track.note,
  });
  const covers = covering && !open;
  // One thing is open at a time: a word's choices put the covers away, and closing them brings
  // nothing back.
  useEffect(() => {
    if (open && covering) setCovering(false);
  }, [open, covering, setCovering]);
  const artwork = (
    <Artwork src={track.artwork} seed={track.id} size="fill" making={track.drawing} />
  );
  const act = async (
    save: Promise<string | null>,
    said: string,
    undo?: () => Promise<string | null>,
  ) => {
    setBusy(true);
    const kept = await run(save, said, undo);
    setBusy(false);
    return kept;
  };
  const draw =
    editable && !covers && !track.drawing ? (
      <Button
        // Said as where the track stands is, which it follows: in the success ink once there is one.
        size="large"
        positive={!!track.cover}
        onClick={() => {
          close();
          setCovering(true);
          focusLine();
        }}
      >
        {track.cover ? <StandingDot live /> : <PhotoGlyph aria-hidden />}
        {!track.cover
          ? "Draw a cover"
          : track.covers.some((c) => c.path === track.cover)
            ? "Cover drawn"
            : "Cover added"}
      </Button>
    ) : null;
  const standing = (
    <FlowStanding
      value={track.live ? "live" : "unlisted"}
      busy={busy}
      choices={[
        { value: "live", label: "Live", says: "Listeners hear it", live: true },
        { value: "unlisted", label: "Unlisted", says: UNLISTED_SAYS },
      ]}
      choose={(next) => {
        if (next === "unlisted")
          return void act(setHeard(track.id, false), `${track.title} is unlisted`, () =>
            setHeard(track.id, true, track.featured),
          );
        if (gap === "recording") return say("It needs a recording first.");
        if (gap) return need(gap);
        void act(makeLive(track.id), `${track.title} is live`, () => setHeard(track.id, false));
      }}
      remove={{
        label: "Delete track",
        note: track.live
          ? "Listeners no longer hear it. This cannot be undone."
          : "This cannot be undone.",
        remove: () => removeTrack(track.id),
        onRemoved: () => router.push(musicHome, { scroll: false }),
      }}
    />
  );
  return (
    <VStack spacing="lg">
      <FlowHead
        picture={
          <FlowPicture
            label="Change the cover"
            open={covers}
            onPress={() => {
              close();
              setCovering(!covers);
            }}
          >
            {artwork}
          </FlowPicture>
        }
        name={
          <FlowName
            label="Title"
            value={track.title}
            save={(v) => setTrack(track.id, "title", v)}
          />
        }
        parts={wordsFor(props)}
        acts={
          track.live ? (
            <>
              {editable ? (
                <>
                  {standing}
                  <FlowFeatured
                    featured={track.featured}
                    says="It leads Music's front"
                    busy={busy}
                    choose={(on) =>
                      void act(setFeatured(track.id, on), on ? "Featured" : "No longer featured")
                    }
                  />
                  {draw}
                </>
              ) : null}
              {/* A row of its own beneath what is done to the track, as it only leads to it. */}
              <div className="basis-full">
                <OpenTrack track={track} />
              </div>
            </>
          ) : (
            <>
              {standing}
              {draw}
            </>
          )
        }
      />
      {covers ? (
        <DrawnPictures
          a="cover"
          drawn={track.covers}
          worn={track.cover ?? ""}
          src={track.artwork}
          plain={{ seed: track.id }}
          folder={`tracks/${track.id}`}
          wear={(path) => setTrackCover(track.id, path)}
          remove={removeCover}
        />
      ) : null}
    </VStack>
  );
}

/** A recording kept to this device, under its track's name. */
function SaveRecording({ src, title }: { src: string; title: string }) {
  return (
    <ButtonLink as="a" href={saveHref(src, title)} download>
      <DownloadGlyph aria-hidden />
      Download
    </ButtonLink>
  );
}

/** The way to the track as listeners have it, on the recording they hear. */
function OpenTrack({ track }: { track: TrackRecord }) {
  return <PublicPage href={trackHref(track.slug)} label="Open in music" size="large" />;
}

/** The recording, heard as listeners do, and the way to replace it. */
function Recording({ track }: { track: TrackRecord }) {
  const { editable, run, say } = useFlow();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const peaks = usePeaks(track.src);
  const bring = async (recording: File) => {
    const why = refusal(recording, RECORDINGS);
    if (why) return say(why, "danger");
    setBusy(true);
    // The recording replaced stays in the bucket, so it can be put back.
    const { audio, duration } = track;
    await run(
      (async () => {
        const seconds = await recordingLength(recording).catch(() => null);
        if (!seconds) return "This recording could not be read.";
        const sent = await sendFile(`tracks/${track.id}`, recording, RECORDINGS);
        return "error" in sent ? sent.error : setTrackFile(track.id, sent.path, seconds);
      })(),
      "The recording is changed",
      audio && duration ? () => setTrackFile(track.id, audio, duration) : undefined,
    );
    setBusy(false);
  };
  const replace = editable ? (
    <>
      <Button disabled={busy} onClick={() => file.current?.click()}>
        {track.src ? <RefreshGlyph aria-hidden /> : <PlusGlyph aria-hidden />}
        {track.src ? "Replace recording" : "Add recording"}
      </Button>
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
    </>
  ) : null;
  return (
    <section aria-label="Recording">
      <Card>
        {track.src ? (
          <RecordingWave
            title={track.title}
            src={track.src}
            seconds={track.duration ?? 0}
            peaks={peaks}
          >
            {replace}
            <SaveRecording src={track.src} title={track.title} />
          </RecordingWave>
        ) : (
          replace
        )}
      </Card>
    </section>
  );
}

/** How loud a recording is from start to end, read from the file once the page is up. */
function usePeaks(src: string | null) {
  const [peaks, setPeaks] = useState<number[]>([]);
  useEffect(() => {
    setPeaks([]);
    // Only an mp3 says how loud it is without being decoded.
    if (!src?.endsWith(".mp3")) return;
    const gone = new AbortController();
    void tried(
      fetch(src, { signal: gone.signal })
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((file) => {
          if (!gone.signal.aborted) setPeaks(loudnessOf(new Uint8Array(file)));
        }),
    );
    return () => gone.abort();
  }, [src]);
  return peaks;
}
