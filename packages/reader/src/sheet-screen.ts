import { useSyncExternalStore } from "react";

/*
 * What every open page sheet shares with the screen: one lock on the page's scroll, and one
 * choice of expanded or at the column, which may be the device's full screen.
 */

/*
 * The first sheet to open keeps what the root had; the last to close puts it back. Each sheet
 * keeping and restoring its own value left the page locked when two unmounted together, since
 * the second had kept "hidden". The last to close also leaves full screen, whatever its level: a
 * chat raised over the front page and expanded is the only sheet up, and lowering it must not
 * leave the browser in full screen over nothing. The check waits for the commit to finish, so a
 * sheet lowering as another rises (one holder of sheets giving way to another) is not a last one.
 */
let holds = 0;
let scrollBefore = "";
export function holdOpen(): () => void {
  const root = document.documentElement;
  if (holds++ === 0) {
    scrollBefore = root.style.overflow;
    root.style.overflow = "hidden";
  }
  return () => {
    if (--holds > 0) return;
    root.style.overflow = scrollBefore;
    queueMicrotask(() => {
      if (holds === 0) leaveFullscreen();
    });
  };
}

/*
 * Expanded or at the column: one choice for every sheet, so a sheet raised over another is the
 * same size as it, and the choice holds while sheets come and go. Expanding takes the browser
 * to the device's full screen where it can (the Fullscreen API, on the document so the dock,
 * stacked sheets and menus stay with it), and the sheet takes the whole screen under
 * `:fullscreen`. Where it cannot (an iPhone), the sheet grows within the window instead. Leaving
 * full screen by the browser's own way (Escape, its exit control) collapses the sheet too, and
 * lowering the last sheet leaves full screen.
 */
let expandedNow = false;
const expandedListeners = new Set<() => void>();
function setExpandedNow(on: boolean) {
  if (expandedNow === on) return;
  expandedNow = on;
  for (const l of expandedListeners) l();
}
export function inFullscreen() {
  return typeof document !== "undefined" && document.fullscreenElement != null;
}
function leaveFullscreen() {
  if (inFullscreen()) document.exitFullscreen().catch(() => {});
}
if (typeof document !== "undefined") {
  document.addEventListener("fullscreenchange", () => {
    if (!inFullscreen()) setExpandedNow(false);
  });
}
export function useExpanded(): [boolean, (on: boolean) => void] {
  const value = useSyncExternalStore(
    (notify) => {
      expandedListeners.add(notify);
      return () => expandedListeners.delete(notify);
    },
    () => expandedNow,
    () => false,
  );
  return [
    value,
    (on) => {
      setExpandedNow(on);
      if (!on) {
        leaveFullscreen();
        return;
      }
      const root = document.documentElement;
      // The call needs the gesture it is made in; a refusal leaves the grown sheet as it is.
      if (root.requestFullscreen) root.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
    },
  ];
}
