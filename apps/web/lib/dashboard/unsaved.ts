/**
 * Whether a press on a link takes the page away, and what is written on it. A link to a place on
 * the same page, or to the same page sorted or filtered anew, leaves the page as it is.
 */
export function leavesPage(href: string, here: string): boolean {
  const to = new URL(href, here);
  const from = new URL(here);
  // An address the browser hands to another app (mailto, tel) leaves the page standing.
  if (!/^https?:$/.test(to.protocol)) return false;
  return to.origin !== from.origin || to.pathname !== from.pathname;
}
