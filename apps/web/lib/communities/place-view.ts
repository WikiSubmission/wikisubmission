"use client";

import { useKeptChoice } from "../use-kept-choice";

/** How the places are shown on the Communities page: as cards on shelves (`grid`, as Topics names its tiles), or as rows. */
export const PLACE_VIEWS = ["grid", "list"] as const;
export type PlaceView = (typeof PLACE_VIEWS)[number];

/**
 * The view the reader chose, kept in this browser and shared by the Communities bar, where it is
 * chosen, and the page, which draws it.
 */
export const usePlaceView = () => useKeptChoice<PlaceView>("ws.communities.view", PLACE_VIEWS);
