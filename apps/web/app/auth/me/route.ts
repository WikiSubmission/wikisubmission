import { getViewer } from "../../../lib/auth/server";

/**
 * The viewer for client components. Reading cookies in the root layout would make every page
 * dynamic, so the navbar and hooks ask here after mount instead, and the pages built once (the
 * home, the policies, the sitemaps) stay that way.
 */
export async function GET() {
  const viewer = await getViewer();
  return Response.json({ viewer }, { headers: { "cache-control": "no-store" } });
}
