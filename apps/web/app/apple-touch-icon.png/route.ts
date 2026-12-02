import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * iMessage, Slack and many crawlers ask for /apple-touch-icon.png without reading the head. The
 * bytes are read from @ws/ui/assets/favicon at build time, so the icon has one source.
 */
export const dynamic = "force-static";

export async function GET() {
  const bytes = await readFile(
    join(process.cwd(), "../../packages/ui/assets/favicon/apple-touch-icon.png"),
  );
  return new Response(bytes, {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" },
  });
}
