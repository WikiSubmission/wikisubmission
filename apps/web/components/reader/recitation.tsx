"use client";

import { isTranslation } from "@ws/quran";
import { markVerse } from "@ws/reader";
import { designTokens } from "@ws/tokens";
import { useToast } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import { useRouter } from "next/navigation";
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
import { UNRECORDED } from "../../content/quran";
import { holdAudio, leftTooLong, takeAudio } from "../../lib/audio-focus";
import {
  defaultReciter,
  type Reciter,
  recitationUrl,
  recitedVerses,
  shortName,
} from "../../lib/quran/recitations";
import { readerStateFrom, withSettings } from "../../lib/reader/href";
import { quranQuery } from "../../lib/reader/params";
import { localStore } from "../../lib/storage";
import {
  leaveSystem,
  PLACE_EVENTS,
  placeInSystem,
  setSystemControls,
  speakInSystem,
  tellSystem,
} from "../../lib/system-player";
import { ReciterSheet } from "./reciter-sheet";
import { RecordedSheet } from "./recorded-sheet";

/** Where a reader's reciter and repeat are kept between visits: conveniences of this browser alone. */
const KEPT_RECITER = "ws.quran.reciter";
const KEPT_REPEAT = "ws.quran.repeat";
/** Where the verse playing is kept while the page follows it: its top this far down the view. */
const STEADY = 0.25;
/** How soon after the reader's own wheel, touch or key a scroll counts as theirs. */
const INTENT_MS = 600;
/** How long a scroll rests before the page asks whether the reader has left the verse playing. */
const SETTLED_MS = 150;
/**
 * How far the reader's own scroll moves the page before it lets the verse playing go: a line or
 * two read on is a nudge, past this a move away.
 */
const DELIBERATE = designTokens.space.xl * 2;
/** The keys that scroll a page. */
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

type Place = { chapter: number; verse: number };
type Suras = ReadonlyMap<number, readonly number[]>;

/**
 * A sura's page at a verse, which it lands on, keeping the reader's query but a verse or chat
 * raised over it. A sura's opening (verse 0, the Basmalah) lands at its first verse.
 */
export function suraAt({ chapter, verse }: Place) {
  const query = new URLSearchParams(window.location.search);
  for (const k of ["open", "ask"]) query.delete(k);
  query.set("verse", String(Math.max(1, verse)));
  return `/quran/${chapter}?${query}`;
}

/**
 * A reader's address with a voice's language turned on where the reader does not show it, as the
 * app does: a Persian reciter brings the Persian in beneath the verses, an Arabic one the Arabic.
 * Only on the reader's own pages, whose address holds its settings; any other address, and one
 * that shows the language already, comes back as it is.
 */
function voiced(href: string, language: string | undefined) {
  if (!language || !href.startsWith("/quran")) return href;
  const shown = readerStateFrom(quranQuery(new URL(href, "http://reader").searchParams));
  const next =
    language === "arabic"
      ? shown.arabic
        ? null
        : { ...shown, arabic: true }
      : isTranslation(language) && language !== shown.primary && !shown.also.includes(language)
        ? { ...shown, also: [...shown.also, language] }
        : null;
  return next ? withSettings(href, next) : href;
}

/** What a verse scrolls in, the sheet's body it is drawn in or the window, and the part in view. */
function viewOf(el: HTMLElement) {
  const body = el.closest<HTMLElement>("[data-sheet-body]");
  if (!body) return { scroller: window, top: 0, height: window.innerHeight };
  return { scroller: body, top: body.getBoundingClientRect().top, height: body.clientHeight };
}

/** Where a verse is from the view: none of it in view above or below, or null while any of it is. */
function outOf(el: HTMLElement): "above" | "below" | null {
  const { top, height } = viewOf(el);
  const box = el.getBoundingClientRect();
  if (box.bottom <= top) return "above";
  if (box.top >= top + height) return "below";
  return null;
}

/** Brings a verse to the steady place in the upper part of the view, where the page keeps it. */
function bringToSteady(el: HTMLElement) {
  const { scroller, top, height } = viewOf(el);
  const by = el.getBoundingClientRect().top - (top + height * STEADY);
  if (Math.abs(by) < 2) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  scroller.scrollBy({ top: by, behavior: still ? "auto" : "smooth" });
}

