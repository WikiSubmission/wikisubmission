import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Browsers and crawlers that skip the link tags still ask for /favicon.ico, and some never follow
 * a redirect for it. The bytes are read from @ws/ui/assets/favicon at build time and served here,
 * so the icon has one source and a stable address.
 */
export const dynamic = "force-static";

export async function GET() {
  const bytes = await readFile(join(process.cwd(), "../../packages/ui/assets/favicon/favicon.ico"));
  return new Response(bytes, {
    headers: { "content-type": "image/x-icon", "cache-control": "public, max-age=86400" },
  });
}
