import { site } from "@ws/site";
import { ArrowOutGlyph, BrandGlyph, cn, focusRing, Text } from "@ws/ui";

/**
 * The way to add the bot to a Discord server. Discord ships no badge, so this is ours, sized to
 * stand with the store badges: the hit height at three to one, a hairline in the ink round the
 * page's tone.
 */
export function DiscordBotButton() {
  return (
    <a
      href={site.discordBot}
      target="_blank"
      rel="noreferrer"
      aria-label={`Add the ${site.name} bot to Discord`}
      className={cn(
        "press inline-flex h-hit aspect-3/1 shrink-0 cursor-pointer items-center justify-center gap-xs rounded-control border px-sm border-ink-2 bg-page hover-tint",
        focusRing,
      )}
    >
      <BrandGlyph brand="discord" color="primary" className="size-hit-sm" />
      <span className="flex flex-col items-start">
        <Text as="span" font="lead" className="leading-none" color="primary">
          Discord
        </Text>
        <Text
          as="span"
          font="badge"
          color="secondary"
          className="inline-flex items-center gap-xs whitespace-nowrap"
        >
          Add to server
          <ArrowOutGlyph aria-hidden className="size-icon-sm" />
        </Text>
      </span>
    </a>
  );
}
