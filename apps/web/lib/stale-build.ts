import { sessionStore } from "./storage.ts";

/*
 * A tab left open across a deploy runs the build it loaded, and the server keeps only the newest
 * build's files: the first page it moves to whose code it had not fetched yet asks for a file that
 * is gone, and the page fails. A navigation the server answers already loads the page whole when
 * the builds differ; one taken from what the tab prefetched before the deploy does not, nor does a
 * part of a page loaded later, so the error page catches it. Loading the page whole fetches the
 * new build, which is what a hard reload did by hand.
 *
 * The other failure is two builds in one tab. A browser could answer a navigation from its own
 * cache with an older build's data (`patches/next.patch` ends that, but a copy kept before it may
 * be a year old), and its scripts ran beside the new build's. Turbopack shortens the names modules
 * export, each build its own way, so one build's page asked another's module for a component by a
 * name it does not have and drew undefined.
 */

const KEY = "ws.reloaded";

/** How long after one reload a second failure is left on the page rather than reloaded again. */
const GUARD_MS = 30_000;

/** A component that is undefined (React's 130), or a module whose code never came. */
const MIXED_BUILDS =
  /react\.dev\/errors\/130\b|Element type is invalid|module factory is not available/;

/** Whether an error is the site's own code missing, or mixed with another build's. */
export function isStaleBuild(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === "ChunkLoadError" ||
    /Failed to load chunk|Loading (CSS )?chunk|dynamically imported module/i.test(error.message) ||
    MIXED_BUILDS.test(error.message)
  );
}

// A failed client transition can surface as a plain render error without a chunk name.
// Keep only the destination path in memory. A fresh document starts without a transition.
let navigation: { path: string; started: number } | undefined;

export function rememberNavigation(href: string, now = Date.now()) {
  navigation = undefined;
  let target: URL;
  try {
    target = new URL(href, window.location.href);
  } catch {
    return;
  }
  if (
    target.origin !== window.location.origin ||
    target.pathname === window.location.pathname ||
    /^\/(dashboard|auth|email|chat)(\/|$)/.test(target.pathname)
  )
    return;
  navigation = { path: target.pathname, started: now };
}

export function reloadPage() {
  window.location.reload();
}

/** Allow one automatic recovery, with manual reload still available after a repeated failure. */
export function recoverPage(
  error: Error & { digest?: string },
  reload: () => void = reloadPage,
  now = Date.now(),
): boolean {
  const target = navigation;
  navigation = undefined;
  const duringNavigation =
    target &&
    !error.digest &&
    now >= target.started &&
    now - target.started < 15_000 &&
    target.path === window.location.pathname;
  if (!duringNavigation && !isStaleBuild(error)) return false;
  const last = sessionStore.read(KEY, (raw) => Number(raw) || 0);
  if (now - last < GUARD_MS) return false;
  if (!sessionStore.write(KEY, String(now))) return false;
  reload();
  return true;
}
