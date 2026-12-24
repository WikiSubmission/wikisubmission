"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { holdAudio, takeAudio } from "../lib/audio-focus";

/** A recording as a page plays it: what tells it apart, and where it streams from. */
export interface Recording {
  id: string;
  src: string;
}

interface Playing {
  id: string | null;
  on: boolean;
  at: number;
  /** Where the stretch being heard alone ends, or null where it plays on. */
  until: number | null;
}

interface Player extends Playing {
  toggle: (recording: Recording) => void;
  seek: (recording: Recording, seconds: number) => void;
  /** Hears one stretch of it alone, or stops hearing it. */
  stretch: (recording: Recording, from: number, to: number) => void;
  stop: () => void;
}

const PlayerContext = createContext<Player | null>(null);

/**
 * One recording at a time on a page of them, so a person hears one take, then another, from the
 * place they press. It is not the site's player: only what the page says comes `after` one
 * follows it, and nothing follows them off the page. Whatever the site was playing stops as it begins.
 */
export function RecordingProvider({
  onFail,
  after,
  children,
}: {
  /** Said when a file does not play. */
  onFail: (why: string) => void;
  /** What is heard once one ends, by its id; nothing follows without it. */
  after?: ((id: string) => Recording | null) | undefined;
  children: ReactNode;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const loaded = useRef<string | null>(null);
  const [now, setNow] = useState<Playing>({ id: null, on: false, at: 0, until: null });

  useEffect(() => {
    const pause = () => audio.current?.pause();
    return holdAudio("review", pause, pause);
  }, []);

  const load = useCallback((el: HTMLAudioElement, { id, src }: Recording) => {
    if (loaded.current === id) return;
    loaded.current = id;
    el.src = src;
    setNow({ id, on: false, at: 0, until: null });
  }, []);
  const start = useCallback(
    (el: HTMLAudioElement) => {
      takeAudio("review");
      el.play().catch((error: unknown) => {
        // A press on another recording before this one began is not a failure.
        if (error instanceof DOMException && error.name === "AbortError") return;
        loaded.current = null;
        onFail("Did not play. Try again.");
      });
    },
    [onFail],
  );
  const toggle = useCallback(
    (recording: Recording) => {
      const el = audio.current;
      if (!el) return;
      const same = loaded.current === recording.id;
      load(el, recording);
      setNow((n) => ({ ...n, until: null }));
      if (same && !el.paused) el.pause();
      else start(el);
    },
    [load, start],
  );
  const seek = useCallback(
    (recording: Recording, seconds: number) => {
      const el = audio.current;
      if (!el) return;
      // A place pressed in another recording than the one loaded is heard from there; in the one
      // loaded it moves, playing or paused as it was.
      const other = loaded.current !== recording.id;
      load(el, recording);
      el.currentTime = seconds;
      setNow((n) => ({ ...n, at: seconds, until: null }));
      if (other) start(el);
    },
    [load, start],
  );

  const stretch = useCallback(
    (recording: Recording, from: number, to: number) => {
      const el = audio.current;
      if (!el) return;
      const hearing =
        loaded.current === recording.id && !el.paused && now.until === to && el.currentTime >= from;
      if (hearing) return el.pause();
      load(el, recording);
      el.currentTime = from;
      setNow((n) => ({ ...n, at: from, until: to }));
      start(el);
    },
    [load, start, now.until],
  );
  const stop = useCallback(() => audio.current?.pause(), []);

  const value = useMemo(
    () => ({ ...now, toggle, seek, stretch, stop }),
    [now, toggle, seek, stretch, stop],
  );
  return (
    <PlayerContext.Provider value={value}>
      {children}
      {/* biome-ignore lint/a11y/useMediaCaption: a recording being judged; its words are beside it */}
      <audio
        ref={audio}
        preload="none"
        hidden
        onPlay={() => setNow((n) => ({ ...n, on: true }))}
        onPause={() => setNow((n) => ({ ...n, on: false }))}
        onEnded={(e) => {
          setNow((n) => ({ ...n, on: false, at: 0, until: null }));
          const next = loaded.current ? after?.(loaded.current) : null;
          if (!next) return;
          load(e.currentTarget, next);
          start(e.currentTarget);
        }}
        onTimeUpdate={(e) => {
          const at = e.currentTarget.currentTime;
          if (now.until !== null && at >= now.until) e.currentTarget.pause();
          setNow((n) => ({ ...n, at }));
        }}
      />
    </PlayerContext.Provider>
  );
}

/** One recording's place in the page's player: whether it plays, how far in, and its controls. */
export function useRecording(recording: Recording | null) {
  const player = useContext(PlayerContext);
  if (!player) throw new Error("A recording plays inside a Flow.");
  const mine = recording !== null && player.id === recording.id;
  return {
    on: mine && player.on,
    at: mine ? player.at : 0,
    until: mine ? player.until : null,
    /** Whether the page plays anything, this or another. */
    playing: player.on,
    toggle: () => recording && player.toggle(recording),
    seek: (seconds: number) => recording && player.seek(recording, seconds),
    stretch: (from: number, to: number) => recording && player.stretch(recording, from, to),
    /** Quiets whatever the page plays, this or another. */
    stop: player.stop,
  };
}
