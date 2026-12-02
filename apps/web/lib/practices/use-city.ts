"use client";

import type { PracticePlace } from "@ws/db/contract";
import { practicePlace } from "@ws/practices";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { localStore } from "../storage";
import { MIDPOINT_STORE, PRACTICE_STORE, type ReaderCity } from ".";
import { forgetCity, keepCity, keepMidpoint } from "./actions";

function stored(): PracticePlace | null {
  return localStore.read(PRACTICE_STORE, (raw) => (raw ? practicePlace(JSON.parse(raw)) : null));
}

/** A guest's afternoon at the midpoint, kept in this browser beside the city. */
function storedMidpoint(): boolean {
  return localStore.read(MIDPOINT_STORE, (raw) => raw === "true");
}

/** Without storage the choice still serves this visit. */
function storeMidpoint(on: boolean) {
  if (on) localStore.write(MIDPOINT_STORE, "true");
  else localStore.remove(MIDPOINT_STORE);
}

/** Without storage the city still serves this visit. */
function store(place: PracticePlace | null) {
  if (place) localStore.writeJson(PRACTICE_STORE, place);
  else localStore.remove(PRACTICE_STORE);
}

/**
 * The one city the practices are read for. Signed in, it is the account's, read on the server and
 * changed there, so the dashboard and every device follow. Signed out, it is this browser's alone.
 * A city chosen before signing in becomes the account's on the first signed-in visit when the
 * account has none, and the browser forgets it once the account holds a city, so a shared
 * computer keeps no trace. One effect sets the city from both, so running it twice (as React's
 * development mode does) lands where running it once would.
 * `ready` is false until a guest's browser has been read, so nothing is drawn on a guess. The city
 * carries the afternoon at the midpoint where it is chosen (`ReaderCity`), the account's or the
 * browser's as the city is, and a city chosen later keeps it.
 */
export function useCity({ initial, signedIn }: { initial: ReaderCity | null; signedIn: boolean }) {
  const router = useRouter();
  const [city, setCity] = useState<ReaderCity | null>(initial);
  const [ready, setReady] = useState(signedIn);
  useEffect(() => {
    const kept = stored();
    setReady(true);
    if (!signedIn) return setCity(kept ? { ...kept, midpoint: storedMidpoint() } : null);
    if (initial) {
      setCity(initial);
      if (kept) store(null);
      return;
    }
    // An account without a city takes the one this browser kept. The browser forgets it only
    // once the account has it, so a save that fails loses nothing and is tried again next visit.
    const midpoint = storedMidpoint();
    setCity(kept ? { ...kept, midpoint } : null);
    if (kept)
      void keepCity(kept).then(async (failed) => {
        if (failed) return;
        if (midpoint && (await keepMidpoint(true))) return;
        store(null);
        storeMidpoint(false);
        router.refresh();
      });
  }, [signedIn, initial, router]);

  /** Keeps a city as the one, and says why when it could not. */
  const choose = async (place: PracticePlace): Promise<string | null> => {
    if (signedIn) {
      const failed = await keepCity(place).catch(() => "Not saved.");
      if (failed) return failed;
      router.refresh();
    } else store(place);
    setCity({ ...place, midpoint: city?.midpoint ?? false });
    return null;
  };

  /** Keeps the afternoon at the midpoint, or not, and says why when it could not. */
  const setMidpoint = async (on: boolean): Promise<string | null> => {
    if (signedIn) {
      const failed = await keepMidpoint(on).catch(() => "Not saved.");
      if (failed) return failed;
      router.refresh();
    } else storeMidpoint(on);
    setCity((c) => (c ? { ...c, midpoint: on } : c));
    return null;
  };

  const remove = async (): Promise<string | null> => {
    if (signedIn) {
      const failed = await forgetCity().catch(() => "Not removed.");
      if (failed) return failed;
      router.refresh();
    } else store(null);
    setCity(null);
    return null;
  };

  return { city, ready, choose, remove, setMidpoint };
}
