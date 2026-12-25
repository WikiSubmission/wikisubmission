/**
 * Goes to a place on the page already open, and says whether there was one to go to. The router
 * leaves the page where it is when the address already names that place, so a second press did
 * nothing: this scrolls there every time. Every link takes it, and so does the search's result.
 */
export function toPlace(href: string): boolean {
  const here = window.location;
  const to = new URL(href, here.href);
  if (!to.hash || to.origin !== here.origin || to.pathname !== here.pathname) return false;
  if (to.search !== here.search) return false;
  const place = document.getElementById(decodeURIComponent(to.hash.slice(1)));
  if (!place) return false;
  if (to.hash !== here.hash) window.history.pushState(null, "", to.hash);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A place screens away is gone to at once: a glide that far runs long and stutters.
  const far = Math.abs(place.getBoundingClientRect().top) > window.innerHeight * 3;
  place.scrollIntoView({ behavior: still || far ? "instant" : "smooth", block: "start" });
  return true;
}
