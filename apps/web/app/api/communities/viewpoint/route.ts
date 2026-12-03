import type { Viewpoint } from "../../../../lib/communities/use-viewpoint";
import { communityViewer, requestCountry, requestHere } from "../../../../lib/communities/viewer";

/**
 * Where the home page's communities are seen from, for this request alone: the account's kept
 * city, else where the edge places the request, the country, and the account's own community.
 * The home page is built ahead for everyone, so it asks here once it is in the browser.
 */
export async function GET() {
  const [viewer, country, edge] = await Promise.all([
    communityViewer().catch(() => null),
    requestCountry(),
    requestHere(),
  ]);
  const point: Viewpoint = {
    here: viewer?.here ?? edge,
    signedIn: viewer !== null,
    own: viewer?.community ?? null,
    country,
  };
  return Response.json(point, { headers: { "cache-control": "private, no-store" } });
}
