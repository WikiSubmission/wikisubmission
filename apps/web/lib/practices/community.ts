import "server-only";

import { dateAt } from "@ws/practices";
import { authClient, type Viewer } from "../auth/server";
import { publishedCommunities } from "../communities";
import type { Here } from "../communities/near";
import { countryName, meetsAll } from "../communities/time";
import { type CommunityChoice, communityChoices } from "../dashboard/communities";
import type { ReaderCity } from ".";

/** The community a Submitter gathers with, as the card under their city on Practices shows it. */
export interface YourCommunity {
  /** The viewer, whose profile the chooser sets. */
  viewer: string;
  /**
   * The community the profile names, by id, published or not; "" for none. The chooser starts on
   * it, so a choice not shown publicly is still the one marked, as on the communities' page.
   */
  chosen: string;
  /** The city the viewer keeps, which orders the chooser's communities by nearness. */
  here: Here | null;
  community: {
    id: string;
    city: string;
    /** When it gathers, as its tile says it; where nothing repeats, where it is. */
    line: string;
    picture: string | null;
  } | null;
  choices: CommunityChoice[];
}

/**
 * A signed-in Submitter's community for Practices, as the app's `YourCommunityCard` reads it: the
 * published one their profile names, or none with the communities to choose from. Null for anyone
 * who did not give Submitter, since a community is a Submitter's.
 */
export async function yourCommunity(
  viewer: Viewer,
  /** The city the viewer keeps, read beside this for the page's own card. */
  city: Promise<ReaderCity | null>,
): Promise<YourCommunity | null> {
  const db = await authClient();
  const { data } = await db.from("profiles").select("religion").eq("id", viewer.id).maybeSingle();
  if (data?.religion !== "submitter") return null;
  const [published, choices, kept] = await Promise.all([
    publishedCommunities(),
    communityChoices(),
    city,
  ]);
  const c = viewer.community ? published.find((x) => x.id === viewer.community) : undefined;
  return {
    viewer: viewer.id,
    chosen: viewer.community ?? "",
    here: kept ? { latitude: kept.latitude, longitude: kept.longitude } : null,
    community: c
      ? {
          id: c.id,
          city: c.locality || c.name,
          line:
            meetsAll(c.meetups, c.time_zone ? dateAt(new Date(), c.time_zone) : undefined) ||
            [c.region, countryName(c.country)].filter(Boolean).join(", "),
          picture: c.image_url || null,
        }
      : null,
    choices,
  };
}
