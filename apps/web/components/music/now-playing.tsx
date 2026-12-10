"use client";

import {
  Artwork,
  BackwardGlyph,
  BookGlyph,
  CloseGlyph,
  clock,
  cn,
  ForwardGlyph,
  focusRing,
  GlyphButton,
  GlyphLink,
  HStack,
  List,
  LyricsGlyph,
  MediaStage,
  NavLink,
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
import { artistHref, creditLine, SKIP_BACK, SKIP_FORWARD } from "../../lib/music";
import { localStore } from "../../lib/storage";
import { Favorite } from "./favorite";
import { useMusic, usePlayhead, VideoStage } from "./music";
import { ShareTrack, shareLink } from "./share-track";

type View = "artwork" | "lyrics" | "queue";

/** Kept in this browser once the listener turns a track's lyrics off, until they turn them on. */
const KEPT_LYRICS = "ws.music.lyrics";

function lyricsKeptOff(): boolean {
  return localStore.read(KEPT_LYRICS, (raw) => raw === "off");
}

/** A private window keeps nothing; the choice holds for the visit. */
function keepLyricsOff(off: boolean) {
  if (off) localStore.write(KEPT_LYRICS, "off");
  else localStore.remove(KEPT_LYRICS);
}

/** What a press on repeat turns it to, by what it was: off, then the list, then the one track. */
const REPEAT_SAID = {
  off: "Repeating the list",
  all: "Repeating this track",
  one: "Repeat off",
} as const;

/**
 * The full player, as Apple Music's Now Playing: over the page in the one sheet at its full
 * height, lowered by its chevron or a pull, with no scroll. The track's artwork as large as the
 * room the controls leave (`MediaStage`); its title and
 * its artists (each the way to theirs) with Share (its link, which opens it playing) and the heart
 * that keeps it; the scrubber, the time gone
 * and the time left; shuffle, the track before, play or pause, the track after and repeat (a change
 * of shuffle or repeat said in a toast); the volume, where the browser lets a page set it; and at
 * the foot the lyrics and the queue, each shown in the artwork's place while on (a track with
 * lyrics shows them from the start, until the listener turns them off on any track), and the x that
 * stops the music, the mini player and the sheet with it. A Library recording, as the app's: its
 * credit, Share (its page's link) and no heart; fifteen-second skips in the transport, with no
 * shuffle or repeat; and at the foot its transcript, lit line by line in the artwork's place,
 * which it opens on, and the way to its page in the Library. A video shows its picture in the
 * artwork's place.
 */
export function NowPlaying() {
  const music = useMusic();
  const [view, setView] = useState<View>("artwork");
  // Said inside the sheet, which as a modal stands above the body.
  const { toast, show } = useToast({ inline: true });
  const track = music?.current;
  const open = Boolean(music?.expanded && track);
  const work = track?.work;
  const cues = useTranscript(work?.id);
  // The listener turned lyrics off, on any track: they stay off until turned on again.
  const [lyricsOff, setLyricsOff] = useState(lyricsKeptOff);
  // A track with words rests on its lyrics unless they were turned off; one without rests on
  // its artwork. A recording opens on its transcript, the way to follow it, once it has one.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!track) return;
    if (work) {
      if (cues?.length && opened.current !== track.id) {
        opened.current = track.id;
        setView("lyrics");
      } else if (view === "queue" || (view === "lyrics" && !cues?.length)) setView("artwork");
    } else if (view === "lyrics" && !track.lyrics) setView("artwork");
    else if (view === "artwork" && track.lyrics && !lyricsOff) setView("lyrics");
  }, [track, work, cues, view, lyricsOff]);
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
  // A track's lyrics turned off or on by hand is the listener's choice for every track.
  const toggleLyrics = () => {
    const off = view === "lyrics";
    setLyricsOff(off);
    keepLyricsOff(off);
    setView(off ? "artwork" : "lyrics");
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      title="Now Playing"
      dismiss="lower"
      scroll="child"
      fill
      // Ends the music: the mini player goes and the sheet closes; the chevron only lowers it.
      actions={
        <SheetButton aria-label="Stop the music" onClick={music.stop}>
          <CloseGlyph />
        </SheetButton>
      }
    >
      <VStack spacing="md" className="min-h-0 flex-1">
        <MediaStage>
          {view === "lyrics" && work ? (
            <TranscriptInPlace key={work.id} cues={cues ?? NO_CUES} onSeek={music.seek} />
          ) : view === "lyrics" ? (
            <Lyrics id={track.id} />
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
        <HStack spacing="sm">
          <VStack spacing="xs" className="min-w-0 flex-1">
            <Text font="title" className="truncate">
              {track.title}
            </Text>
            <Text font="lead" color="secondary" className="truncate">
              {work
                ? work.credit
                : track.artists.map((a, i) => (
                    <Fragment key={a.slug}>
                      {i ? (i === track.artists.length - 1 ? " & " : ", ") : null}
                      <NavLink href={artistHref(a.slug)} font="lead" onClick={close}>
                        {a.name}
                      </NavLink>
                    </Fragment>
                  ))}
            </Text>
          </VStack>
          {/* The glyphs' own edges meet the column's, their round targets reaching past it, as
              the scrubber and the times beneath do. */}
          <HStack spacing="xs" className="-mr-xs">
            {work ? (
              // A recording is shared by its page in the Library, and is no one's favorite.
              <GlyphButton
                aria-label={`Share ${track.title}`}
                title="Share"
                onClick={() => {
                  void shareLink(
                    `${window.location.origin}/library/work/${work.slug}`,
                    track.title,
                  ).then((said) => said && show(said));
                }}
              >
                <ShareGlyph />
              </GlyphButton>
            ) : (
              <>
                <ShareTrack
                  slug={track.slug}
                  title={track.title}
                  by={creditLine(track.artists)}
                  say={show}
                />
                <Favorite id={track.id} title={track.title} />
              </>
            )}
          </HStack>
        </HStack>
        <PlaceInTrack title={track.title} onSeek={music.seek} />
        <HStack spacing="sm" alignment="center" className="-mx-xs justify-between">
          {work ? null : (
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
          {work ? null : (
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
            <PlayerToggle
              label="Lyrics"
              pressed={view === "lyrics"}
              disabled={!track.lyrics}
              onClick={toggleLyrics}
            >
              <LyricsGlyph />
            </PlayerToggle>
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

/** A track's words, read when first shown. */
function Lyrics({ id }: { id: string }) {
  const [words, setWords] = useState<{ id: string; text: string } | null>(null);
  useEffect(() => {
    let live = true;
    void browserAuth()
      .from("music_tracks")
      .select("lyrics")
      .eq("id", id)
      .maybeSingle()
      .then(({ data }) => {
        if (live) setWords({ id, text: data?.lyrics ?? "" });
      });
    return () => {
      live = false;
    };
  }, [id]);
  return (
    <div className="size-full overflow-y-auto">
      <Text font="lead" className="whitespace-pre-line">
        {words?.id === id ? words.text : ""}
      </Text>
    </div>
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

/** How long a hand on the transcript keeps it from following the recording. */
const HELD_MS = 4000;

/**
 * A recording's transcript, as the app shows it while it plays and as a song's lyrics stand: the
 * line being said in the first ink, the rest held back, the view following the line with its top
 * a third of the way down, or higher where a long line would run past the foot, never above the
 * view's top, so a line is read from its start. A press on a line plays from there. Moving the words by hand stops them following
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
      top: line.offsetTop - Math.max(0, Math.min(room * 0.3, room - line.offsetHeight)),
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
    <div ref={box} className="relative size-full overflow-y-auto">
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
            className={cn("rounded-control text-start", focusRing)}
          >
            <Text as="span" font="lead" color={i === current ? "primary" : "tertiary"}>
              {c.body}
            </Text>
          </button>
        ))}
      </VStack>
    </div>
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
    <VStack spacing="sm" className="size-full overflow-y-auto">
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
                subtitle={creditLine(s.artists)}
                trailing={clock(s.duration)}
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
  );
}

/** The scrubber, redrawn every frame on its own while the track plays. */
function PlaceInTrack({ title, onSeek }: { title: string; onSeek: (seconds: number) => void }) {
  const head = usePlayhead();
  return (
    <Scrubber value={head.time} max={head.length} onSeek={onSeek} label={`Position in ${title}`} />
  );
}
