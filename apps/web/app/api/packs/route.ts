import { currentManifest } from "../../../lib/quran/packs";

export const dynamic = "force-dynamic";

/**
 * The offline packs and their versions, which the apps ask on launch and as they come to the
 * front (docs/Features/offline.md). Shared caches keep it a minute.
 */
export async function GET(): Promise<Response> {
  try {
    return Response.json(await currentManifest(), {
      headers: { "Cache-Control": "public, max-age=0, s-maxage=60" },
    });
  } catch (error) {
    console.error("packs:", error instanceof Error ? error.message : JSON.stringify(error));
    return Response.json({ error: "The packs could not be read." }, { status: 503 });
  }
}
