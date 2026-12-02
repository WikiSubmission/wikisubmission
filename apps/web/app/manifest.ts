import { site } from "@ws/site";
import { designTokens } from "@ws/tokens";
import icon192 from "@ws/ui/assets/favicon/android-chrome-192x192.png";
import icon512 from "@ws/ui/assets/favicon/android-chrome-512x512.png";
import type { MetadataRoute } from "next";

/** The web manifest, from the favicon set in @ws/ui and the page color in the tokens. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: site.name,
    short_name: site.name,
    description: site.description,
    start_url: "/",
    display: "standalone",
    background_color: designTokens.color.page.light,
    theme_color: designTokens.color.page.light,
    icons: [
      { src: icon192.src, sizes: "192x192", type: "image/png" },
      { src: icon512.src, sizes: "512x512", type: "image/png" },
    ],
  };
}
