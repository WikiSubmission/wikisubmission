/**
 * One sound at a time: the site's music and the Quran's recitation each say when they begin, and
 * whichever else was playing stops, as a phone hands its audio to the app that last played.
 */
export type AudioOwner = "music" | "recitation";

const owners = new Map<AudioOwner, () => void>();

/** What stops `owner` when another begins; returns its release. */
export function holdAudio(owner: AudioOwner, stop: () => void): () => void {
  owners.set(owner, stop);
  return () => {
    if (owners.get(owner) === stop) owners.delete(owner);
  };
}

/** `owner` begins: every other stops. */
export function takeAudio(owner: AudioOwner) {
  for (const [other, stop] of owners) if (other !== owner) stop();
}
