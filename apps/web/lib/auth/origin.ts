import { site } from "@ws/site";

/** The site's hosts: the bare domain, `web.` and `www.`, whichever is `site.url` (`lib/redirects.ts`). */
const HOSTS = new Set(["wikisubmission.org", "web.wikisubmission.org", "www.wikisubmission.org"]);

/**
 * Hosts a redirect may name: exactly the site's own, and in development the machine a developer
 * runs it on. Any other name under the domain (`backend.`, `ai.`) is not this app.
 */
const isOurs = (host: string) =>
  HOSTS.has(host.toLowerCase()) ||
  (process.env.NODE_ENV !== "production" && /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host));

/**
 * The origin the visitor is actually on. Behind a proxy the request's own URL names the
 * container (0.0.0.0:8080); the forwarded headers name the public host. Redirects are built
 * from this so a sign-in returns to the site and not to the box it runs on. A forwarded host
 * is only believed when it is one of ours; anything else falls back to the site's address, so
 * a header cannot point a redirect somewhere else. The forwarded scheme is believed only when it
 * is a scheme: "https://evil.example#" before an allowed host would otherwise name another origin.
 */
export function publicOrigin(request: Request): string {
  const h = request.headers;
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0]?.trim() ?? "";
  if (!host || !isOurs(host))
    return process.env.NODE_ENV === "production" ? site.url : new URL(request.url).origin;
  const forwarded = h.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const proto =
    forwarded === "http" || forwarded === "https"
      ? forwarded
      : host.startsWith("localhost") || host.startsWith("127.")
        ? "http"
        : "https";
  return `${proto}://${host}`;
}
