import { sessionStore } from "./storage.ts";

/*
 * A tab left open across a deploy runs the build it loaded, and the server keeps only the newest
 * build's files: the first page it moves to whose code it had not fetched yet asks for a file that
 * is gone, and the page fails. A navigation the server answers already loads the page whole when
 * the builds differ; one taken from what the tab prefetched before the deploy does not, nor does a
 * part of a page loaded later, so the error page catches it. Loading the page whole fetches the
 * new build, which is what a hard reload did by hand.
 */

const KEY = "ws.reloaded";

/** How long after one reload a second failure is left on the page rather than reloaded again. */
const GUARD_MS = 30_000;

/** Whether an error is a file of the site's own code that did not load. */
export function isStaleBuild(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === "ChunkLoadError" ||
    /Failed to load chunk|Loading (CSS )?chunk|dynamically imported module/i.test(error.message)
  );
}

/**
 * Loads the page whole for a file that did not load, unless it did so within the guard, so a page
 * that fails again after the reload shows its error instead of reloading forever. A tab that
 * refuses storage cannot keep the guard, so it is never reloaded. Whether it reloads.
 */
export function reloadStaleBuild(
  error: unknown,
  reload: () => void = () => window.location.reload(),
  now: number = Date.now(),
): boolean {
  if (!isStaleBuild(error)) return false;
  const last = sessionStore.read(KEY, (raw) => Number(raw) || 0);
  if (now - last < GUARD_MS) return false;
  if (!sessionStore.write(KEY, String(now))) return false;
  reload();
  return true;
}
