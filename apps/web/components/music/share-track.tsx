"use client";

import { GlyphButton, ShareGlyph, useToast } from "@ws/ui";
import { trackLink } from "../../lib/music";

/**
 * Shares a link: the system's share sheet where there is one, else the link copied. Gives what to
 * say, or null where the sheet said it (or was put away).
 */
export async function shareLink(url: string, title: string): Promise<string | null> {
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
    } catch {
      // Put away without sharing: nothing to say.
    }
    return null;
  }
  try {
    await navigator.clipboard.writeText(url);
    return "Link copied";
  } catch {
    return "The link could not be copied";
  }
}

/** Shares a track by its link, as `shareLink` does. */
export function shareTrack(slug: string, title: string, by: string): Promise<string | null> {
  return shareLink(trackLink(window.location.origin, slug), `${title} by ${by}`);
}

/**
 * Shares a track: the system's share sheet where there is one (a phone, Safari), else the link
 * copied. The link is the track's address, which opens Music on it in the player. Said
 * in a toast: the caller's (the full player's, inside its sheet) or its own.
 */
export function ShareTrack({
  slug,
  title,
  by,
  say,
}: {
  slug: string;
  title: string;
  /** Who it is by, as one line. */
  by: string;
  say?: (words: string) => void;
}) {
  const { toast, show } = useToast();
  const tell = say ?? show;
  const share = async () => {
    const said = await shareTrack(slug, title, by);
    if (said) tell(said);
  };
  return (
    <>
      <GlyphButton aria-label={`Share ${title}`} title="Share" onClick={() => void share()}>
        <ShareGlyph />
      </GlyphButton>
      {say ? null : toast}
    </>
  );
}
