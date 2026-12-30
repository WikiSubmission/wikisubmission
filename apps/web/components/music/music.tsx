"use client";

import { designTokens } from "@ws/tokens";
import { useToast } from "@ws/ui";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { BOOKMARK_REMOVE_FAILED } from "../../content/bookmarks";
import { NOT_SAVED } from "../../content/errors";
import { holdAudio, leftTooLong, takeAudio } from "../../lib/audio-focus";
import { AccountWrites } from "../../lib/auth/account-writes";
import { accountToken } from "../../lib/auth/client";
import { useViewer } from "../../lib/auth/viewer";
import { favoriteSaid, type Playable, playableLine, SKIP_SECONDS, trackIn } from "../../lib/music";
import {
  accountFavorites,
  forgetPlace,
  guestFavorites,
  keepGuestFavorites,
  keepPlace,
  keepVolume,
  keptPlace,
  keptSlug,
  keptVolume,
  type Repeat,
  sendGuestFavorites,
  setAccountFavorite,
} from "../../lib/music/store";
import {
  leaveSystem,
  PLACE_EVENTS,
  placeInSystem,
  setSystemControls,
  speakInSystem,
  tellSystem,
} from "../../lib/system-player";

type ToastTone = "plain" | "danger";

/** A file that did not load or play, said once; play asks for it again. */
export const DID_NOT_PLAY = "Did not play. Try again.";

/** Past this far into a track, the step back starts it again rather than going to the one before. */
const RESTART_AFTER = 3;
/** How long one song fades out as the next fades in, in seconds, as Apple Music's crossfade. */
const CROSSFADE = designTokens.motion.duration.crossfade.ms / 1000;
/** Less than this left, a song ends as it is: a fade that short is a cut with extra work. */
const CROSSFADE_LEAST = 1;
/** How often a fade sets the two volumes, in milliseconds. */
const FADE_STEP = 50;
export interface MusicValue {
  /** The track playing or paused; null when none is. */
  current: Playable | null;
  /** What plays, in the order it plays, and where in it the track is. */
  queue: ReadonlyArray<Playable>;
  at: number;
  paused: boolean;
  /** Asked to play while the file is still coming or seeking: the controls show it loading. */
  loading: boolean;
  /** The track's length as the file says it; the seconds in are the playhead's (`usePlayhead`). */
  length: number;
  shuffle: boolean;
  repeat: Repeat;
  /**
   * Play a track, with the list it was chosen from as what plays after it; `shuffle` sets shuffle
   * as it starts (Shuffle on a page), where it is otherwise kept as it was.
   */
  /** Plays a track, and the list on from it; `at` starts it that many seconds in (a shared link's `t`). */
  play: (
    track: Playable,
    list?: ReadonlyArray<Playable>,
    options?: { shuffle?: boolean; at?: number },
  ) => void;
  /** Sets a track to play after the one playing, taken from where it stood; with none, it plays. */
  playNext: (track: Playable) => void;
  toggle: () => void;
  /** The track before or after; back starts the track again once it is under way. */
  step: (by: 1 | -1) => void;
  /** A recording's skip: fifteen seconds back or on within it. */
  skip: (by: 1 | -1) => void;
  /** A track further on in the queue, at once. */
  jump: (index: number) => void;
  seek: (seconds: number) => void;
  setShuffle: (on: boolean) => void;
  /** Off, then the whole list again, then the one track again. */
  cycleRepeat: () => void;
  stop: () => void;
  /** How loud, 0 to 1, kept in this browser. */
  volume: number;
  setVolume: (volume: number) => void;
  /** Whether this browser lets a page set the volume; iOS keeps it to the buttons on the phone. */
  canSetVolume: boolean;
  /** Where the track is this instant, read from the player itself (`usePlayhead`). */
  position: () => { time: number; length: number };
  /**
   * Shows a video's picture in `el` (a Library recording's stage on its page, the full player)
   * while it is there, the latest asking first; the picture plays on, unseen, once every place has
   * let it go. Gives the way to let it go.
   */
  host: (el: HTMLElement, controls?: boolean) => () => void;
  /** The full player, over the page. */
  expanded: boolean;
  expand: (open: boolean) => void;
  /**
   * The account's favorites, or a guest's kept in this browser, the newest first; null until it is
   * known who is listening.
   */
  favorites: ReadonlySet<string> | null;
  /**
   * Keep a track as a favorite, or no longer: in the account, or for a guest in this browser. The
   * player says what came of it once it is written.
   */
  setFavorite: (id: string, on: boolean) => void;
  /**
   * What the player last said in its toast: a favorite kept, a file that did not play. The full
   * player says it again inside its sheet, which stands above the page's toast.
   */
  said: { text: string; tone: ToastTone; id: number } | null;
}