export interface RecitationValue {
  /** The recitations readers hear, the Arabic first. */
  reciters: Reciter[];
  /** Where their pictures are served from. */
  backend: string;
  reciter: Reciter | null;
  /**
   * Takes a voice, which takes up the verse playing from its start, and in a language the reader
   * does not show turns that language on in the reader's settings.
   */
  choose: (id: string) => void;
  /** Raises a reciter's own sheet (`ReciterSheet`), choosing nothing. */
  about: (id: string) => void;
  /** The verse playing or paused; null when nothing is. */
  current: Place | null;
  paused: boolean;
  /** How far through the verse playing, 0 to 1, as the player last told it (a few times a second). */
  progress: number;
  /** How far through the verse playing this instant, read from the player itself. */
  position: () => number;
  /** At a sura's end, start it again rather than go on to the next (the default). */
  repeat: boolean;
  setRepeat: (on: boolean) => void;
  /** Recite from a verse on. */
  play: (chapter: number, verse: number) => void;
  /**
   * Recite only the verses a recitation in progress has, from a sura on (the first where none
   * is named) through every recorded sura after it, passing over its gaps. `suras` maps each
   * recorded sura to its verses, in order. Playing from a verse (`play`) ends it. Returns the
   * verse it starts at, null where there is none.
   */
  playRecorded: (suras: Suras, chapter?: number) => Place | null;
  toggle: () => void;
  /** The verse before or after. */
  step: (by: 1 | -1) => void;
  stop: () => void;
  /**
   * Whether the page has been let go and the verse playing is out of view, so the way back to it
   * shows. The reader's own scroll past a nudge lets the page go, and it stays let go verse after
   * verse, the verse in view or not; playing from a press, a new sura, or the way back takes it up
   * again.
   */
  away: boolean;
  /** Where the way back goes while `away`: up or down the page to the verse, or null where it is not on the page. */
  awayTo: "up" | "down" | null;
  /** Back to the verse playing, followed again. False where it is not on the page. */
  rejoin: () => boolean;
}

const RecitationContext = createContext<RecitationValue | null>(null);

/** The reader's recitation, or null outside the Quran's frame. */
export const useRecitation = () => useContext(RecitationContext);

/**
 * How far through the verse playing, 0 to 1, read from the player every frame while it plays, so
 * a line drawn from it glides rather than stepping each time the player tells its time. Only what
 * calls it is drawn again each frame, so a component of its own should.
 */
