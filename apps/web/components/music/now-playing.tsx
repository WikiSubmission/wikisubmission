"use client";

import {
  Artwork,
  BackwardGlyph,
  BookGlyph,
  clock,
  cn,
  ForwardGlyph,
  focusRing,
  GlyphButton,
  GlyphLink,
  HStack,
  List,
  LyricsGlyph,
  MediaScroll,
  MediaStage,
  NavLink,
  PhotoGlyph,
  PlayButton,
  PlayerToggle,
  QueueGlyph,
  RepeatButton,
  Scrubber,
  ShareGlyph,
  Sheet,
  SheetButton,
  ShuffleGlyph,
  Text,
  TrackRow,
  useToast,
  VolumeSlider,
  VStack,
} from "@ws/ui";
import { Fragment, memo, useEffect, useRef, useState } from "react";
import { browserAuth } from "../../lib/auth/client";
import { currentCue, type TranscriptCue, transcriptCues } from "../../lib/library/transcript";
import { artistHref, creditLine, playableLine, SKIP_BACK, SKIP_FORWARD } from "../../lib/music";
import { lyricsParts } from "../../lib/music/lyrics";
import { fileHref } from "../../lib/studio";
import { Favorite } from "./favorite";
import { useMusic, usePlayhead, VideoStage } from "./music";
import { shareLink, shareTrack } from "./share-track";

type View = "artwork" | "lyrics" | "queue";

/** What a press on repeat turns it to, by what it was: off, then the list, then the one track. */
const REPEAT_SAID = {
  off: "Repeating the list",
  all: "Repeating this track",
  one: "Repeat off",
} as const;

/**
 * The full player, as Apple Music's Now Playing: over the page in the one sheet at its full
 * height, with no scroll. Its bar holds Share (the track's link, which opens it playing) and the x,
 * which puts the sheet away with the music playing on, as a pull does; the mini player's own x ends
 * the music. The track's artwork as large as the room the controls leave (`MediaStage`); its title,
 * the width of the sheet, and its artists (each the way to theirs); the scrubber, the time gone and
 * the time left; shuffle, the track before, play or pause, the track after and repeat (a change of
 * shuffle or repeat said in a toast); the volume, where the browser lets a page set it; and at the
 * foot the lyrics, the heart that keeps the track, and the queue. A track opens on its artwork,
 * its lyrics glyph orange where it has them; the lyrics and the queue take the artwork's place while
 * on, the artwork small beside the title over them, and stay from track to track until the sheet is
 * put away. A Library recording, as the app's: its credit, Share (its page's link) and no heart;
 * fifteen-second skips in the transport, with no shuffle or repeat; and at the foot its transcript,
 * lit line by line in the artwork's place, which it opens on, and the way to its page in the
 * Library. A sound from Studio steps along its collection, with no shuffle, repeat, lyrics or heart,
 * and has the way to its page there. A video shows its picture in the artwork's place.
 */
