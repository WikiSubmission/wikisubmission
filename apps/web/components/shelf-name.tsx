import { ChevronGlyph, NavLink, Text } from "@ws/ui";

/**
 * A shelf's name as the way to the whole shelf, with a chevron, as the app's `ShelfHeader`: a
 * section's at the title's size, a shelf within it at the heading's.
 */
export function ShelfName({
  href,
  title,
  font,
  id,
  level,
}: {
  href: string;
  title: string;
  font: "heading" | "title";
  id?: string;
  /** The heading's level where the page's outline needs another than its size suggests. */
  level?: "h2" | "h3" | "h4";
}) {
  return (
    <Text as={level ?? (font === "title" ? "h3" : "h4")} font={font} {...(id ? { id } : {})}>
      <NavLink
        href={href}
        font={font}
        color="primary"
        className="inline-flex items-baseline gap-xs rounded-control"
      >
        {title}
        <ChevronGlyph color="secondary" className="heading-chevron" aria-hidden />
      </NavLink>
    </Text>
  );
}
