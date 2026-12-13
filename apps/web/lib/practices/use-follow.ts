"use client";

import type { PracticePlace } from "@ws/db/contract";
import { useEffect, useState } from "react";
import { kilometersBetween } from ".";
import { follow, followedAt, locateHere, locationAllowed, onFollowChange } from "./locate";

/** How far counts as a move rather than a drift within the same place, as the app counts it. */
const MOVED_KM = 20;

/**
 * The city that follows this browser's location, as the app's `PlaceFollower` keeps one in step:
 * as Practices opens, whenever the last look was, since opening it is the person asking, and only
 * where the location is already allowed (it never asks), one coarse look; a move past twenty kilometers, or the same place named better,
 * becomes the city. A city chosen by name is left alone. `use` is the tap that starts it: the
 * location as the city at once, then followed. `at` is when the location last set the city, null
 * while the city does not follow it.
 */
export function useFollow({
  city,
  choose,
}: {
  city: PracticePlace | null;
  choose: (place: PracticePlace) => Promise<string | null>;
}) {
  const [at, setAt] = useState<Date | null>(null);
  const [locating, setLocating] = useState(false);
  const [why, setWhy] = useState<string | null>(null);

  useEffect(() => {
    setAt(followedAt());
    return onFollowChange(() => setAt(followedAt()));
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: one look as the city is first known, not on each change of it.
  useEffect(() => {
    if (!city || !followedAt()) return;
    let gone = false;
    void (async () => {
      if (!(await locationAllowed())) return;
      const found = await locateHere();
      if (gone || "error" in found) return;
      const moved = kilometersBetween(city, found.place) > MOVED_KM;
      if (moved || found.place.label !== city.label) {
        if (await choose(found.place)) return;
      }
      follow(new Date());
    })();
    return () => {
      gone = true;
    };
  }, [city === null]);

  const use = async () => {
    setLocating(true);
    setWhy(null);
    try {
      const found = await locateHere();
      if ("error" in found) return setWhy(found.error);
      const failed = await choose(found.place);
      if (failed) return setWhy(failed);
      follow(new Date());
    } finally {
      setLocating(false);
    }
  };

  return { at, use, locating, why };
}
