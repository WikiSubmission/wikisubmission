"use client";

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

/** Shares a track by its link, as `shareLink` does: its address, which opens Music on it in the player. */
export function shareTrack(slug: string, title: string, by: string): Promise<string | null> {
  return shareLink(trackLink(window.location.origin, slug), `${title} by ${by}`);
}
