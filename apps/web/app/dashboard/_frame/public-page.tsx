import { ArrowOutGlyph, ButtonLink } from "@ws/ui";

/**
 * The way from a record's sheet to its page on the site, at the trailing end of the sheet's foot:
 * the one primary action there, since every change above it is saved as it is made.
 */
export function PublicPage({ href }: { href: string }) {
  return (
    <ButtonLink variant="primary" href={href} target="_blank" rel="noreferrer">
      <ArrowOutGlyph aria-hidden />
      Public page
    </ButtonLink>
  );
}
