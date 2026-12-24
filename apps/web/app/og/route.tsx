import { after } from "next/server";
import { CARD_TYPE, cardPath, parseCard } from "../../lib/meta/card-spec";
import { drawCard } from "../../lib/meta/draw-card";
import { studioFile } from "../../lib/studio/catalog";
import { previewFile } from "../../lib/studio/preview-file";

/**
 * The default card draws only the site's own words, and its design has a version in the address,
 * so it is kept for good. A card that quotes the book is kept a day: a verse or title corrected in
 * production is drawn anew at the same address, and a cache may show the old one a while longer
 * as it fetches.
 */
const KEEP = {
  design: "public, max-age=31536000, immutable",
  content: "public, max-age=86400, stale-while-revalidate=604800",
} as const;

/**
 * The link preview's picture for any page, from the spec in its address (`/og?k=verse&c=2&v=255`).
 * The spec is a closed vocabulary checked against the data, so this draws only cards the site
 * links: anything else is a 404. A card has one address, the one `cardPath` writes, and any other
 * spelling of it (an older design version, an extra or reordered parameter) is sent there, so an
 * address a scraper kept from an older design still lands, and junk in the query never makes the
 * one web process draw a card again.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const spec = parseCard(url.searchParams);
  const jpeg = spec ? await drawCard(spec) : null;
  if (!spec || !jpeg) return new Response("Not found", { status: 404 });
  const canonical = cardPath(spec);
  if (`${url.pathname}${url.search}` !== canonical)
    return new Response(null, {
      status: 301,
      headers: { location: canonical, "cache-control": KEEP.content },
    });
  // A messenger asks for the card before anyone presses play, and a clip takes some seconds to make.
  if (spec.kind === "studio-file")
    after(async () => {
      try {
        const file = await studioFile(spec.id);
        if (file) await previewFile(file);
      } catch (error) {
        console.error(
          `preview studio ${spec.id}: ${error instanceof Error ? error.message : error}`,
        );
      }
    });
  return new Response(new Uint8Array(jpeg), {
    headers: {
      "content-type": CARD_TYPE,
      "cache-control": spec.kind === "default" ? KEEP.design : KEEP.content,
    },
  });
}
