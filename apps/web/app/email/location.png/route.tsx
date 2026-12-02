import { designTokens } from "@ws/tokens";
import { LocationDrawing } from "@ws/ui";
import { ImageResponse } from "next/og";

/**
 * The pin before a city in an email, at the address the template names (EMAIL_PIN_PATH), drawn
 * from the interface's own glyph at three times the size it is shown, in the third ink: mail
 * clients draw no SVG, and a dark client darkens the page around a picture without changing it,
 * where this gray still reads. The glyph is drawn whole and its ink given outright: the page's
 * glyphs refer to a sprite this picture lacks, and the renderer resolves no currentColor.
 */
export const dynamic = "force-static";

const SIZE = 42;

export function GET() {
  return new ImageResponse(
    <div style={{ display: "flex" }}>
      <LocationDrawing width={SIZE} height={SIZE} stroke={designTokens.color["ink-3"].light} />
    </div>,
    {
      width: SIZE,
      height: SIZE,
      headers: { "cache-control": "public, max-age=31536000, immutable" },
    },
  );
}