export function NowPlaying() {
  const music = useMusic();
  const [view, setView] = useState<View>("artwork");
  // Said inside the sheet, which as a modal stands above the body.
  const { toast, show } = useToast({ inline: true });
  const track = music?.current;
  const open = Boolean(music?.expanded && track);
  const work = track?.work;
  const file = track?.file;
  const cues = useTranscript(work?.id);
  // Each time the sheet comes up a track stands on its artwork, whatever was open when it was left.
  const [stood, setStood] = useState(false);
  if (open !== stood) {
    setStood(open);
    if (open && !work) setView("artwork");
  }
  // A recording opens on its transcript, the way to follow it, once it has one. Lyrics opened by
  // hand stay from track to track; one without them, or one after a recording, shows its artwork.
  const opened = useRef<string | null>(null);
  const recording = useRef(false);
  useEffect(() => {
    if (!track) return;
    const after = recording.current;
    recording.current = Boolean(work);
    if (work) {
      if (cues?.length && opened.current !== track.id) {
        opened.current = track.id;
        setView("lyrics");
      } else if (view === "queue" || (view === "lyrics" && !cues?.length)) setView("artwork");
    } else if (view === "lyrics" && (after || !track.lyrics)) setView("artwork");
  }, [track, work, cues, view]);
  // What the player says (a favorite kept, a file that did not play) is said here too while the
  // sheet is open, each saying once.
  const said = music?.said;
  const heard = useRef(0);
  useEffect(() => {
    if (!said || said.id === heard.current) return;
    heard.current = said.id;
    if (open) show(said.text, said.tone);
  }, [said, open, show]);
  if (!music || !track) return null;
  const close = () => music.expand(false);
  const toggleView = (v: View) => setView((was) => (was === v ? "artwork" : v));
  const share = async () => {
    const said = work
      ? // A recording is shared by its page in the Library.
        await shareLink(`${window.location.origin}/library/work/${work.slug}`, track.title)
      : file
        ? await shareLink(`${window.location.origin}${fileHref(file)}`, track.title)
        : await shareTrack(track.slug, track.title, creditLine(track.artists));
    if (said) show(said);
  };
  const by = (font: "lead" | "subhead") =>
    work || file
      ? playableLine(track)
      : track.artists.map((a, i) => (
          <Fragment key={a.slug}>
            {i ? (i === track.artists.length - 1 ? " & " : ", ") : null}
            <NavLink href={artistHref(a.slug)} font={font} onClick={close}>
              {a.name}
            </NavLink>
          </Fragment>
        ));
  return (
    <Sheet
      open={open}
      onClose={close}
      title="Now Playing"
      scroll="child"
      fill
      actions={
        <SheetButton aria-label={`Share ${track.title}`} onClick={() => void share()}>
          <ShareGlyph />
        </SheetButton>
      }
    >
      <VStack spacing="md" className="min-h-0 flex-1">
        {view === "artwork" ? null : (
          // The artwork small beside the title, as the stage goes to the words or the queue.
          <HStack spacing="sm">
            <Artwork src={track.artwork} seed={track.id} />
            <VStack spacing="xs" className="min-w-0 flex-1">
              <Text font="label" color="primary" className="truncate">
                {track.title}
              </Text>
              <Text font="subhead" color="secondary" className="truncate">
                {by("subhead")}
              </Text>
            </VStack>
          </HStack>
        )}
        <MediaStage>
          {view === "lyrics" && work ? (
            <TranscriptInPlace key={work.id} cues={cues ?? NO_CUES} onSeek={music.seek} />
          ) : view === "lyrics" ? (
            <Lyrics key={track.id} id={track.id} />
          ) : view === "queue" ? (
            <Queue />
          ) : open && track.video ? (
            // A video's picture stands where a track's artwork does, taken from its page.
            <VideoStage className="flex size-full items-center" />
          ) : (
            <Artwork src={track.artwork} seed={track.id} size="stage" />
          )}
          {toast}
        </MediaStage>
        {view === "artwork" ? (
          <VStack spacing="xs">
            <Text font="title" className="line-clamp-2">
              {track.title}
            </Text>
            <Text font="lead" color="secondary" className="truncate">
              {by("lead")}
            </Text>
          </VStack>
        ) : null}
        <PlaceInTrack title={track.title} onSeek={music.seek} />
        <HStack spacing="sm" alignment="center" className="-mx-xs justify-between">
          {work || file ? null : (
            <PlayerToggle
              label={music.shuffle ? "Shuffle is on" : "Shuffle is off"}
              pressed={music.shuffle}
              onClick={() => {
                music.setShuffle(!music.shuffle);
                show(music.shuffle ? "Shuffle off" : "Shuffle on");
              }}
            >
              <ShuffleGlyph />
            </PlayerToggle>
          )}
          {/* A recording skips within itself, as Podcasts does; a track steps along the list. */}
          <GlyphButton
            aria-label={work ? SKIP_BACK : "Previous"}
            onClick={() => (work ? music.skip(-1) : music.step(-1))}
          >
            <BackwardGlyph className="size-icon-lg" />
          </GlyphButton>
          <PlayButton
            playing={!music.paused}
            loading={music.loading}
            onClick={music.toggle}
            label={track.title}
            size="large"
          />
          <GlyphButton
            aria-label={work ? SKIP_FORWARD : "Next"}
            onClick={() => (work ? music.skip(1) : music.step(1))}
          >
            <ForwardGlyph className="size-icon-lg" />
          </GlyphButton>
          {work || file ? null : (
            <RepeatButton
              mode={music.repeat}
              onClick={() => {
                music.cycleRepeat();
                show(REPEAT_SAID[music.repeat]);
              }}
            />
          )}
        </HStack>
        {music.canSetVolume ? (
          <VolumeSlider value={music.volume} onChange={music.setVolume} className="-mx-xs" />
        ) : null}
        {work ? (
          <HStack spacing="sm" className="justify-around">
            <PlayerToggle
              label="Transcript"
              pressed={view === "lyrics"}
              available={Boolean(cues?.length)}
              disabled={!cues?.length}
              onClick={() => toggleView("lyrics")}
            >
              <LyricsGlyph />
            </PlayerToggle>
            <GlyphLink
              href={`/library/work/${work.slug}`}
              aria-label="Open in Library"
              title="Open in Library"
              onClick={close}
            >
              <BookGlyph />
            </GlyphLink>
          </HStack>
        ) : (
          <HStack spacing="sm" className="justify-around">
            {file ? (
              <GlyphLink
                href={fileHref(file)}
                aria-label="Open in Studio"
                title="Open in Studio"
                onClick={close}
              >
                <PhotoGlyph />
              </GlyphLink>
            ) : (
              <>
                <PlayerToggle
                  label="Lyrics"
                  pressed={view === "lyrics"}
                  available={track.lyrics}
                  disabled={!track.lyrics}
                  onClick={() => toggleView("lyrics")}
                >
                  <LyricsGlyph />
                </PlayerToggle>
                <Favorite id={track.id} title={track.title} />
              </>
            )}
            <PlayerToggle
              label="Playing next"
              pressed={view === "queue"}
              onClick={() => toggleView("queue")}
            >
              <QueueGlyph />
            </PlayerToggle>
          </HStack>
        )}
      </VStack>
    </Sheet>
  );
}

