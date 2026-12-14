import { site } from "@ws/site";
import { PlatformBadgeFace, platformBadge } from "./platform-badge";

/** The way to add the bot to a Discord server, in the shape of the app buttons beside it. */
export function DiscordBotButton() {
  return (
    <a
      href={site.discordBot}
      target="_blank"
      rel="noreferrer"
      aria-label={`Add the ${site.name} bot to Discord`}
      className={platformBadge}
    >
      <PlatformBadgeFace brand="discord" name="Discord" note="Add to server" out />
    </a>
  );
}
