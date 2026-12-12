import links from "./app-links.json" with { type: "json" };

/**
 * Which of the site's pages the iOS app opens, kept once for both clients. The site serves
 * `components` in its apple-app-site-association file, so iOS hands those paths to the app and
 * every other path to the browser; the app's router must have a screen for each. `opens` and
 * `site` are the contract's examples: the web's tests check that each is a page it builds and that
 * the components claim exactly the `opens` list, and the app's `RouteTests` read this same file
 * and check that its router opens each of `opens` and none of `site`. A path the app claims but
 * cannot open would come back to it from the browser, so the two lists move together.
 */
/**
 * One rule of the association, in Apple's terms: a path, and where `?` is given, query items the
 * address must carry, each matching its pattern (a look-up's `q`, which the app cannot show).
 */
export type AppLinkComponent = { "/": string; "?"?: Record<string, string>; exclude?: boolean };

export const appLinks: {
  appID: string;
  /**
   * The Android app, by its package and the SHA-256 fingerprints of the certificates its builds
   * are signed with (Play's app signing key, and an upload or local key to test with), which the
   * site serves in `assetlinks.json` so the system hands the paths the app claims to it.
   */
  android: { package: string; fingerprints: string[] };
  components: AppLinkComponent[];
  reader: { path: string; chapter: number; verse?: number }[];
  opens: string[];
  site: string[];
} = links;

/** Apple's pattern: `*` is any run of characters, `?` one character, the rest literal. */
const pattern = (glob: string) =>
  new RegExp(
    `^${glob
      .split("")
      .map((c) => (c === "*" ? ".*" : c === "?" ? "." : c.replace(/[.+^${}()|[\]\\/]/g, "\\$&")))
      .join("")}$`,
  );

/**
 * Whether iOS hands this path to the app: the first component to match decides. A component with
 * query items matches only an address that carries each of them, its value matching the pattern.
 */
export function claimedByApp(path: string): boolean {
  const bare = path.split(/[?#]/)[0] ?? path;
  const query = new URLSearchParams(path.split("#")[0]?.split("?")[1] ?? "");
  for (const component of appLinks.components) {
    if (!pattern(component["/"]).test(bare)) continue;
    const items = Object.entries(component["?"] ?? {});
    if (
      items.every(([name, value]) => query.has(name) && pattern(value).test(query.get(name) ?? ""))
    )
      return !component.exclude;
  }
  return false;
}
