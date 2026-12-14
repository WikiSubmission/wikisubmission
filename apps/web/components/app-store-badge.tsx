import { site } from "@ws/site";
import { cn, focusRing, HStack } from "@ws/ui";
import black from "@ws/ui/assets/badges/app-store-black.svg";
import white from "@ws/ui/assets/badges/app-store-white.svg";
import Image from "next/image";
import { AndroidButton } from "./android-button";
import { DiscordBotButton } from "./discord-bot-button";

const ALT = "Download on the App Store";

/**
 * Apple's badge, as Apple ships it: the black artwork on the light appearance, the white on the
 * dark, never redrawn, recolored, or reshaped. It sits at the hit height so it lines up with the
 * controls beside it. The link is the only interactive part.
 */
export function AppStoreBadge({ className }: { className?: string }) {
  return (
    <a
      href={site.appStore}
      target="_blank"
      rel="noreferrer"
      aria-label={ALT}
      className={cn("inline-flex h-hit shrink-0 rounded-control", focusRing, className)}
    >
      <Image src={black} alt="" className="h-full w-auto dark:hidden" />
      <Image src={white} alt="" className="hidden h-full w-auto dark:block" />
    </a>
  );
}

/** The App Store and Android, with `discord` the bot after them, as the home page's app section offers it. */
export function AppButtons({
  className = "",
  discord = false,
}: {
  className?: string;
  discord?: boolean;
}) {
  return (
    <HStack wrap spacing="sm" className={className}>
      <AppStoreBadge />
      <AndroidButton />
      {discord ? <DiscordBotButton /> : null}
    </HStack>
  );
}
