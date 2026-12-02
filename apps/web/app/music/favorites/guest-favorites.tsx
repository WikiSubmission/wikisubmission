"use client";

import { site } from "@ws/site";
import { Button, ButtonLink, EmptyState } from "@ws/ui";
import { useEffect, useState } from "react";
import { useMusic } from "../../../components/music/music";
import { SignInNote } from "../../../components/sign-in-note";
import { FAILED_TITLE, TRY_AGAIN } from "../../../content/errors";
import { FAVORITES_HREF } from "../../../lib/music";
import type { Track } from "../../../lib/music/catalog";
import { MusicSection } from "../music-sections";
import { PlayActions } from "../play-actions";
import { TrackList } from "../track-list";
import { guestFavoriteTracks } from "./actions";

/**
 * A guest's favorite tracks, kept in this browser, the latest kept first, with Play and Shuffle.
 * They go to the account when the guest signs in. A read that failed says so, with Try again,
 * rather than standing as no favorites.
 */
export function GuestFavorites() {
  const music = useMusic();
  // The ids as one key, so the list is read again only as they change.
  const key = music?.favorites ? [...music.favorites].join(",") : null;
  const [list, setList] = useState<Track[] | "failed" | null>(null);
  // Counts the reads asked for again after one failed.
  const [reread, setReread] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `reread` asks for the read again.
  useEffect(() => {
    if (key === null) return;
    let live = true;
    guestFavoriteTracks(key ? key.split(",") : []).then(
      (found) => live && setList(found),
      () => live && setList("failed"),
    );
    return () => {
      live = false;
    };
  }, [key, reread]);
  if (list === null) return null;
  if (list === "failed")
    return (
      <EmptyState
        action={
          <Button
            onClick={() => {
              setList(null);
              setReread((n) => n + 1);
            }}
          >
            {TRY_AGAIN}
          </Button>
        }
      >
        {FAILED_TITLE}
      </EmptyState>
    );
  return list.length ? (
    <>
      <MusicSection id="favorite-tracks" title="Tracks" aside={<PlayActions tracks={list} />}>
        <TrackList tracks={list} label="Favorite tracks" />
      </MusicSection>
      {/* As the app's guest favorites say it: kept here, and on every device once signed in. */}
      <SignInNote title="Keep your favorites on every device" next={FAVORITES_HREF} />
    </>
  ) : (
    <NoFavorites />
  );
}

/**
 * The account's favorite tracks as the page read them, less any let go since, so a track removed
 * here leaves the list at once.
 */
export function AccountFavorites({ tracks }: { tracks: Track[] }) {
  const kept = useMusic()?.favorites;
  const list = kept ? tracks.filter((t) => kept.has(t.id)) : tracks;
  return list.length ? (
    <MusicSection id="favorite-tracks" title="Tracks" aside={<PlayActions tracks={list} />}>
      <TrackList tracks={list} label="Favorite tracks" />
    </MusicSection>
  ) : (
    <NoFavorites />
  );
}

/** No favorites yet, a guest's or an account's. */
export function NoFavorites() {
  return (
    <EmptyState action={<ButtonLink href={site.music}>Browse music</ButtonLink>}>
      The heart beside a track keeps it here.
    </EmptyState>
  );
}