/**
 * A track's words, read when first shown, and set as large as the app sets them. What a part is
 * called ("Chorus") is a small heading over its words, so it is not read as sung.
 */
function Lyrics({ id }: { id: string }) {
  const [words, setWords] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void browserAuth()
      .from("music_tracks")
      .select("lyrics")
      .eq("id", id)
      .maybeSingle()
      .then(({ data }) => {
        if (live) setWords(data?.lyrics ?? "");
      });
    return () => {
      live = false;
    };
  }, [id]);
  // Nothing stands until they are read, so they fade in whole.
  if (words === null) return null;
  return (
    <MediaScroll label="Lyrics">
      <VStack spacing="lg">
        {lyricsParts(words).map((part, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a chorus returns under the same name, and the parts never change place
          <VStack key={i} spacing="xs">
            {part.name ? (
              <Text as="h3" font="label" color="secondary" dir="auto">
                {part.name}
              </Text>
            ) : null}
            {part.words ? (
              <Text font="title" dir="auto" className="whitespace-pre-line">
                {part.words}
              </Text>
            ) : null}
          </VStack>
        ))}
      </VStack>
    </MediaScroll>
  );
}

/** A recording's transcript, read once per work; null until read, empty where it has none. */
function useTranscript(work: string | undefined): TranscriptCue[] | null {
  const [read, setRead] = useState<{ work: string; cues: TranscriptCue[] } | null>(null);
  useEffect(() => {
    if (!work) return;
    let live = true;
    transcriptCues(browserAuth(), work).then(
      (cues) => live && setRead({ work, cues }),
      () => live && setRead({ work, cues: [] }),
    );
    return () => {
      live = false;
    };
  }, [work]);
  return work && read?.work === work ? read.cues : null;
}

/** Where a line's top keeps clear of the fades at the stage's head and foot (`.media-scroll`). */
const HEAD = 0.05;
const FOOT = 0.1;
/** How long a hand on the transcript keeps it from following the recording. */
const HELD_MS = 4000;