const MusicContext = createContext<MusicValue | null>(null);
/**
 * The seconds in as the player last told them, apart from the rest: they change a few times a
 * second, and only the playhead's readers follow them.
 */
const TimeContext = createContext(0);

/** The site's music, or null outside its provider. */
export const useMusic = () => useContext(MusicContext);

/** A list in a new order of chance, the track playing first. */
function shuffled(list: ReadonlyArray<Playable>, first: Playable): Playable[] {
  const rest = list.filter((s) => s.id !== first.id);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j] as Playable, rest[i] as Playable];
  }
  return [first, ...rest];
}

/**
 * The site's music player, as Apple Music's: one for every page, so a track plays on as the
 * listener moves around the site. A track plays from the list it was chosen in; shuffle plays the
 * list in an order of chance, the track playing first, and repeat plays the list or the one track
 * again, or (off) stops at the list's end. The place in the track can be moved. The system's
 * controls (a lock screen, a headset) pause it, step it and move its place. Where it was is kept
 * in this browser, so a return finds the track paused where it was left. A Library recording plays
 * here too, so it plays on across pages: it skips fifteen seconds within itself where a track
 * steps to the next, and plays once whatever repeat is set to. A sound from Studio plays here as well,
 * stepping along its collection. It shares the sound with
 * the Quran's recitation: whichever begins, the other stops. The volume is kept in this browser,
 * where the browser lets a page set it. A signed-in listener's favorites are read once and kept as
 * they change; a guest's are kept in this browser and go to the account on signing in, as the
 * app's do. Files stream straight from Storage's public bucket. A song nearing its end fades into
 * the song after it (`CROSSFADE`) on a second sound element, where the browser lets a page set
 * the volume; anything done by hand during the fade lets the old song go at once.
 */
