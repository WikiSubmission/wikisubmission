import type { AudioOwner } from "./audio-focus";

/*
 * The system's own player (a phone's lock screen and Dynamic Island, a desk's media controls, a
 * headset's buttons) as the site's players speak to it. The browser keeps one for the whole page,
 * and the site has two players: the music, on every page, and the recitation, within the Quran.
 * Each writes to it only through here, and the system shows the one that last began to play: one
 * with nothing in it never clears what the other plays, and one brought back paused from the last
 * visit never speaks over it.
 *
 * Safari in a private tab gives the system the place and the length alone, never the title, the
 * artist or the artwork, whatever a page says: a private tab's player reads blank by its design.
 */

/** What the system's player says is playing. */
export interface SystemItem {
  title: string;
  artist: string;
  album?: string;
  artwork: MediaImage[];
  /** Its length in seconds as the site knows it, said until the file tells its own. */
  length?: number;
}

/** What its buttons do; one left out is not offered. */
export type SystemControls = Partial<Record<MediaSessionAction, MediaSessionActionHandler>>;

const ACTIONS = [
  "play",
  "pause",
  "stop",
  "previoustrack",
  "nexttrack",
  "seekbackward",
  "seekforward",
  "seekto",
] as const satisfies readonly MediaSessionAction[];

/** What each player holds, playing or paused, and what the buttons do for it. */
const held = new Map<AudioOwner, { item: SystemItem; controls: SystemControls }>();
/** The player the system's is showing. */
let speaker: AudioOwner | null = null;

const session = () =>
  typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : null;

/** Says what `owner` holds: shown now unless the other player is, and then once `owner` plays. */
export function tellSystem(owner: AudioOwner, item: SystemItem) {
  held.set(owner, { item, controls: held.get(owner)?.controls ?? {} });
  if (!speaker || speaker === owner) show(owner, item);
}

function show(owner: AudioOwner, item: SystemItem) {
  const s = session();
  if (!s) return;
  speaker = owner;
  const { title, artist, album, artwork } = item;
  s.metadata = new MediaMetadata({ title, artist, artwork, ...(album ? { album } : {}) });
}

/** Sets what the system's buttons do for `owner`, now where it is the one shown, else once it is. */
export function setSystemControls(owner: AudioOwner, controls: SystemControls) {
  const s = session();
  const mine = held.get(owner);
  if (mine) mine.controls = controls;
  if (!s || speaker !== owner) return;
  for (const action of ACTIONS) {
    try {
      s.setActionHandler(action, controls[action] ?? null);
    } catch {
      // A browser may offer the session while leaving an action out.
    }
  }
}

/** `owner` plays: the system shows what it holds, in place of the other player's. */
export function speakInSystem(owner: AudioOwner) {
  const mine = held.get(owner);
  if (!mine || speaker === owner) return;
  show(owner, mine.item);
  setSystemControls(owner, mine.controls);
}

/**
 * Says how long the item is and how far in it stands, as the player changes either: a browser with
 * more than one sound element on the page does not work it out alone. The system carries the place
 * on from there while it plays. Until the file has loaded its length is the one the site knows, or
 * none.
 */
export function placeInSystem(
  owner: AudioOwner,
  player: Pick<HTMLMediaElement, "currentTime" | "duration" | "playbackRate">,
) {
  const s = session();
  if (!s?.setPositionState || speaker !== owner) return;
  const { currentTime, playbackRate } = player;
  const duration = Number.isFinite(player.duration)
    ? player.duration
    : (held.get(owner)?.item.length ?? 0);
  if (duration <= 0) return s.setPositionState();
  s.setPositionState({
    duration,
    playbackRate: playbackRate || 1,
    position: Math.min(duration, Math.max(0, currentTime)),
  });
}

/** `owner` holds nothing now: the system shows what the other player holds, or empties. */
export function leaveSystem(owner: AudioOwner) {
  const s = session();
  held.delete(owner);
  if (!s || speaker !== owner) return;
  setSystemControls(owner, {});
  s.setPositionState?.();
  s.metadata = null;
  speaker = null;
  for (const other of held.keys()) speakInSystem(other);
}

/** When a player's place is said again: each change the system cannot carry on from by itself. */
export const PLACE_EVENTS = [
  "loadstart",
  "durationchange",
  "playing",
  "pause",
  "seeked",
  "ratechange",
] as const;
