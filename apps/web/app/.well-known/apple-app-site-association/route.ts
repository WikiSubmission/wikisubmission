import { appLinks } from "@ws/site/app-links";

/**
 * The association Apple reads from the site, so a link to it opens in the iOS app (universal
 * links) and a passkey made on the site works in the app (web credentials). The app, by its team
 * and bundle id, and the paths it opens come from `@ws/site/app-links`, which the app's own tests
 * read too; every other path stays in the browser. Served as JSON with no extension, as Apple
 * fetches it; cached for a day, since it changes only with the app.
 */

const ASSOCIATION = {
  applinks: { details: [{ appIDs: [appLinks.appID], components: appLinks.components }] },
  webcredentials: { apps: [appLinks.appID] },
};

export function GET() {
  return Response.json(ASSOCIATION, {
    headers: { "cache-control": "public, max-age=86400" },
  });
}
