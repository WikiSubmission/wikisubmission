"use client";

import { practicePlace } from "@ws/practices";
import { useEffect, useState } from "react";
import { PRACTICE_STORE } from "../practices";
import { localStore } from "../storage";
import type { Here } from "./near";

/**
 * The city nearness is read from, handed in from the server (the account's kept city, else where
 * the edge places the request), and for a stranger this browser's kept city over it, read once the
 * page is in the browser. Read only: the city is chosen on Practices.
 */
export function useHere(initial: Here | null, signedIn: boolean): Here | null {
  const [here, setHere] = useState(initial);
  useEffect(() => {
    if (signedIn) return setHere(initial);
    const place = localStore.readJson(PRACTICE_STORE, (data) =>
      data === null ? null : practicePlace(data),
    );
    setHere(place ? { latitude: place.latitude, longitude: place.longitude } : initial);
  }, [initial, signedIn]);
  return here;
}
