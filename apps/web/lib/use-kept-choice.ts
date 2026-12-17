"use client";

import { useCallback, useSyncExternalStore } from "react";
import { localStore } from "./storage";

/** What was chosen this visit, by key, so a browser that keeps nothing still holds the choice. */
const chosen = new Map<string, string>();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    // Another tab chose: what is kept now is what stands.
    if (e.key === null) chosen.clear();
    else chosen.delete(e.key);
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};

/**
 * One of a few `choices`, kept in this browser under `key` and shared by everything on the page
 * that asks for it: the first until another is chosen. The server draws the first, and the browser
 * turns to the one kept once it has arrived. Pass `choices` as a constant.
 */
export function useKeptChoice<T extends string>(
  key: string,
  choices: readonly [T, ...T[]],
): [T, (choice: T) => void] {
  const read = useCallback((): T => {
    const kept = chosen.get(key) ?? localStore.read(key, (raw) => raw);
    return choices.find((c) => c === kept) ?? choices[0];
  }, [key, choices]);
  const value = useSyncExternalStore(subscribe, read, () => choices[0]);
  const choose = useCallback(
    (choice: T) => {
      chosen.set(key, choice);
      localStore.write(key, choice);
      for (const listener of listeners) listener();
    },
    [key],
  );
  return [value, choose];
}
