import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * The mark at the stable address `site.logo` names, for structured data and scrapers that want a
 * logo that never moves. Read from @ws/ui/assets at build time; the file there is the only copy.
 */
export const dynamic = "force-static";

export async function GET() {
  const bytes = await readFile(join(process.cwd(), "../../packages/ui/assets/logo.png"));
  return new Response(bytes, {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" },
  });
}
