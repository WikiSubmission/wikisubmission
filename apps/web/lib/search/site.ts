import { site, siteGroups } from "@ws/site";
import { ARTIST_META, PLACE_TITLES, trackMeta } from "../../content/search";
import { browserAuth } from "../auth/client";
import { artistHref, creditLine, FAVORITES_HREF, trackHref } from "../music";
import { readAll } from "../read-all";
import { appendicesHref, plainState } from "../reader/href";
import { namedIn, type PlaceId, placesNamed } from "./places";
import { defineTarget, type SearchSuggestion } from "./types";

/** Music's artists and tracks by name, for search to offer as their names are typed. */
interface SiteLists {
  artists: Array<{ slug: string; name: string }>;
  tracks: Array<{ slug: string; title: string; credit: string }>;
}

/** Where each of the site's places lives. */
const PLACE_HREFS: Record<PlaceId, string> = {
  bookmarks: site.bookmarks,
  appendices: appendicesHref(plainState),
  practices: site.practices,
  music: site.music,
  favorites: FAVORITES_HREF,
  studio: site.studio,
  library: site.library,
  communities: siteGroups.find((g) => g.id === "community")?.bar?.href ?? "/",
};

/**
 * The published music's names, read once a page, every one past the API's thousand rows; without
 * them (a read that fails) the places still answer.
 */
async function loadMusic(): Promise<SiteLists> {
  const db = browserAuth();
  const [artists, tracks] = await Promise.all([
    readAll((from, to) =>
      db
        .from("music_artists")
        .select("slug, name")
        .order("position")
        .order("name")
        .order("slug")
        .range(from, to),
    ),
    readAll((from, to) =>
      db
        .from("music_tracks")
        .select("slug, title, credits:music_track_artists(position, artist:music_artists(name))")
        .eq("published", true)
        .order("released", { ascending: false, nullsFirst: false })
        .order("slug")
        .range(from, to),
    ),
  ]);
  return {
    artists,
    tracks: tracks.map((t) => ({
      slug: t.slug,
      title: t.title,
      credit: creditLine(
        [...t.credits]
          .sort((a, b) => a.position - b.position)
          .flatMap((c) => (c.artist ? [c.artist] : [])),
      ),
    })),
  };
}

/**
 * The site itself as a search target: its own places (Bookmarks, Appendices, Prayer times,
 * Music, Favorite tracks, the Library, Communities) by the words people use for them, and music's
 * artists and tracks by name, as the app's search offers them. They follow the search itself,
 * and only under Everything.
 */
export const siteTarget = defineTarget<SiteLists>({
  id: "site",
  label: "The site",
  placeholder: "Search or ask",
  examples: [],
  load: () => loadMusic().catch(() => ({ artists: [], tracks: [] })),
  suggest: (query, { artists, tracks }) => {
    const places: SearchSuggestion[] = placesNamed(query).map((id) => ({
      id: `place-${id}`,
      label: PLACE_TITLES[id],
      meta: PLACE_TITLES[id],
      kind: "place",
      place: id,
      href: PLACE_HREFS[id],
    }));
    const byArtist: SearchSuggestion[] = namedIn(query, artists, (a) => a.name).map((a) => ({
      id: `artist-${a.slug}`,
      label: a.name,
      meta: ARTIST_META,
      kind: "artist",
      href: artistHref(a.slug),
    }));
    const byTrack: SearchSuggestion[] = namedIn(query, tracks, (t) => t.title).map((t) => ({
      id: `track-${t.slug}`,
      label: t.title,
      meta: trackMeta(t.credit),
      kind: "track",
      href: trackHref(t.slug),
    }));
    return { exact: [], related: [...places, ...byArtist, ...byTrack] };
  },
  resultsHref: () => site.music,
});