export function useRecitationProgress(): number {
  const recitation = useRecitation();
  const [far, setFar] = useState(0);
  const position = recitation?.position;
  const paused = recitation?.paused ?? true;
  const verse = recitation?.current
    ? `${recitation.current.chapter}:${recitation.current.verse}`
    : "";
  // Read again when paused and the player moves (a seek), which no frame would show.
  const told = paused ? recitation?.progress : 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `verse` and `told` ask for the read again.
  useEffect(() => {
    if (!position) return;
    let frame = 0;
    const tick = () => {
      const now = position();
      setFar((was) => (was === now ? was : now));
      if (!paused) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [position, paused, verse, told]);
  return far;
}

const read = (key: string): string | null => localStore.read(key, (raw) => raw);
const write = (key: string, value: string) => {
  // A private window keeps nothing; the choice holds for the visit.
  localStore.write(key, value);
};

/**
 * The Quran recited, a verse at a time, through one player the whole frame shares, so it plays on
 * as the reader moves between pages. A verse's play action starts it there and it goes on verse
 * by verse, each next one fetched ahead; at a sura's end it goes on to the next sura (and stops
 * after the last), or, with repeat on, starts the sura again. The verse playing is marked on the
 * page (`data-recited`, the highlight in every mode): when playing starts, or reaches a new sura,
 * the page glides to it, and after that it follows, keeping each verse at a steady place in the
 * upper part of the view rather than letting it drift to the foot. A reader who scrolls the page
 * past a nudge is left there, verse after verse, with a way back (`rejoin`) while the verse playing
 * is out of view. The system's controls (a lock screen, a headset)
 * pause it and step it. The reciter and repeat are the reader's choices,
 * kept in this browser; the default (`defaultReciter`) until one is chosen. Files stream straight
 * from Storage's public bucket. It shares the sound with the site's music: whichever begins, the
 * other stops.
 */
export function RecitationProvider({
  reciters,
  counts,
  titles,
  backend,
  children,
}: {
  reciters: Reciter[];
  /** Each sura's count of numbered verses, by its number less one. */
  counts: number[];
  /** Each sura's name, by its number less one, as the recorded verses list them. */
  titles: string[];
  /** The Supabase address the bucket is served from. */
  backend: string;
  children: ReactNode;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [repeat, setRepeatState] = useState(false);
  const [current, setCurrent] = useState<Place | null>(null);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const ahead = useRef<HTMLAudioElement | null>(null);
  const at = useRef<Place | null>(null);
  // While set, only these verses play: a recitation in progress heard without its gaps.
  const only = useRef<Suras | null>(null);
  const [browsing, setBrowsing] = useState(false);
  // Whose sheet is up (`ReciterSheet`), by id; null while none is.
  const [described, setDescribed] = useState<string | null>(null);
  const { toast, show } = useToast();
  const router = useRouter();
  // Set when playing starts from a press, so the page glides to that verse whatever is in view.
  const started = useRef(false);
  const [following, setFollowing] = useState(true);
  const followingNow = useRef(true);
  followingNow.current = following;
  // Let go, where the verse playing is out of view: above it, below it, or off the page.
  const [outOfView, setOutOfView] = useState<"above" | "below" | "off" | null>(null);
  const away = !following && outOfView !== null;
  const awayTo = !away
    ? null
    : outOfView === "above"
      ? "up"
      : outOfView === "below"
        ? "down"
        : null;

  useEffect(() => {
    setChosen(read(KEPT_RECITER));
    setRepeatState(read(KEPT_REPEAT) === "on");
  }, []);
  const reciter = reciters.find((r) => r.id === chosen) ?? defaultReciter(reciters);

  const versesOf = useCallback(
    (chapter: number) => recitedVerses(chapter, counts[chapter - 1] ?? 0),
    [counts],
  );
  const neighbor = useCallback(
    (place: Place, by: 1 | -1): Place | null => {
      const recorded = only.current;
      if (recorded) {
        const list = recorded.get(place.chapter) ?? [];
        const next = list[list.indexOf(place.verse) + by];
        if (next !== undefined) return { chapter: place.chapter, verse: next };
        if (by === -1) return null;
        const suras = [...recorded.keys()];
        const chapter = repeat ? place.chapter : suras[suras.indexOf(place.chapter) + 1];
        const first = chapter === undefined ? undefined : recorded.get(chapter)?.[0];
        return chapter === undefined || first === undefined ? null : { chapter, verse: first };
      }
      const list = versesOf(place.chapter);
      const next = list[list.indexOf(place.verse) + by];
      if (next !== undefined) return { chapter: place.chapter, verse: next };
      if (by === -1) return null;
      // The sura's end: again from its start, or on to the next sura's.
      const chapter = repeat ? place.chapter : place.chapter + 1;
      const first = chapter <= counts.length ? versesOf(chapter)[0] : undefined;
      return first === undefined ? null : { chapter, verse: first };
    },
    [versesOf, repeat, counts.length],
  );

  const load = useCallback(
    (place: Place | null) => {
      const player = audio.current;
      at.current = place;
      setCurrent(place);
      setProgress(0);
      if (!player) return;
      if (!place || !reciter) {
        player.pause();
        player.removeAttribute("src");
        player.load();
        return;
      }
      player.src = recitationUrl(backend, reciter.id, place.chapter, place.verse);
      takeAudio("recitation");
      void player.play().catch(() => setPaused(true));
      // The verse after is fetched while this one plays, so the next begins without a wait.
      const next = neighbor(place, 1);
      if (next && ahead.current)
        ahead.current.src = recitationUrl(backend, reciter.id, next.chapter, next.verse);
    },
    [backend, reciter, neighbor],
  );

  // One player for the frame, made in the browser.
  useEffect(() => {
    const player = new Audio();
    player.preload = "auto";
    const prefetch = new Audio();
    prefetch.preload = "auto";
    audio.current = player;
    ahead.current = prefetch;
    return () => {
      player.pause();
      audio.current = null;
      ahead.current = null;
    };
  }, []);

  // The player's own events: how far it is, whether it plays, and on to the next verse at the end.
  useEffect(() => {
    const player = audio.current;
    if (!player) return;
    const onTime = () => setProgress(player.duration ? player.currentTime / player.duration : 0);
    const onPlay = () => {
      setPaused(false);
      speakInSystem("recitation");
    };
    const onPause = () => setPaused(true);
    const onEnded = () => load(at.current ? neighbor(at.current, 1) : null);
    // A recitation in progress lacks some verses: one not recorded yet pauses there and says so,
    // offering every verse there is, to play together (`RecordedSheet`), since its gaps are many
    // and going on a verse at a time walks into the next.
    const onError = () => {
      if (!player.getAttribute("src")) return;
      const place = at.current;
      setPaused(true);
      if (!reciter?.in_progress || !place) return;
      show(
        UNRECORDED.verse(
          shortName(reciter),
          place.verse ? `${place.chapter}:${place.verse}` : UNRECORDED.basmalah,
        ),
        "plain",
        { label: UNRECORDED.browse, onClick: () => setBrowsing(true) },
      );
    };
    const onPlace = () => placeInSystem("recitation", player);
    for (const e of PLACE_EVENTS) player.addEventListener(e, onPlace);
    player.addEventListener("timeupdate", onTime);
    player.addEventListener("play", onPlay);
    player.addEventListener("pause", onPause);
    player.addEventListener("ended", onEnded);
    player.addEventListener("error", onError);
    return () => {
      for (const e of PLACE_EVENTS) player.removeEventListener(e, onPlace);
      player.removeEventListener("timeupdate", onTime);
      player.removeEventListener("play", onPlay);
      player.removeEventListener("pause", onPause);
      player.removeEventListener("ended", onEnded);
      player.removeEventListener("error", onError);
    };
  }, [load, neighbor, reciter, show]);

  const play = useCallback(
    (chapter: number, verse: number) => {
      only.current = null;
      started.current = true;
      load({ chapter, verse });
    },
    [load],
  );
  const playRecorded = useCallback(
    (suras: Suras, chapter?: number) => {
      const from = chapter ?? suras.keys().next().value;
      const verse = from === undefined ? undefined : suras.get(from)?.[0];
      if (from === undefined || verse === undefined) return null;
      only.current = suras;
      started.current = true;
      const place = { chapter: from, verse };
      load(place);
      return place;
    },
    [load],
  );
  const toggle = useCallback(() => {
    const player = audio.current;
    if (!player || !at.current) return;
    if (player.paused) {
      takeAudio("recitation");
      void player.play().catch(() => setPaused(true));
    } else player.pause();
  }, []);
  const step = useCallback(
    (by: 1 | -1) => {
      if (!at.current) return;
      const next = neighbor(at.current, by);
      if (next) load(next);
    },
    [load, neighbor],
  );
  const stop = useCallback(() => load(null), [load]);
  // A tab come back to after the recitation has stood paused too long lets it go, as the music's
  // player does, so its mini player does not stand over the page hours later.
  const playedAt = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each change is the reader's doing.
  useEffect(() => {
    playedAt.current = Date.now();
  }, [paused, current]);
  useEffect(() => {
    if (!paused || !current) return;
    const onShow = () => {
      if (document.visibilityState === "visible" && leftTooLong(playedAt.current)) stop();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [paused, current, stop]);
  const position = useCallback(() => {
    const player = audio.current;
    return player?.duration ? Math.min(1, player.currentTime / player.duration) : 0;
  }, []);
  // The site's music beginning stops the recitation; a sound in another tab pauses it.
  const rest = useCallback(() => audio.current?.pause(), []);
  useEffect(() => holdAudio("recitation", stop, rest), [stop, rest]);
  const voice = useCallback((id: string) => {
    write(KEPT_RECITER, id);
    setChosen(id);
  }, []);
  const choose = useCallback(
    (id: string) => {
      voice(id);
      const here = `${window.location.pathname}${window.location.search}`;
      const shown = voiced(here, reciters.find((r) => r.id === id)?.language);
      if (shown !== here) router.replace(shown, { scroll: false });
    },
    [voice, reciters, router],
  );
  const setRepeat = useCallback((on: boolean) => {
    write(KEPT_REPEAT, on ? "on" : "off");
    setRepeatState(on);
  }, []);

  // A voice played from its own sheet (`ReciterSheet`), once it is the one reciting. One in
  // progress plays the verses it has from a sura on, and the reader goes where that starts, so
  // the page follows. A whole one takes up the verse being recited, from its start where the
  // voice is new and from where it stood paused where it is the same; with nothing recited it
  // starts the book. Its language is turned on in the reader as a voice chosen in the menu's is.
  const begin = useCallback(
    (suras: Suras | null, chapter: number | undefined, fresh: boolean) => {
      const here = `${window.location.pathname}${window.location.search}`;
      const shown = voiced(here, reciter?.language);
      const place = at.current;
      if (suras?.size || !place) {
        // It starts in a sura of its own and the reader goes there. The address takes the
        // language first, since what follows the recitation into another sura
        // (`RecitationRow`) goes by the address as it stands.
        if (shown !== here) window.history.replaceState(window.history.state, "", shown);
        const first = versesOf(1)[0] ?? 1;
        const from = suras?.size ? playRecorded(suras, chapter) : { chapter: 1, verse: first };
        if (!suras?.size) play(1, first);
        if (from) router.push(suraAt(from));
        return;
      }
      if (shown !== here) router.replace(shown, { scroll: false });
      if (fresh) load(place);
      else if (audio.current?.paused) toggle();
    },
    [reciter?.language, versesOf, playRecorded, play, load, toggle, router],
  );
  // What a voice taken from its own sheet starts with, kept until it is the one reciting.
  const taken = useRef<{ suras: Suras | null; chapter: number | undefined } | null>(null);
  const take = useCallback(
    (id: string, suras: Suras | null, chapter?: number) => {
      setDescribed(null);
      if (id === reciter?.id) begin(suras, chapter, false);
      else {
        taken.current = { suras, chapter };
        voice(id);
      }
    },
    [reciter?.id, begin, voice],
  );

  // A new reciter takes up the verse playing, from its start; one taken from its own sheet
  // begins as that sheet asked.
  const playingWith = useRef(reciter?.id);
  useEffect(() => {
    if (playingWith.current === reciter?.id) return;
    playingWith.current = reciter?.id;
    // Another reciter has its own verses: the whole sura again.
    only.current = null;
    const start = taken.current;
    taken.current = null;
    if (start) begin(start.suras, start.chapter, true);
    else if (at.current) load(at.current);
  }, [reciter?.id, load, begin]);

  // The verse playing, marked on the page; glided to as playing starts, then kept at the steady
  // place while the page follows it.
  // A new sura's verse may not be on the page yet (the page follows into the next sura), so it is
  // looked for again each frame for a few seconds, and found again whenever the page changes.
  // A page out of sight runs no frames and may have missed verses, so coming back to it finds the
  // verse playing again and brings it into view.
  const shownIn = useRef<number | null>(null);
  const [returned, setReturned] = useState(0);
  const metReturn = useRef(0);
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState === "visible") setReturned((n) => n + 1);
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, []);
  useEffect(() => {
    if (!current) return;
    const id = `${current.chapter}:${current.verse}`;
    const back = metReturn.current !== returned;
    metReturn.current = returned;
    const glide = started.current || back || shownIn.current !== current.chapter;
    started.current = false;
    if (glide) {
      setFollowing(true);
      setOutOfView(null);
    }
    const follow = glide || followingNow.current;
    let el: HTMLElement | null = null;
    let frame = 0;
    const until = performance.now() + 4000;
    const mark = () => {
      el = document.getElementById(id);
      if (!el) {
        if (performance.now() < until) frame = requestAnimationFrame(mark);
        return;
      }
      shownIn.current = current.chapter;
      // In Reading with texts beside it, the verse recited is marked in each.
      markVerse(el, "data-recited", true);
      if (follow) bringToSteady(el);
      else setOutOfView(outOf(el));
    };
    mark();
    return () => {
      cancelAnimationFrame(frame);
      if (el) markVerse(el, "data-recited", false);
    };
  }, [current, returned]);

  // A scroll of the reader's own (a wheel, a touch, a key) that moves the page past a nudge lets
  // the verse playing go; the page then stays where the reader takes it until the way back or a
  // new recitation. A nudge of a few lines is measured from where the reader's scroll began, and
  // the page's own glides come with no wheel, touch or key, so they never count. Once a scroll
  // rests, the page notes whether the verse playing is out of view, which the way back shows for.
  const playing = current !== null;
  useEffect(() => {
    if (!playing) return;
    let intent = 0;
    let timer = 0;
    // Each scroller's last place, so a scroll by hand is measured from where it stood before.
    const last = new Map<EventTarget, number>();
    let from: { target: EventTarget; y: number } | null = null;
    const mine = () => {
      intent = performance.now();
    };
    const onKey = (e: KeyboardEvent) => {
      if (SCROLL_KEYS.has(e.key)) mine();
    };
    const settle = () => {
      from = null;
      if (followingNow.current) return;
      const place = at.current;
      const el = place && document.getElementById(`${place.chapter}:${place.verse}`);
      setOutOfView(el ? outOf(el) : "off");
    };
    const onScroll = (e: Event) => {
      const target = e.target ?? document;
      const y = target instanceof HTMLElement ? target.scrollTop : window.scrollY;
      const before = last.get(target) ?? y;
      last.set(target, y);
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, SETTLED_MS);
      if (performance.now() - intent > INTENT_MS) return;
      if (from?.target !== target) from = { target, y: before };
      if (followingNow.current && Math.abs(y - from.y) > DELIBERATE) {
        followingNow.current = false;
        setFollowing(false);
      }
    };
    const quiet = { passive: true, capture: true } as const;
    window.addEventListener("wheel", mine, quiet);
    window.addEventListener("touchmove", mine, quiet);
    window.addEventListener("keydown", onKey, true);
    // Captured, so a sheet's own scroll is heard too.
    window.addEventListener("scroll", onScroll, quiet);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("wheel", mine, quiet);
      window.removeEventListener("touchmove", mine, quiet);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, quiet);
    };
  }, [playing]);

  const rejoin = useCallback(() => {
    const place = at.current;
    setFollowing(true);
    setOutOfView(null);
    const el = place && document.getElementById(`${place.chapter}:${place.verse}`);
    if (!el) return false;
    bringToSteady(el);
    return true;
  }, []);

  // The system's controls: the lock screen, a headset, the keyboard's media keys. With nothing
  // recited it says nothing, and what the site's music says there stands.
  useEffect(() => {
    if (!current || !reciter) return leaveSystem("recitation");
    // The sura's cover is every one of its verses' artwork, as an album's is its tracks'.
    const art = cover("sura", current.chapter);
    tellSystem("recitation", {
      title: `Verse ${current.chapter}:${current.verse}`,
      artist: shortName(reciter),
      album: `Sura ${current.chapter}`,
      artwork: art
        ? [{ src: art.src, sizes: `${art.width}x${art.height}`, type: "image/webp" }]
        : [],
    });
  }, [current, reciter]);
  useEffect(() => {
    if (!current) return;
    setSystemControls("recitation", {
      play: toggle,
      pause: toggle,
      previoustrack: () => step(-1),
      nexttrack: () => step(1),
      stop,
    });
  }, [current, toggle, step, stop]);
  // The frame left with a verse still in it: the system's player does not go on naming it.
  useEffect(() => () => leaveSystem("recitation"), []);

  const value = useMemo<RecitationValue>(
    () => ({
      reciters,
      backend,
      reciter,
      choose,
      about: setDescribed,
      current,
      paused,
      progress,
      position,
      repeat,
      setRepeat,
      play,
      playRecorded,
      toggle,
      step,
      stop,
      away,
      awayTo,
      rejoin,
    }),
    [
      reciters,
      backend,
      reciter,
      choose,
      current,
      paused,
      progress,
      position,
      repeat,
      setRepeat,
      play,
      playRecorded,
      toggle,
      step,
      stop,
      away,
      awayTo,
      rejoin,
    ],
  );
  return (
    <RecitationContext.Provider value={value}>
      {children}
      {toast}
      <ReciterSheet
        reciter={reciters.find((r) => r.id === described) ?? null}
        backend={backend}
        counts={counts}
        titles={titles}
        onClose={() => setDescribed(null)}
        onPlay={(r, suras, chapter) => take(r.id, suras, chapter)}
      />
      {reciter?.in_progress ? (
        <RecordedSheet
          open={browsing}
          onClose={() => setBrowsing(false)}
          reciter={reciter}
          counts={counts}
          titles={titles}
          onPlay={(suras, chapter) => {
            setBrowsing(false);
            // The reader goes where the recitation starts, so the page follows it from there; the
            // full player, if up, stays up.
            const from = playRecorded(suras, chapter);
            if (from) router.push(suraAt(from));
          }}
        />
      ) : null}
    </RecitationContext.Provider>
  );
}
