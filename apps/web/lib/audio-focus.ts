/**
 * One sound at a time: the site's music, the Quran's recitation and a recording heard on the
 * dashboard to judge it (`review`) each say when they begin, and whichever else was playing stops, as a phone hands its audio to the app that last played. The
 * site's other tabs are told too and pause what they play, each keeping its place, so two tabs
 * never sound at once.
 */
export type AudioOwner = "music" | "recitation" | "review";

interface Held {
  stop: () => void;
  pause: () => void;
}

const owners = new Map<AudioOwner, Held>();

/**
 * How long a player stands after anything last played, in milliseconds: a return within it finds
 * the mini player where it was left, and a later one finds none, so a track or a verse heard hours
 * ago does not stand over every page. The app keeps the same span (`Player.keptFor`).
 */
export const PLAYER_KEPT_FOR = 60 * 60 * 1000;

/** Whether a player last played at `playedAt` (milliseconds) has stood too long to keep. */
export const leftTooLong = (playedAt: number | undefined, now = Date.now()) =>
  !playedAt || now - playedAt > PLAYER_KEPT_FOR;

/** The name the site's tabs tell each other on that a sound has begun. */
export const AUDIO_CHANNEL = "ws.audio";

// Open only while something here could sound; none where the browser has no such channel.
let tabs: BroadcastChannel | null = null;

/**
 * What stops `owner` when another begins on this page, and what pauses it when a sound begins in
 * another tab; returns its release.
 */
export function holdAudio(owner: AudioOwner, stop: () => void, pause: () => void): () => void {
  const held = { stop, pause };
  owners.set(owner, held);
  if (!tabs && typeof BroadcastChannel !== "undefined") {
    tabs = new BroadcastChannel(AUDIO_CHANNEL);
    tabs.onmessage = () => {
      for (const { pause } of owners.values()) pause();
    };
  }
  return () => {
    if (owners.get(owner) !== held) return;
    owners.delete(owner);
    if (owners.size) return;
    tabs?.close();
    tabs = null;
  };
}

/** `owner` begins: every other stops, and the other tabs pause. */
export function takeAudio(owner: AudioOwner) {
  for (const [other, { stop }] of owners) if (other !== owner) stop();
  tabs?.postMessage(owner);
}