/**
 * A recording's transcript, as the app shows it while it plays and as a song's lyrics stand: the
 * line being said in the first ink, the rest held back, the view following the line with its top
 * a third of the way down, or higher where a long line would run into the fade at the foot, never
 * under the one at the head, so a line is read from its start. A press on a line plays from there. Moving the words by hand stops them following
 * for a few seconds, so a line further on can be found and pressed. Drawn again only as the line
 * changes.
 */
const Transcript = memo(function Transcript({
  cues,
  current,
  onSeek,
}: {
  cues: readonly TranscriptCue[];
  current: number;
  onSeek: (seconds: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const touched = useRef(0);
  // The first line lit is where the recording already is (opened at a timestamp, or reopened
  // midway): the view jumps there once, and only the lines after it are followed smoothly.
  const placed = useRef(false);
  useEffect(() => {
    const el = box.current;
    const line = el?.querySelector<HTMLElement>(`[data-cue="${current}"]`);
    if (!el || !line || Date.now() - touched.current < HELD_MS) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const room = el.clientHeight;
    el.scrollTo({
      top:
        line.offsetTop -
        Math.max(room * HEAD, Math.min(room * 0.3, room * (1 - FOOT) - line.offsetHeight)),
      behavior: still || !placed.current ? "auto" : "smooth",
    });
    placed.current = true;
  }, [current]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const hold = () => {
      touched.current = Date.now();
    };
    const by = ["wheel", "touchmove", "keydown"] as const;
    for (const e of by) el.addEventListener(e, hold, { passive: true });
    return () => {
      for (const e of by) el.removeEventListener(e, hold);
    };
  }, []);
  return (
    <MediaScroll ref={box} label="Transcript">
      <VStack spacing="md" alignment="leading">
        {cues.map((c, i) => (
          <button
            key={c.position}
            type="button"
            data-cue={i}
            onClick={() => {
              touched.current = 0;
              onSeek(c.start);
            }}
            title={`Plays from ${clock(c.start)}`}
            className={cn("-mx-xs rounded-control px-xs text-start", focusRing)}
          >
            <Text as="span" font="heading" color={i === current ? "primary" : "tertiary"}>
              {c.body}
            </Text>
          </button>
        ))}
      </VStack>
    </MediaScroll>
  );
});

const NO_CUES: readonly TranscriptCue[] = [];

/** The transcript with its line lit from the playhead, so the sheet around it is not redrawn. */
function TranscriptInPlace({
  cues,
  onSeek,
}: {
  cues: readonly TranscriptCue[];
  onSeek: (seconds: number) => void;
}) {
  const { time } = usePlayhead();
  return <Transcript cues={cues} current={currentCue(cues, time)} onSeek={onSeek} />;
}

/** What plays after the track playing; a press plays from there. */
function Queue() {
  const music = useMusic();
  if (!music) return null;
  const next = music.queue.slice(music.at + 1);
  return (
    <MediaScroll label="Playing next">
      <VStack spacing="sm">
        <Text as="h3" font="heading">
          Playing next
        </Text>
        {next.length ? (
          <List as="ol" aria-label="Playing next">
            {next.map((s, i) => (
              <li key={s.id}>
                <TrackRow
                  artwork={<Artwork src={s.artwork} seed={s.id} />}
                  title={s.title}
                  subtitle={playableLine(s)}
                  {...(s.duration ? { trailing: clock(s.duration) } : {})}
                  onPlay={() => music.jump(music.at + 1 + i)}
                />
              </li>
            ))}
          </List>
        ) : (
          <Text color="secondary">
            {music.repeat === "all"
              ? "The list starts again after this track."
              : "Nothing after this track."}
          </Text>
        )}
      </VStack>
    </MediaScroll>
  );
}

/** The scrubber, redrawn every frame on its own while the track plays. */
function PlaceInTrack({ title, onSeek }: { title: string; onSeek: (seconds: number) => void }) {
  const head = usePlayhead();
  return (
    <Scrubber value={head.time} max={head.length} onSeek={onSeek} label={`Position in ${title}`} />
  );
}
