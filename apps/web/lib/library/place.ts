import { useSyncExternalStore } from "react";

/**
 * The section the open work belongs to. A work's address names none, so its page says so, and the
 * Library's bar reads it to keep the section chosen.
 */
let section: string | null = null;
const listeners = new Set<() => void>();

/** Sets the section for as long as the caller is mounted. Returns the release. */
export function setLibrarySection(next: string) {
  section = next;
  for (const l of listeners) l();
  return () => {
    if (section !== next) return;
    section = null;
    for (const l of listeners) l();
  };
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const useLibrarySection = () =>
  useSyncExternalStore(
    subscribe,
    () => section,
    () => null,
  );

/**
 * The Library bar's own slot, which a work's page fills with its place in the text once its
 * title has scrolled away, as a navigation bar takes the title on iOS. While it is filled the bar
 * gives the slot the room its sections had.
 */
let barSlot: HTMLElement | null = null;
let barTaken = false;
const barListeners = new Set<() => void>();
const barChanged = () => {
  for (const l of barListeners) l();
};
const subscribeBar = (l: () => void) => {
  barListeners.add(l);
  return () => {
    barListeners.delete(l);
  };
};

/** The bar hands over its slot as it mounts, and takes it back as it goes. */
export function setLibraryBarSlot(el: HTMLElement | null) {
  barSlot = el;
  barChanged();
}

/** Takes the bar's room, or gives it back. Returns the release, for an effect's cleanup. */
export function takeLibraryBar(taken: boolean) {
  barTaken = taken;
  barChanged();
  return () => {
    if (!barTaken) return;
    barTaken = false;
    barChanged();
  };
}

export const useLibraryBarSlot = () =>
  useSyncExternalStore(
    subscribeBar,
    () => barSlot,
    () => null,
  );

export const useLibraryBarTaken = () =>
  useSyncExternalStore(
    subscribeBar,
    () => barTaken,
    () => false,
  );