export function MusicProvider({ children }: { children: ReactNode }) {
  const [base, setBase] = useState<ReadonlyArray<Playable>>([]);
  const [queue, setQueue] = useState<ReadonlyArray<Playable>>([]);
  const [at, setAt] = useState(-1);
  const [paused, setPaused] = useState(true);
  const [waiting, setWaiting] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [shuffle, setShuffleState] = useState(false);
  const [repeat, setRepeat] = useState<Repeat>("off");
  const [expanded, expand] = useState(false);
  // Elements for sound, two so one song can fade into the next, and the one of them in use; one
  // for a video's picture; and the one that plays now.
  const sounds = useRef<HTMLAudioElement[]>([]);
  const sound = useRef<HTMLAudioElement | null>(null);
  const picture = useRef<HTMLVideoElement | null>(null);
  const audio = useRef<HTMLMediaElement | null>(null);
  // Where the picture stands while no place shows it, so it plays on there unseen; and the places
  // that show it, the latest last.
  const unseen = useRef<ShadowRoot | null>(null);
  const hosts = useRef<Array<{ el: HTMLElement; controls: boolean }>>([]);
  // Whether the track now loading should play: a press, or the next in the list; a return to the
  // site restores the track paused.
  const autoplay = useRef(false);
  // A place to resume at once the restored track's file is ready.
  const resumeAt = useRef(0);
  // When anything last played, kept with the place: a place left too long is not brought back.
  // A place brought back from the last visit keeps that visit's time until it is played or changed.
  const playedAt = useRef<number | undefined>(undefined);
  const fromLastVisit = useRef(false);
  // An address that names a track (`/music/track/<slug>`) takes the player's place, so the last
  // visit's track is not put back over it, unless it is that track, which comes back where it was.
  const linked = useRef(typeof window !== "undefined" ? trackIn(window.location.pathname) : null);
  const { toast, show } = useToast();
  const [said, setSaid] = useState<MusicValue["said"]>(null);
  const saidCount = useRef(0);
  const say = useCallback(
    (text: string, tone: ToastTone = "plain") => {
      show(text, tone);
      saidCount.current += 1;
      setSaid({ text, tone, id: saidCount.current });
    },
    [show],
  );
  // The file in the player failed: play loads it again. Told once for each failure.
  const broken = useRef(false);
  const told = useRef(false);
  const tell = useCallback(() => {
    if (told.current) return;
    told.current = true;
    say(DID_NOT_PLAY, "danger");
  }, [say]);
  // A browser that refuses to start unasked, or a play cut short by the next track, is no failure.
  const refused = useCallback(
    (e: unknown) => {
      setPaused(true);
      const name = e instanceof Error ? e.name : "";
      if (name === "NotAllowedError" || name === "AbortError") return;
      broken.current = true;
      tell();
    },
    [tell],
  );
  // Plays, loading a failed file again first, from where it stood.
  const start = useCallback(
    (player: HTMLMediaElement) => {
      if (broken.current) {
        const at = player.currentTime;
        broken.current = false;
        told.current = false;
        player.load();
        if (at)
          player.addEventListener("loadedmetadata", () => (player.currentTime = at), {
            once: true,
          });
      }
      takeAudio("music");
      void player.play().catch(refused);
    },
    [refused],
  );
  const current = queue[at] ?? null;
  // A recording and a sound from Studio play once, whatever repeat is set to.
  const once = Boolean(current?.work || current?.file);
  const video = Boolean(current?.video);

  const [volume, setVolumeState] = useState(1);
  // The volume as the listener set it, which a fade scales.
  const level = useRef(1);
  const [canSetVolume, setCanSetVolume] = useState(false);
  useEffect(() => {
    const [player, spare] = [new Audio(), new Audio()].map((el) => {
      // A track restored from the last visit takes its length alone until it is played: the
      // provider wraps every page, so the whole file would otherwise be fetched on each load.
      el.preload = "metadata";
      el.addEventListener("play", () => {
        el.preload = "auto";
      });
      return el;
    }) as [HTMLAudioElement, HTMLAudioElement];
    sounds.current = [player, spare];
    sound.current = player;
    audio.current = player;
    // The picture is kept in the page, hidden, while no place shows it: a media element taken out
    // of the page stops, and one moved between places in the page plays on. Hidden in a shadow
    // root, so a page that looks for its own recording (a work's visit) does not find this one.
    const screen = document.createElement("video");
    screen.preload = "metadata";
    screen.playsInline = true;
    screen.className = "aspect-video w-full rounded-card";
    const holder = document.createElement("div");
    holder.hidden = true;
    const shade = holder.attachShadow({ mode: "open" });
    shade.append(screen);
    document.body.append(holder);
    picture.current = screen;
    unseen.current = shade;
    // A browser that lets a page set the volume reads back what it was given; iOS reads back 1.
    player.volume = 0.5;
    setCanSetVolume(player.volume === 0.5);
    const kept_ = keptVolume();
    for (const el of [player, spare, screen]) el.volume = kept_;
    level.current = kept_;
    setVolumeState(kept_);
    const left = keptPlace();
    const k = linked.current && keptSlug(left) !== linked.current ? null : left;
    if (k?.queue?.length && k.queue[k.at]) {
      setBase(k.base?.length ? k.base : k.queue);
      setQueue(k.queue);
      setAt(k.at);
      setShuffleState(Boolean(k.shuffle));
      setRepeat(k.repeat ?? "off");
      resumeAt.current = k.time ?? 0;
      playedAt.current = k.playedAt;
      fromLastVisit.current = true;
    }
    return () => {
      for (const el of [player, spare, screen]) el.pause();
      holder.remove();
      sounds.current = [];
      sound.current = null;
      picture.current = null;
      audio.current = null;
    };
  }, []);

  // The place, kept as it changes: the track, and every few seconds the time, with when the
  // listener last played, paused or chose. A place brought back and not yet touched keeps the
  // time the last visit left it at.
  const keptTime = useRef(0);
  const keptPaused = useRef(paused);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each change is the listener's doing.
  useEffect(() => {
    if (fromLastVisit.current && paused) return;
    fromLastVisit.current = false;
    playedAt.current = Date.now();
  }, [paused, time, at, queue]);
  useEffect(() => {
    if (!queue.length) return;
    const flipped = keptPaused.current !== paused;
    keptPaused.current = paused;
    if (!flipped && Math.abs(time - keptTime.current) < 5 && time !== 0) return;
    keptTime.current = time;
    keepPlace({
      queue: [...queue],
      base: [...base],
      at,
      time,
      shuffle,
      repeat,
      ...(playedAt.current ? { playedAt: playedAt.current } : {}),
    });
  }, [queue, base, at, time, shuffle, repeat, paused]);

  // A fade under way: the song that stays when it ends (the old one until the new one has begun,
  // then the new one), the song let go, and the timer that sets the two volumes as they go.
  const fade = useRef<{ keep: HTMLMediaElement; drop: HTMLMediaElement; timer: number } | null>(
    null,
  );
  // The file a fade already started in the element in use, so the new track's effect leaves it be.
  const handedOff = useRef<string | null>(null);
  // Ends a fade where one runs: the song let go stops, and the one kept plays at the listener's
  // volume. A pause, a seek, a step or a stop does this first, so two songs never play past it.
  const settle = useCallback(() => {
    const f = fade.current;
    if (!f) return;
    fade.current = null;
    window.clearInterval(f.timer);
    f.drop.pause();
    f.drop.removeAttribute("src");
    f.drop.load();
    f.drop.volume = level.current;
    f.keep.volume = level.current;
  }, []);
  // A fade's timer goes with the provider.
  useEffect(() => settle, [settle]);

  const stop = useCallback(() => {
    settle();
    const player = audio.current;
    if (player) {
      player.pause();
      player.removeAttribute("src");
      player.load();
    }
    setBase([]);
    setQueue([]);
    setAt(-1);
    setTime(0);
    setLength(0);
    setPaused(true);
    expand(false);
    forgetPlace();
  }, [settle]);
  // A tab come back to after the player has stood paused too long lets it go, as a new visit
  // would not bring it back (`keptPlace`).
  useEffect(() => {
    if (!paused || !queue.length) return;
    const onShow = () => {
      if (document.visibilityState === "visible" && leftTooLong(playedAt.current)) stop();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [paused, queue.length, stop]);
  // A sound beginning in another tab pauses this one where it is, its place kept.
  const rest = useCallback(() => audio.current?.pause(), []);
  useEffect(() => holdAudio("music", stop, rest), [stop, rest]);

  // A new track in the player: its file, from the start (or from where a return left it), in the
  // element for what it is, the other let go. A video recording carries its transcript as
  // captions, as its page's player did.
  const src = current?.src;
  const captionsOf = video ? (current?.work?.code ?? current?.work?.id) : undefined;
  useEffect(() => {
    const player = video ? picture.current : sound.current;
    if (!player || !src) return;
    // A fade put this song in the element already, playing.
    if (handedOff.current === src && player.getAttribute("src") === src) {
      handedOff.current = null;
      return;
    }
    handedOff.current = null;
    settle();
    const was = audio.current;
    if (was && was !== player) {
      was.pause();
      was.removeAttribute("src");
      was.load();
    }
    audio.current = player;
    for (const t of Array.from(player.querySelectorAll("track"))) t.remove();
    if (captionsOf) {
      const track = document.createElement("track");
      track.kind = "captions";
      track.src = `/library/captions/${captionsOf}`;
      track.srclang = "en";
      track.label = "Transcript";
      player.append(track);
    }
    broken.current = false;
    told.current = false;
    player.src = src;
    setTime(resumeAt.current);
    if (resumeAt.current) {
      const at = resumeAt.current;
      player.addEventListener("loadedmetadata", () => (player.currentTime = at), { once: true });
      resumeAt.current = 0;
    }
    if (autoplay.current) start(player);
  }, [src, video, captionsOf, start, settle]);

  const host = useCallback((el: HTMLElement, controls = false) => {
    const place = { el, controls };
    const show = () => {
      const screen = picture.current;
      const top = hosts.current.at(-1);
      if (!screen) return;
      screen.controls = Boolean(top?.controls);
      (top?.el ?? unseen.current)?.append(screen);
    };
    hosts.current.push(place);
    show();
    return () => {
      hosts.current = hosts.current.filter((h) => h !== place);
      show();
    };
  }, []);

  const play = useCallback(
    (
      track: Playable,
      from?: ReadonlyArray<Playable>,
      options?: { shuffle?: boolean; at?: number },
    ) => {
      settle();
      const list = from?.some((s) => s.id === track.id) ? from : [track];
      // Chapters and verses are heard in their order, and shuffle stands as it was for the next track.
      const mixed = !track.file && (options?.shuffle ?? shuffle);
      if (options?.shuffle !== undefined) setShuffleState(options.shuffle);
      const order = mixed ? shuffled(list, track) : list;
      autoplay.current = true;
      fromLastVisit.current = false;
      resumeAt.current = options?.at ?? 0;
      setBase(list);
      setQueue(order);
      setAt(order.findIndex((s) => s.id === track.id));
      // The same track again plays from its start; the effect above sees no new file.
      const player = audio.current;
      if (player && player.getAttribute("src") === track.src) {
        player.currentTime = options?.at ?? 0;
        resumeAt.current = 0;
        start(player);
      }
    },
    [shuffle, start, settle],
  );

  const playNext = useCallback(
    (track: Playable) => {
      if (!current) return play(track);
      if (current.id === track.id) return;
      const after = (list: ReadonlyArray<Playable>) => {
        const rest = list.filter((s) => s.id !== track.id);
        const i = rest.findIndex((s) => s.id === current.id);
        return [...rest.slice(0, i + 1), track, ...rest.slice(i + 1)];
      };
      const next = after(queue);
      setQueue(next);
      setAt(next.findIndex((s) => s.id === current.id));
      setBase(after(base));
    },
    [current, queue, base, play],
  );

  const toggle = useCallback(() => {
    const player = audio.current;
    if (!player?.getAttribute("src")) return;
    // A failed file may still read as playing, so it is asked first.
    if (broken.current || player.paused) start(player);
    else player.pause();
  }, [start]);

  const jump = useCallback(
    (index: number) => {
      if (index < 0 || index >= queue.length) return;
      settle();
      autoplay.current = true;
      if (index === at && audio.current) {
        audio.current.currentTime = 0;
        start(audio.current);
      }
      setAt(index);
    },
    [queue.length, at, start, settle],
  );

  const step = useCallback(
    (by: 1 | -1) => {
      settle();
      const player = audio.current;
      if (by === -1 && player && player.currentTime > RESTART_AFTER) {
        player.currentTime = 0;
        return;
      }
      const next = at + by;
      if (next >= 0 && next < queue.length) return jump(next);
      if (by === -1) {
        if (player) player.currentTime = 0;
        return;
      }
      // Past the list's end: again from its start with repeat, else it ends where it is.
      if (repeat === "all" && queue.length && !once) return jump(0);
      player?.pause();
      if (player) player.currentTime = 0;
    },
    [at, queue.length, repeat, once, jump, settle],
  );

  const seek = useCallback(
    (seconds: number) => {
      settle();
      const player = audio.current;
      if (!player) return;
      player.currentTime = seconds;
      setTime(seconds);
    },
    [settle],
  );

  const skip = useCallback(
    (by: 1 | -1) => {
      const player = audio.current;
      if (!player) return;
      const end = Number.isFinite(player.duration) ? player.duration : Number.POSITIVE_INFINITY;
      seek(Math.min(end, Math.max(0, player.currentTime + by * SKIP_SECONDS)));
    },
    [seek],
  );

  const setShuffle = useCallback(
    (on: boolean) => {
      setShuffleState(on);
      if (!current) return;
      const order = on ? shuffled(base, current) : [...base];
      setQueue(order);
      setAt(order.findIndex((s) => s.id === current.id));
    },
    [base, current],
  );
  const cycleRepeat = useCallback(
    () => setRepeat((r) => (r === "off" ? "all" : r === "all" ? "one" : "off")),
    [],
  );

  useEffect(() => {
    const players = [...sounds.current, picture.current].filter((p): p is HTMLMediaElement =>
      Boolean(p),
    );
    // Only the element that plays now speaks for the player: the one let go still says it emptied.
    const from =
      (act: (player: HTMLMediaElement) => void) =>
      ({ currentTarget }: Event) => {
        if (currentTarget === audio.current) act(currentTarget as HTMLMediaElement);
      };
    const handlers: Array<[string, (e: Event) => void]> = [
      ["timeupdate", from((p) => setTime(p.currentTime))],
      // A new file has no length yet: the catalog's stands till it does, not the last track's.
      ["loadstart", from(() => setLength(0))],
      ["durationchange", from((p) => setLength(Number.isFinite(p.duration) ? p.duration : 0))],
      // However it began (here, the system, a video's own controls), the other tabs give way.
      [
        "play",
        from(() => {
          setPaused(false);
          takeAudio("music");
          speakInSystem("music");
        }),
      ],
      // However the song was paused (here, the system, a headset taken out), a fade ends with it.
      [
        "pause",
        from(() => {
          settle();
          setPaused(true);
        }),
      ],
      [
        "ended",
        from((p) => {
          if (repeat === "one" && !once) {
            p.currentTime = 0;
            start(p);
          } else step(1);
        }),
      ],
      // Waiting from a new file or a seek until the sound runs; a pause or a failure ends the wait.
      ...["loadstart", "waiting", "seeking"].map(
        (e) => [e, from(() => setWaiting(true))] as [string, (e: Event) => void],
      ),
      ...["playing", "seeked", "pause", "error", "emptied"].map(
        (e) => [e, from(() => setWaiting(false))] as [string, (e: Event) => void],
      ),
      // A file that failed is said only when the listener asked for it or was hearing it: a track
      // restored from the last visit fails unsaid until it is played.
      [
        "error",
        from((p) => {
          const asked = autoplay.current || !p.paused;
          broken.current = true;
          setPaused(true);
          if (asked) tell();
        }),
      ],
      ...PLACE_EVENTS.map(
        (e) => [e, from((p) => placeInSystem("music", p))] as [string, (e: Event) => void],
      ),
    ];
    for (const player of players)
      for (const [name, handler] of handlers) player.addEventListener(name, handler);
    return () => {
      for (const player of players)
        for (const [name, handler] of handlers) player.removeEventListener(name, handler);
    };
  }, [step, repeat, once, start, tell, settle]);

  // A song within `CROSSFADE` of its end starts the next on the spare element, silent, and the two
  // volumes cross, each read from its own song's clock so a stall in one never jumps the other.
  // The player moves to the next song once it has begun, as Apple Music's does, so the controls
  // and the lock screen name the song coming in. Where the browser will not start the spare
  // element unasked (Safari may hold an element no press has played), the old song plays to its
  // end and the next starts after it, as before. Only song to song: a Library recording, a sound from Studio or a
  // video ends and starts as it always has, and a browser that keeps the volume to itself (iOS)
  // plays one song after the other.
  const crossfade = useCallback(
    (next: number, span: number) => {
      const out = sound.current;
      const into = sounds.current.find((el) => el !== out);
      const track = queue[next];
      if (!out || !into || !track) return;
      into.volume = 0;
      into.src = track.src;
      const curve = (p: number) => Math.sin((Math.min(1, Math.max(0, p)) * Math.PI) / 2);
      const timer = window.setInterval(() => {
        const left = Number.isFinite(out.duration) ? out.duration - out.currentTime : 0;
        out.volume = level.current * curve(left / span);
        into.volume = level.current * curve(into.currentTime / span);
        if (out.ended || into.currentTime >= span) settle();
      }, FADE_STEP);
      fade.current = { keep: out, drop: into, timer };
      into.play().then(
        () => {
          const f = fade.current;
          if (f?.drop !== into) return;
          fade.current = { ...f, keep: into, drop: out };
          sound.current = into;
          audio.current = into;
          handedOff.current = track.src;
          autoplay.current = true;
          broken.current = false;
          told.current = false;
          setTime(into.currentTime);
          setAt(next);
        },
        () => {
          if (fade.current?.drop === into) settle();
        },
      );
    },
    [queue, settle],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: `time` asks for the check again.
  useEffect(() => {
    const player = audio.current;
    if (!canSetVolume || paused || fade.current || !player || player !== sound.current) return;
    if (!current || current.work || current.file || current.video || repeat === "one") return;
    const nextAt = at + 1 < queue.length ? at + 1 : repeat === "all" ? 0 : -1;
    const next = queue[nextAt];
    if (!next || next.work || next.file || next.video || next.src === current.src) return;
    const left = player.duration - player.currentTime;
    if (!Number.isFinite(left) || left > CROSSFADE || left < CROSSFADE_LEAST) return;
    crossfade(nextAt, left);
  }, [time, canSetVolume, paused, current, repeat, at, queue, crossfade]);

  // The system's controls: the lock screen, a headset, the keyboard's media keys. What plays is
  // said apart from what the buttons do, which change with the list and its settings: said again
  // for each, the artwork went and came back.
  useEffect(() => {
    if (!current) return leaveSystem("music");
    tellSystem("music", {
      title: current.title,
      artist: playableLine(current),
      // Without a cover, the site's icon, as the app's lock screen shows its own.
      artwork: current.artwork
        ? [{ src: current.artwork }]
        : [{ src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
      ...(current.duration ? { length: current.duration } : {}),
    });
    // A song faded in is under way already, its length told before it was named.
    if (audio.current) placeInSystem("music", audio.current);
  }, [current]);
  useEffect(() => {
    if (!current) return;
    setSystemControls("music", {
      play: toggle,
      pause: toggle,
      // A recording skips within itself, as the full player's own controls do.
      previoustrack: () => (current.work ? skip(-1) : step(-1)),
      nexttrack: () => (current.work ? skip(1) : step(1)),
      seekbackward: () => skip(-1),
      seekforward: () => skip(1),
      stop,
      seekto: (d) => {
        if (d.seekTime !== undefined) seek(d.seekTime);
      },
    });
  }, [current, toggle, step, skip, stop, seek]);

  // Favorites: a guest's from this browser; signed in, the guest's sent up first (the oldest
  // first, so the newest stays newest), then the account's read. One the account could not take
  // is kept here to send again, unless its track is gone.
  const { viewer, loading: whoLoading } = useViewer();
  const viewerId = viewer?.id;
  const [favoriteWrites] = useState(() => new AccountWrites<boolean>(accountToken));
  const owner = useRef(viewerId);
  owner.current = viewerId;
  const [favorites, setFavorites] = useState<Set<string> | null>(null);
  // Counts the reads asked for again after one failed.
  const [reread, setReread] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `reread` asks for the read again.
  useEffect(() => {
    setFavorites(null);
    if (whoLoading) return;
    if (!viewerId) {
      setFavorites(new Set(guestFavorites()));
      return;
    }
    let live = true;
    const again = () => {
      if (document.visibilityState === "visible") setReread((n) => n + 1);
    };
    void (async () => {
      const unsent = await sendGuestFavorites(viewerId);
      if (!live) return;
      const account = await accountFavorites(viewerId);
      if (!live) return;
      if (!account) {
        // Left unknown rather than shown as none, and read again when the page is come back to.
        window.addEventListener("focus", again);
        document.addEventListener("visibilitychange", again);
        return;
      }
      setFavorites(new Set([...unsent, ...account]));
    })();
    return () => {
      live = false;
      window.removeEventListener("focus", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [viewerId, whoLoading, reread]);
  const setFavorite = useCallback(
    (id: string, on: boolean) => {
      // Favorites not yet read stay unknown: one change is not the whole list.
      const change = (yes: boolean) =>
        setFavorites((was) => {
          if (!was) return was;
          const rest = [...was].filter((f) => f !== id);
          return new Set(yes ? [id, ...rest] : rest);
        });
      change(on);
      if (!viewerId) {
        const rest = guestFavorites().filter((f) => f !== id);
        keepGuestFavorites(on ? [id, ...rest] : rest);
        say(favoriteSaid(on));
        return;
      }
      void favoriteWrites
        .send(viewerId, id, !on, on, (token) => setAccountFavorite(id, on, token))
        .then(({ ok, accepted, latest }) => {
          if (!latest || owner.current !== viewerId) return;
          if (ok) say(favoriteSaid(on));
          else {
            change(accepted);
            say(on ? NOT_SAVED : BOOKMARK_REMOVE_FAILED, "danger");
          }
        });
    },
    [viewerId, say, favoriteWrites],
  );

  const setVolume = useCallback((v: number) => {
    const next = Math.min(1, Math.max(0, v));
    level.current = next;
    // A fade under way sets its two songs' volumes from this on its next step.
    const fading: HTMLMediaElement[] = fade.current ? sounds.current : [];
    for (const player of [...sounds.current, picture.current])
      if (player && !fading.includes(player)) player.volume = next;
    setVolumeState(next);
    keepVolume(next);
  }, []);

  const position = useCallback(() => {
    const player = audio.current;
    const d = player?.duration;
    return {
      time: player?.currentTime ?? 0,
      length: d && Number.isFinite(d) ? d : 0,
    };
  }, []);

  const value = useMemo<MusicValue>(
    () => ({
      current,
      queue,
      at,
      paused,
      loading: waiting && !paused,
      length: length || current?.duration || 0,
      shuffle,
      repeat,
      play,
      playNext,
      toggle,
      step,
      skip,
      jump,
      seek,
      setShuffle,
      cycleRepeat,
      stop,
      volume,
      setVolume,
      canSetVolume,
      position,
      host,
      expanded,
      expand,
      favorites,
      setFavorite,
      said,
    }),
    [
      current,
      queue,
      at,
      paused,
      waiting,
      length,
      shuffle,
      repeat,
      play,
      playNext,
      toggle,
      step,
      skip,
      jump,
      seek,
      setShuffle,
      cycleRepeat,
      stop,
      volume,
      setVolume,
      canSetVolume,
      position,
      host,
      expanded,
      favorites,
      setFavorite,
      said,
    ],
  );
  return (
    <MusicContext.Provider value={value}>
      <TimeContext.Provider value={time}>{children}</TimeContext.Provider>
      {toast}
    </MusicContext.Provider>
  );
}

/**
 * Where the track is, every frame while it plays: the player says its time only a few times a
 * second, so a bar drawn from that steps; this reads the player itself, so the bar glides. Paused,
 * it holds.
 */
export function usePlayhead(): { time: number; length: number } {
  const music = useMusic();
  // Read again as the player tells its time, so a place moved while paused shows.
  const told = useContext(TimeContext);
  const [place, setPlace] = useState({ time: 0, length: 0 });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `told` asks for the read again.
  useEffect(() => {
    if (!music) return;
    let frame = 0;
    const tick = () => {
      const now = music.position();
      setPlace((was) => (was.time === now.time && was.length === now.length ? was : now));
      if (!music.paused) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [music, told]);
  return { time: place.time, length: place.length || music?.length || 0 };
}

/**
 * Where a video's picture shows while this is on the page (`MusicValue.host`): the player's own
 * element, moved here, so it plays on unseen when this goes. `controls` gives it the system's.
 */
export function VideoStage({
  controls = false,
  className,
}: {
  controls?: boolean;
  className?: string;
}) {
  const music = useMusic();
  const host = music?.host;
  const place = useRef<HTMLDivElement>(null);
  // Before the page lets this place go, so the picture is moved back into the page before it is
  // ever out of it, which would stop it.
  useLayoutEffect(() => {
    const el = place.current;
    if (!el || !host) return;
    return host(el, controls);
  }, [host, controls]);
  return <div ref={place} className={className} />;
}
