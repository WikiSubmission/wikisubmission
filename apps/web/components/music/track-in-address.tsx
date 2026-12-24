"use client";

import { site } from "@ws/site";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { trackHref, trackIn } from "../../lib/music";
import { useMusic } from "./music";

/**
 * On all of Music, the address is the track in the player (`/music/track/<slug>`), so the address
 * copied or reloaded opens Music on it; with nothing in the player it is Music's own. A Library
 * recording or a sound from Studio in the player has no track address (Music would answer its slug
 * with a 404), so Music keeps its own. A genre, an artist and Favorites keep their own addresses.
 */
export function TrackInAddress() {
  const music = useMusic();
  const pathname = usePathname();
  const current = music?.current;
  const slug = current && !current.work && !current.file ? current.slug : null;
  // Music's own address comes back only once a track has left the player: an address arrived at
  // names its track before the player has taken it.
  const had = useRef<string | null>(null);
  useEffect(() => {
    const left = had.current !== null && slug === null;
    had.current = slug;
    if (pathname !== site.music && !trackIn(pathname)) return;
    if (!slug && !left) return;
    const want = slug ? trackHref(slug) : site.music;
    if (pathname === want) return;
    window.history.replaceState(window.history.state, "", want);
  }, [slug, pathname]);
  return null;
}
