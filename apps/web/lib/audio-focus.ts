/**
 * One sound at a time: the site's music and the Quran's recitation each say when they begin, and
 * whichever else was playing stops, as a phone hands its audio to the app that last played. The
 * site's other tabs are told too and pause what they play, each keeping its place, so two tabs
 * never sound at once.
 */
export type AudioOwner = "music" | "recitation";

interface Held {
  stop: () => void;
  pause: () => void;
}

const owners = new Map<AudioOwner, Held>();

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
