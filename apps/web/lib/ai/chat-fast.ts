"use client";

import { useSyncExternalStore } from "react";
import { localStore } from "../storage";

/*
 * Fast mode: on, a chat is answered by the quicker model; off, by the deeper one, which reads more
 * before it answers and takes about twice as long. On unless the reader turned it off, and
 * remembered in this browser. The dock shows the switch; each message sends its state.
 */
const FAST = "ws.chat.fast";
const fastListeners = new Set<() => void>();

function stored(): boolean {
  return localStore.read(FAST, (raw) => raw !== "off");
}

export function setFast(on: boolean) {
  // Storage can be refused; the switch then lasts until the page is left.
  if (on) localStore.remove(FAST);
  else localStore.write(FAST, "off");
  fastOverride = on;
  for (const l of fastListeners) l();
}

/** What the switch was set to on this page, for when storage refused to keep it. */
let fastOverride: boolean | null = null;
export const fastNow = () => fastOverride ?? stored();

const subscribeFast = (l: () => void) => {
  fastListeners.add(l);
  return () => fastListeners.delete(l);
};

/** Whether chat answers are fast, and a way to change it. On during the server render. */
export function useFast(): [boolean, (on: boolean) => void] {
  const fast = useSyncExternalStore(subscribeFast, fastNow, () => true);
  return [fast, setFast];
}
