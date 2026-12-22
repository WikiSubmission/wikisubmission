import { site } from "@ws/site";
import { cn, focusRing, HStack } from "@ws/ui";
import appStore from "@ws/ui/assets/badges/app-store.svg";
import googlePlay from "@ws/ui/assets/badges/google-play.svg";
import Image, { type StaticImageData } from "next/image";

/**
 * A store's badge, as the store ships it, never redrawn, recolored, or reshaped. Both stay black
 * in both appearances, since Google ships no white one and the two stand as a pair. They share a
 * width, so Google's wider artwork stands a little shorter than Apple's, which is at the hit
 * height. The link is the only interactive part.
 */
function StoreBadge({ href, label, art }: { href: string; label: string; art: StaticImageData }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      className={cn("inline-flex h-hit w-33 shrink-0 items-center rounded-control", focusRing)}
    >
      <Image src={art} alt="" className="h-auto w-full" />
    </a>
  );
}

/** The iPhone and iPad app's page in the App Store. */
export function AppStoreBadge() {
  return <StoreBadge href={site.appStore} label="Download on the App Store" art={appStore} />;
}

/** The Android app's page in Google Play. */
export function GooglePlayBadge() {
  return <StoreBadge href={site.playStore} label="Get it on Google Play" art={googlePlay} />;
}

/** Both stores, as the home page's app section and the footer offer them. */
export function AppButtons({ className = "" }: { className?: string }) {
  return (
    <HStack wrap spacing="sm" className={className}>
      <AppStoreBadge />
      <GooglePlayBadge />
    </HStack>
  );
}
