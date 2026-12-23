import { ArrowOutGlyph, ButtonLink, type ButtonStyle } from "@ws/ui";
import { Brief } from "./brief";

/**
 * The way from the dashboard to a page on the site, in a tab of its own, as a button whose arrow
 * says it leaves: at the trailing end of a record's sheet, the one primary action there, since
 * every change above it is saved as it is made; on what listeners hear; and in a section's header.
 */
export function PublicPage({
  href,
  label = "Public page",
  brief,
  variant = "primary",
  size,
}: {
  href: string;
  label?: string;
  /** Its words on a phone, where other acts stand beside it. */
  brief?: string;
  variant?: ButtonStyle["variant"];
  size?: ButtonStyle["size"];
}) {
  return (
    <ButtonLink variant={variant} size={size} href={href} target="_blank" rel="noreferrer">
      <ArrowOutGlyph aria-hidden />
      <Brief label={label} brief={brief} />
    </ButtonLink>
  );
}
