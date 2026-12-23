import { site } from "@ws/site";
import { cn, focusRing, HStack } from "@ws/ui";
import appStore from "@ws/ui/assets/badges/app-store.svg";
import discord from "@ws/ui/assets/badges/discord.svg";
import googlePlay from "@ws/ui/assets/badges/google-play.svg";
import Image, { type StaticImageData } from "next/image";

/**
 * A store's badge, never redrawn or recolored. Apple's frame is widened to Google's shape, its
 * mark and words untouched, so the two match in width and height. Both stay black in both
 * appearances, since Google ships no white one. It sits at the hit height so it lines up with the
 * controls beside it. The link is the only interactive part.
 */
function StoreBadge({ href, label, art }: { href: string; label: string; art: StaticImageData }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      className={cn("inline-flex h-hit shrink-0 rounded-control", focusRing)}
    >
      <Image src={art} alt="" className="h-full w-auto" />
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

/** Adding the bot to a Discord server. Discord ships no badge, so this one is ours, in their frame. */
export function DiscordBotButton() {
  return (
    <StoreBadge
      href={site.discordBot}
      label={`Add the ${site.name} bot to Discord`}
      art={discord}
    />
  );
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
