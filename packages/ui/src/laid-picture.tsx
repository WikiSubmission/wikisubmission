"use client";

import { type ComponentProps, useState } from "react";
import { markFailed, markIn, settleMounted } from "./picture-settle.ts";
import { tileImage } from "./tile-image.ts";

/**
 * A picture laid over what stands in for it (an `Artwork`, an `Avatar`), marked once it has loaded
 * (`data-loaded`) and if it failed (`data-failed`), so what holds it is the plain fill until the
 * picture fades in, and its stand-in is drawn only where no picture came (`.laid-picture`). A new
 * address is a new picture, never the last one left standing until it arrives. An Unsplash photo
 * comes at the width it is drawn (`tileImage`), as a tile's does, the original if that fails.
 */
export function LaidPicture({
  src,
  className,
  eager = false,
  ...rest
}: {
  src: string;
  /** Asked for with the page rather than as it nears the screen: what a page opens on. */
  eager?: boolean;
} & Pick<ComponentProps<"img">, "className" | "referrerPolicy">) {
  const [original, setOriginal] = useState<string | null>(null);
  const picture = original === src ? { src } : tileImage(src);
  return (
    <img
      key={src}
      {...picture}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      ref={(img) => settleMounted(img, markIn)}
      onLoad={(e) => markIn(e.currentTarget)}
      onError={(e) => {
        if ("srcSet" in picture) setOriginal(src);
        else markFailed(e.currentTarget);
      }}
      className={className ? `laid-picture ${className}` : "laid-picture"}
      {...rest}
    />
  );
}
